// @ts-check
import { describe } from "./context.js";
import { verify } from "./turnstile.js";

const sender = "website@notify.unbrol.com";
const escapeHTML = (/** @type {string} */ text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export default {
  /**
   * @param {Request} request
   * @param {ContactEnv} env
   */
  async fetch(request, env) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const key = request.headers.get("X-Contact-Client");
    if (!key || !env.CONTACT_INBOX || !env.TURNSTILE_SECRET || !env.TURNSTILE_HOSTNAMES)
      return new Response(null, { status: 503 });

    const { success } = await env.SUBMISSIONS.limit({ key });
    if (!success) return new Response(null, { status: 429 });

    const form = new URLSearchParams(await request.text());
    const email = form.get("email")?.trim() ?? "";
    const subject = form.get("subject")?.trim() ?? "";
    const message = form.get("message")?.trim() ?? "";
    if (
      form.get("company_fax") ||
      email.length > 254 ||
      !/^[^\s@,;<>:"\\()[\]\x00-\x1f]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ||
      !subject ||
      subject.length > 100 ||
      /[\x00-\x1f\x7f\u2028\u2029]/.test(subject) ||
      !message ||
      message.length > 4000 ||
      message.includes("\0")
    )
      return new Response(null, { status: 422 });

    // Last, because a token works once: a form with a mistake must not use it up.
    const check = await verify(form.get("cf-turnstile-response"), env);
    if (check !== "passed") return new Response(null, { status: check === "refused" ? 403 : 503 });

    const context = describe(request.headers.get("X-Contact-Context"), form);
    const text = `From: ${email}\n\n${message}\n\n----\nContext\n${context}`;
    const paragraph = (/** @type {string} */ part) => escapeHTML(part).replace(/\r?\n/g, "<br>");
    try {
      const result = await env.MAIL.send({
        from: { email: sender, name: "UNBRØL" },
        to: env.CONTACT_INBOX,
        replyTo: email,
        subject,
        text,
        html: `<p>From: ${escapeHTML(email)}</p><p>${paragraph(message)}</p><hr><p><small><b>Context</b><br>${paragraph(context)}</small></p>`,
      });
      return new Response(null, { status: result?.messageId ? 204 : 502 });
    } catch {
      return new Response(null, { status: 502 });
    }
  },
};
