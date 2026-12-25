// Weighs the visitor's own page. Microlink (microlink.io, Spain) runs Lighthouse on its
// servers and answers the browser directly: no key, no account, 5 runs a day per
// connection. Only the fields that weigh() reads are asked for.
import { weigh, type Report, type Weighed } from "./weigh.ts";

export type Failure =
  /** The run took longer than the service allows. */
  | "slow"
  /** The free quota of this connection is used up for today. */
  | "closed"
  /** Too many weighings at once from this connection. Quota is left. */
  | "busy"
  /** The page did not open for the test phone. */
  | "refused"
  /** No answer at all: offline, or a blocker stopped the request. */
  | "silent";

const fields = [
  "lighthouseVersion",
  "finalDisplayedUrl",
  "runWarnings",
  "entities",
  "audits.network-requests.details.items",
  "audits.unused-javascript.details.items",
  "audits.unused-css-rules.details.items",
  "audits.image-delivery-insight.details.items",
].map((field) => `insights.lighthouse.${field}`);

export function request(url: string) {
  const query = new URLSearchParams({
    url,
    "insights.lighthouse": "true",
    "insights.technologies": "false",
    filter: fields.join(","),
  });
  return `https://api.microlink.io/?${query}`;
}

type Fetcher = (url: string, init: { signal: AbortSignal }) => Promise<Response>;
type Result = { ok: true; weighed: Weighed } | { ok: false; failure: Failure };

const fail = (failure: Failure): Result => ({ ok: false, failure });
const field = (value: unknown, key: string): unknown =>
  value !== null && typeof value === "object" && Object.hasOwn(value, key) ? (value as Record<string, unknown>)[key] : undefined;

/** Never throws, and never returns a number it did not measure. */
export async function measure(url: string, fetcher: Fetcher = fetch, patience = 60_000): Promise<Result> {
  const signal = AbortSignal.timeout(patience);
  // Whatever goes wrong in here, the answer is a reason and not a figure.
  try {
    const response = await fetcher(request(url), { signal });
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      // Not the service's own answer: a proxy, a blocker, or our patience running out.
      if (signal.aborted) return fail("slow");
    }
    const code = field(body, "code");
    const said = typeof code === "string" ? code : "";
    // The service answers 429 for the daily quota and for too many runs at once.
    if (response.status === 429) return fail(said === "ERATE" ? "closed" : "busy");
    if (response.status === 408 || /TIMEOUT/.test(said)) return fail("slow");
    if (body === undefined || body === null) return fail("silent");
    const report = field(field(field(body, "data"), "insights"), "lighthouse");
    if (!response.ok || field(body, "status") !== "success" || !field(report, "audits")) return fail("refused");
    const weighed = weigh(report as Report);
    // A report without a single download is a page that never opened.
    if (!weighed.total) return fail("refused");
    // Anything under 2 kB is too small to pick up, and stays with the site.
    const things = weighed.things.filter((thing) => thing.bytes >= 2000);
    const kept = things.reduce((sum, thing) => sum + thing.bytes, 0);
    return { ok: true, weighed: { ...weighed, things, left: weighed.total - kept } };
  } catch {
    // Safari and Firefox reject a timed-out request with an AbortError, so the signal is asked.
    return fail(signal.aborted ? "slow" : "silent");
  }
}
