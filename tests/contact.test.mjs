import { test } from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/submit-form.ts";
import worker from "../contact-worker/index.js";

const fields = {
  email: "reader+web@example.org",
  subject: "Why is our site so slow?",
  message: "Our page takes 10 seconds.\n<example> & more",
};

function submit(overrides = {}, options = {}) {
  const request = new Request("https://unbrol.com/api/submit-form", {
    method: "POST",
    headers: {
      Origin: options.origin ?? "https://unbrol.com",
      Accept: options.accept ?? "application/json",
      "CF-Connecting-IP": "192.0.2.1",
    },
    body: new URLSearchParams({ ...fields, ...overrides }),
  });
  const calls = [];
  const env = {
    CONTACT_INBOX: "recipient@example.org",
    SUBMISSIONS: {
      limit: async ({ key }) => {
        assert.equal(key, "192.0.2.1");
        return { success: options.limit !== true };
      },
    },
    MAIL: {
      send: async (data) => {
        calls.push(data);
        if (options.fail) throw new Error("Not sent");
        if (options.empty) return {};
        return { messageId: "test-id" };
      },
    },
  };
  const contact = { fetch: (req) => worker.fetch(req, env) };
  return onRequestPost({ request, env: options.offline ? {} : { CONTACT: contact } }).then(
    (response) => ({ calls, response }),
  );
}

test("sends to the configured mailbox and directs replies to the visitor", async () => {
  const { calls, response } = await submit({ to: "ignored@example.org" });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].to, "recipient@example.org");
  assert.equal(calls[0].replyTo, fields.email);
  assert.equal(calls[0].subject, fields.subject);
  assert.ok(calls[0].text.includes(fields.message));
  assert.ok(calls[0].html.includes("&lt;example&gt; &amp; more"));
});

test("rejects incomplete or invalid forms before sending", async () => {
  for (const fields of [
    { email: "invalid" },
    { email: "a@b.c\nBcc: other@example.org" },
    { subject: "\r\n" },
    { subject: "Hi\nBcc: spam" },
    { message: " " },
    { message: "a".repeat(4001) },
    { company_fax: "1234" },
  ]) {
    const { calls, response } = await submit(fields);
    assert.equal(response.status, 422);
    assert.equal(calls.length, 0);
  }
  for (const [fields, options, status] of [
    [{ message: "a".repeat(56001) }, {}, 413],
    [{}, { origin: "https://other.example.org" }, 403],
    [{}, { limit: true }, 429],
  ]) {
    const { calls, response } = await submit(fields, options);
    assert.equal(response.status, status);
    assert.equal(calls.length, 0);
  }
});

test("never acknowledges a missing binding, failed send or empty receipt", async () => {
  for (const opts of [{ fail: true }, { empty: true }, { offline: true }]) {
    const { response } = await submit({}, opts);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).ok, false);
  }
});

test("a native form POST gets an HTML result without reflecting personal details", async () => {
  for (const fail of [true, false]) {
    const { response } = await submit({}, { accept: "text/html", fail });
    assert.equal(response.status, fail ? 503 : 200);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    const html = await response.text();
    assert.ok(html.includes(fail ? "Message not sent." : "Thank you."));
    assert.ok(!html.includes(fields.email));
  }
});
