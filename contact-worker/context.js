// @ts-check
// Describes where a message comes from. Every value is optional, and none is an IP address.

// Clouds and server hosts. A person can still be behind one, through a VPN for example.
const hosting = new Set([
  8075, 9009, 12876, 14061, 14618, 16276, 16509, 20473, 24940, 28753, 31898, 45102, 51167, 60068, 60781, 63949, 132203,
  212238, 213230, 396982,
]);
// Internet providers for homes and phones in Belgium and next door. Some also host servers.
const access = new Set([1136, 3215, 3320, 5410, 5432, 6848, 12322, 12392, 15557, 33915, 47377]);

const countries = new Intl.DisplayNames(["en"], { type: "region" });

/** Keeps a value on 1 line and at a readable length. */
const line = (/** @type {unknown} */ value) =>
  typeof value === "string"
    ? value
        .replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ")
        .trim()
        .slice(0, 200)
    : "";

/** @param {unknown} code */
function country(code) {
  if (code === "T1") return "Tor network";
  if (typeof code !== "string" || !/^[A-Z]{2}$/.test(code) || code === "XX") return "unknown";
  return `${countries.of(code)} (${code})`;
}

/** @param {unknown} asn @param {unknown} name */
function network(asn, name) {
  const number = Number.isSafeInteger(asn) && Number(asn) > 0 ? Number(asn) : 0;
  const label = [line(name), number && `AS${number}`].filter(Boolean).join(", ") || "unknown";
  const type = hosting.has(number) ? "hosting provider" : access.has(number) ? "residential or other" : "unknown";
  return `${label}\nNetwork type: ${type}`;
}

/** The site the visitor came from. Its path can hold personal details, and a bare IP address could be theirs. */
function referrer(/** @type {string | null} */ value) {
  if (!value) return "none given";
  try {
    const { protocol, hostname, origin } = new URL(value);
    return /^https?:$/.test(protocol) && !/^\[|^[\d.]+$/.test(hostname) ? line(origin) : "unknown";
  } catch {
    return "unknown";
  }
}

/** @param {string | null} value */
function duration(value) {
  if (!value || !/^\d{1,6}$/.test(value)) return "unknown";
  const seconds = Number(value);
  const spent = seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return `${spent} (reported by the browser, indicative)`;
}

/**
 * @param {string | null} header what the Pages function knows about the request
 * @param {URLSearchParams} form
 */
export function describe(header, form) {
  /** @type {Record<string, unknown>} */
  let request = {};
  try {
    request = JSON.parse(decodeURIComponent(header ?? "")) ?? {};
  } catch {
    // The message matters more than its context.
  }
  return [
    `Country: ${country(request.country)}`,
    `Network: ${network(request.asn, request.network)}`,
    `Sent from page: ${line(request.page) || "unknown"}`,
    `Came from: ${referrer(form.get("referrer"))}`,
    `Time on the form: ${duration(form.get("seconds"))}`,
  ].join("\n");
}
