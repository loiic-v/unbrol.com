// @ts-check
const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** The visitor's token is missing, wrong, expired or used. Any other code is a fault on our side. */
const refusals = ["missing-input-response", "invalid-input-response", "timeout-or-duplicate"];

/**
 * @param {string | null} token
 * @param {{ TURNSTILE_SECRET: string, TURNSTILE_HOSTNAMES: string }} env
 * @returns {Promise<"passed" | "refused" | "unavailable">}
 */
export async function verify(token, env) {
  if (!token || token.length > 2048) return "refused";
  try {
    const response = await fetch(siteverify, {
      method: "POST",
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    /** @type {{ success?: boolean, hostname?: string, "error-codes"?: string[] }} */
    const result = await response.json();
    if (result.success === true) {
      const { hostname = "" } = result;
      const known = env.TURNSTILE_HOSTNAMES.split(" ").some((name) => hostname === name || hostname.endsWith(`.${name}`));
      return known ? "passed" : "refused";
    }
    const codes = result["error-codes"] ?? [];
    return codes.length > 0 && codes.every((code) => refusals.includes(code)) ? "refused" : "unavailable";
  } catch {
    return "unavailable";
  }
}
