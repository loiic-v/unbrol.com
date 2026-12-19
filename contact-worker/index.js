// @ts-check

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
    if (!key || !env.CONTACT_INBOX) return new Response(null, { status: 503 });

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

    const text = `From: ${email}\n\n${message}`;
    try {
      const result = await env.MAIL.send({
        from: { email: sender, name: "UNBRØL" },
        to: env.CONTACT_INBOX,
        replyTo: email,
        subject,
        text,
        html: `<p>From: ${escapeHTML(email)}</p><p>${escapeHTML(message).replace(/\r?\n/g, "<br>")}</p>`,
      });
      return new Response(null, { status: result?.messageId ? 204 : 502 });
    } catch {
      return new Response(null, { status: 502 });
    }
  },
};
