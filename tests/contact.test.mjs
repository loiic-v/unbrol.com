import { test, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/submit-form.ts";
import worker from "../contact-worker/index.js";

const fields = {
  email: "reader+web@example.org",
  subject: "Why is our site so slow?",
  message: "Our page takes 10 seconds.\n<example> & more",
};

// Cloudflare's public test keys: https://developers.cloudflare.com/turnstile/troubleshooting/testing/
const keys = {
  passes: "1x0000000000000000000000000000000AA",
  fails: "2x0000000000000000000000000000000AA",
  spent: "3x0000000000000000000000000000000AA",
};
const token = "XXXX.DUMMY.TOKEN.XXXX";
const visitor = {
  country: "BE",
  asn: 24940,
  asOrganization: "Hetzner <b>Online</b> – GmbH",
};

/** Replaces Cloudflare's answer. Without it, the real service answers for the test keys. */
function siteverify(answer) {
  mock.restoreAll();
  return mock.method(globalThis, "fetch", async () => answer());
}
afterEach(() => mock.restoreAll());

function submit(overrides = {}, options = {}) {
  const request = new Request("https://unbrol.com/api/submit-form", {
    method: "POST",
    headers: {
      Origin: options.origin ?? "https://unbrol.com",
      Accept: options.accept ?? "application/json",
      "CF-Connecting-IP": "192.0.2.1",
      ...(options.referer && { Referer: options.referer }),
    },
    body: new URLSearchParams({ ...fields, "cf-turnstile-response": token, ...overrides }),
  });
  if (options.cf) request.cf = options.cf;
  const calls = [];
  const env = {
    CONTACT_INBOX: "recipient@example.org",
    TURNSTILE_SECRET: options.secret ?? keys.passes,
    TURNSTILE_HOSTNAMES: options.hostnames ?? "example.com",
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

test("sends nothing without a valid Turnstile token", async () => {
  for (const [fields, options] of [
    [{ "cf-turnstile-response": "" }, {}],
    [{ "cf-turnstile-response": "a".repeat(2049) }, {}],
    [{}, { secret: keys.fails }],
    [{}, { secret: keys.spent }],
    [{}, { hostnames: "unbrol.com" }],
    [{}, { hostnames: "ample.com" }],
  ]) {
    const { calls, response } = await submit(fields, options);
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /hello@unbrol\.com/);
    assert.equal(calls.length, 0);
  }
});

test("sends nothing when Turnstile is down or misconfigured", async () => {
  for (const answer of [
    () => Promise.reject(new TypeError("fetch failed")),
    () => new Response("Bad gateway", { status: 502 }),
    () => Response.json({ success: false, "error-codes": ["internal-error"] }),
    () => Response.json({ success: false, "error-codes": ["invalid-input-secret"] }),
  ]) {
    siteverify(answer);
    const { calls, response } = await submit();
    assert.equal(response.status, 503);
    assert.match((await response.json()).message, /hello@unbrol\.com/);
    assert.equal(calls.length, 0);
  }
});

test("does not spend the token on a form with a mistake", async () => {
  const spent = siteverify(() => Response.json({ success: true, hostname: "example.com" }));
  await submit({ email: "invalid" });
  assert.equal(spent.mock.callCount(), 0);
});

test("ends the email with its context, escaped and without the IP address", async () => {
  const { calls } = await submit(
    { seconds: "102", referrer: "https://news.example/visits/192.0.2.1?email=someone@example.org#x" },
    { cf: visitor, referer: "https://unbrol.com/drawer/?ref=1" },
  );
  assert.ok(
    calls[0].text.endsWith(`
----
Context
Country: Belgium (BE)
Network: Hetzner <b>Online</b> – GmbH, AS24940
Network type: hosting provider
Sent from page: /drawer/
Came from: https://news.example
Time on the form: 1 min 42 s (reported by the browser, indicative)`),
  );
  assert.ok(calls[0].html.includes("Hetzner &lt;b&gt;Online&lt;/b&gt; – GmbH, AS24940<br>"));
  assert.ok(!JSON.stringify(calls[0]).includes("192.0.2.1"));
  for (const referrer of ["http://192.0.2.1/", "http://3221225985/", "http://[2001:db8::1]:8080/"]) {
    const { calls } = await submit({ referrer });
    assert.match(calls[0].text, /Came from: unknown\n/);
  }
});

test("sends a message whose context is missing or odd", async () => {
  for (const [fields, options, expected] of [
    [{}, {}, /Country: unknown\nNetwork: unknown\nNetwork type: unknown\nSent from page: unknown\nCame from: none given\nTime on the form: unknown$/],
    [{ seconds: "-1", referrer: "javascript:alert(1)" }, { cf: { country: "T1", asn: 64500 } }, /Tor network\nNetwork: AS64500\nNetwork type: unknown\n.*\nCame from: unknown\nTime on the form: unknown$/],
  ]) {
    const { calls, response } = await submit(fields, options);
    assert.equal(response.status, 200);
    assert.match(calls[0].text, expected);
  }
});
