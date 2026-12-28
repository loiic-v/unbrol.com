interface Env {
  CONTACT: { fetch(request: Request): Promise<Response> };
}

const feedback = {
  200: "Your message has been sent.",
  400: "We couldn’t confirm that you’re human, so your message wasn’t sent. Try again, or write to hello@unbrol.com.",
  403: "Send your message from the contact form on unbrol.com.",
  413: "Your message is too long. Please shorten it and try again.",
  422: "Check your email address, subject and message, then try again.",
  429: "Please wait a minute before trying again.",
  503: "We couldn’t send your message. Try again in a moment, or write to hello@unbrol.com.",
} as const;

/** What the edge and the headers say about a request, for the end of the email. Never the IP address. */
function describe(request: Request) {
  const { country, asn, asOrganization } = (request as Request & { cf?: Record<string, unknown> }).cf ?? {};
  let page;
  try {
    page = new URL(request.headers.get("Referer") ?? "").pathname;
  } catch {
    // Some browsers and extensions remove the header.
  }
  // Network names can hold any character and a header cannot.
  return encodeURIComponent(JSON.stringify({ country, asn, network: asOrganization, page }));
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  const wantsJSON = request.headers.get("Accept")?.includes("application/json");
  const url = new URL(request.url);

  function result(status: keyof typeof feedback) {
    const message = feedback[status];
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (status === 429) headers.set("Retry-After", "60");
    const ok = status === 200;
    if (wantsJSON) return Response.json({ ok, message }, { status, headers });

    headers.set("Content-Type", "text/html; charset=utf-8");
    return new Response(
      `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Contact UNBRØL</title>
<style>body{margin:12vh auto;padding:1.5rem;max-width:38rem;background:#101010;color:#f6f6f3;font:1.25rem/1.5 system-ui}a{color:#e2ff00}h1{line-height:1.1}</style>
<main><h1>${ok ? "Thank you." : "Message not sent."}</h1>
<p>${message.replace("hello@unbrol.com", '<a href="mailto:hello@unbrol.com">$&</a>')}</p><a href="${ok ? "/" : "/#contact"}">${ok ? "Back to UNBRØL" : "Back to the form"}</a></main></html>`,
      { status, headers },
    );
  }

  if (request.headers.get("Origin") !== url.origin) return result(403);
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
    return result(422);
  }
  const maxBytes = 56_000;
  if (Number(request.headers.get("Content-Length")) > maxBytes) return result(413);
  const reader = request.body?.getReader();
  if (!reader) return result(422);
  try {
    const body = new Uint8Array(maxBytes);
    let offset = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > maxBytes) {
        await reader.cancel();
        return result(413);
      }
      body.set(value, offset);
      offset += value.length;
    }
    const delivery = await env.CONTACT.fetch(
      new Request("https://contact.internal/", {
        method: "POST",
        headers: {
          "X-Contact-Client": request.headers.get("CF-Connecting-IP") || "unknown",
          "X-Contact-Context": describe(request),
        },
        body: body.subarray(0, offset),
      }),
    );
    if (delivery.status === 204) return result(200);
    if (delivery.status === 403) return result(400);
    if (delivery.status === 422 || delivery.status === 429) return result(delivery.status);
    return result(503);
  } catch {
    return result(503);
  }
}
