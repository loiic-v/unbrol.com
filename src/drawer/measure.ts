// Weighs the visitor's own page. Microlink (microlink.io, Spain) runs Lighthouse on its
// servers and answers the browser directly: no key, no account, 5 runs a day per
// connection. Only the fields that weigh() reads are asked for.
import { weigh, type Report, type Weighed } from "./weigh.ts";

export type Failure =
  /** The run took longer than the service allows. */
  | "slow"
  /** The free quota of this connection is used up for today. */
  | "closed"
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

/** Never throws, and never returns a number it did not measure. */
export async function measure(
  url: string,
  fetcher: Fetcher = fetch,
  patience = 60_000,
): Promise<{ ok: true; weighed: Weighed } | { ok: false; failure: Failure }> {
  let response: Response;
  let body: { status?: string; code?: string; data?: { insights?: { lighthouse?: Report } } };
  try {
    response = await fetcher(request(url), { signal: AbortSignal.timeout(patience) });
    body = await response.json();
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return { ok: false, failure: timedOut ? "slow" : "silent" };
  }
  if (response.status === 429) return { ok: false, failure: "closed" };
  if (response.status === 408 || /TIMEOUT/.test(body.code ?? "")) return { ok: false, failure: "slow" };
  const report = body.data?.insights?.lighthouse;
  if (!response.ok || body.status !== "success" || !report?.audits) return { ok: false, failure: "refused" };
  const weighed = weigh(report);
  // A report without a single download is a page that never opened.
  if (!weighed.total) return { ok: false, failure: "refused" };
  // Anything under 2 kB is too small to pick up, and stays with the site.
  const things = weighed.things.filter((thing) => thing.bytes >= 2000);
  const kept = things.reduce((sum, thing) => sum + thing.bytes, 0);
  return { ok: true, weighed: { ...weighed, things, left: weighed.total - kept } };
}
