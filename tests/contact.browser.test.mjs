// The contact form in a real browser, with Turnstile's script and the server replaced by stand-ins.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const html = readFileSync(fileURLToPath(new URL("../dist/index.html", import.meta.url)), "utf8");
const found = [process.env.CHROME_PATH, join(homedir(), ".local/bin/chrome-for-testing"), chromium.executablePath()];
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: found.find((path) => path && existsSync(path)) });
});
after(() => browser?.close());

const message = "Our page takes 10 seconds.";

/** `widget` is the body of Turnstile's render function, or nothing when its script is blocked. */
async function open({ widget, answer = { status: 200, body: { ok: true } } } = {}) {
  const page = await browser.newPage();
  const scripts = [];
  const posts = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.host === "challenges.cloudflare.com") {
      scripts.push(url.href);
      if (!widget) return route.abort();
      const body = `window.turnstile = { render(box, options) { ${widget}; return "w" }, remove() {} }`;
      return route.fulfill({ contentType: "text/javascript", body });
    }
    if (url.pathname === "/api/submit-form") {
      posts.push(new URLSearchParams(route.request().postData()));
      return route.fulfill({ status: answer.status, contentType: "application/json", body: JSON.stringify(answer.body) });
    }
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
    const file = fileURLToPath(new URL(`../dist${url.pathname}`, import.meta.url));
    if (url.host !== "unbrol.test" || !existsSync(file)) return route.abort();
    return route.fulfill({ path: file });
  });
  await page.goto("https://unbrol.test/");
  const form = page.locator("#contact form");
  const send = async () => {
    await form.locator('[name="email"]').fill("reader@example.org");
    await form.locator('[name="subject"]').fill("Slow site");
    await form.locator("textarea").fill(message);
    await form.getByRole("button", { name: "Send message" }).click();
  };
  return { page, form, scripts, posts, send, status: form.getByRole("status") };
}

test("loads Turnstile once the form has focus, and sends its token with the time spent", async () => {
  const { page, form, scripts, posts, send, status } = await open({ widget: "setTimeout(options.callback, 0, 'a-token')" });
  await page.waitForLoadState("networkidle");
  assert.equal(scripts.length, 0);
  await send();
  await status.getByText("your message has been sent").waitFor();
  assert.equal(scripts.length, 1);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].get("cf-turnstile-response"), "a-token");
  assert.match(posts[0].get("seconds"), /^\d+$/);
  assert.equal(await form.locator("textarea").inputValue(), "");
  await page.close();
});

test("keeps the text and gives an address when the check fails", async () => {
  for (const [options, sent] of [
    [{}, 0],
    [{ widget: "setTimeout(options['error-callback'], 0)" }, 0],
    [{ widget: "setTimeout(options.callback, 0, 't')", answer: { status: 400, body: { ok: false, message: "Refused. Write to hello@unbrol.com." } } }, 1],
  ]) {
    const { page, form, posts, send, status } = await open(options);
    await send();
    await status.getByRole("link", { name: "hello@unbrol.com" }).waitFor();
    assert.equal(posts.length, sent);
    assert.equal(await form.locator("textarea").inputValue(), message);
    assert.ok(await form.getByRole("button", { name: "Send message" }).isEnabled());
    await page.close();
  }
});

test("says so when Cloudflare asks the visitor to act", async () => {
  const { page, send, status, posts } = await open({
    widget: "options['before-interactive-callback'](); window.solve = () => options.callback('t')",
  });
  await send();
  await status.getByText("complete the check above the button").waitFor();
  assert.equal(posts.length, 0);
  const focused = () => page.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.ariaLabel);
  assert.equal(await focused(), "Security check");
  await page.evaluate(() => window.solve());
  await status.getByText("your message has been sent").waitFor();
  assert.equal(await focused(), "Send message");
  await page.close();
});
