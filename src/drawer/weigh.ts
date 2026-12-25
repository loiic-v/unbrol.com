// Sorts a Lighthouse report into the things of the drawer. PageSpeed Insights
// returns the same report under `lighthouseResult`, so this also fits a live scan.
//
// Each downloaded byte goes to 1 thing at most, or stays with the site. The
// first matching rule wins, which keeps the drawer and the site adding up to
// the total.

export const kinds = [
  "tin",
  "phone",
  "camera",
  "pigeon",
  "die",
  "rosette",
  "strip",
  "flyers",
  "cards",
  "tape",
  "letter",
  "frame",
  "battery",
  "hexkey",
  "key",
] as const;
export type Kind = (typeof kinds)[number];

export interface Thing {
  kind: Kind;
  bytes: number;
  files: number;
  /** Number of companies the files come from, when they come from outside. */
  makers: number;
  /** Bytes per file. Only fonts keep them: each magnet shows its own weight. */
  parts?: number[];
}

export interface Weighed {
  total: number;
  left: number;
  requests: number;
  things: Thing[];
}

interface Request {
  url: string;
  transferSize?: number;
  resourceType?: string;
  entity?: string;
}
interface Waste {
  url: string;
  wastedBytes?: number;
}
interface Table<T> {
  details?: { items?: T[] };
}
export interface Report {
  entities?: { name: string; category?: string; isFirstParty?: boolean }[];
  audits?: Record<string, Table<unknown> | undefined>;
}

// A host name ends in 1 of these domains. Matching the name, never the whole address,
// keeps sketch.com away from Ketch and intercommunale.be away from Intercom.
const on = (...domains: string[]) =>
  new RegExp(`(^|\\.)(${domains.map((domain) => domain.replace(/\./g, "\\.")).join("|")})$`, "i");

// Tools whose job is clearer than their category in the public
// third-party-web list that Lighthouse uses. Read on other companies' hosts only.
const tools: [Kind, RegExp][] = [
  [
    "tin",
    on(
      "cookielaw.org", "onetrust.com", "cookiepro.com", "cookiebot.com", "cookiebot.eu", "didomi.io", "privacy-center.org",
      "usercentrics.eu", "usercentrics.com", "consensu.org", "axept.io", "axeptio.eu", "tarteaucitron.io", "iubenda.com",
      "ketchcdn.com", "ketchjs.com", "cookie-script.com", "cookieyes.com", "consentmanager.net", "trustarc.com", "osano.com",
    ),
  ],
  [
    "phone",
    on(
      "iadvize.com", "intercom.io", "intercomcdn.com", "intercomassets.com", "zendesk.com", "zdassets.com", "zopim.com",
      "crisp.chat", "tawk.to", "livechatinc.com", "livechat.com", "drift.com", "driftt.com", "tidio.co", "tidiochat.com",
    ),
  ],
  [
    "camera",
    on(
      "hotjar.com", "hotjar.io", "contentsquare.net", "contentsquare.com", "clarity.ms", "fullstory.com", "mouseflow.com",
      "smartlook.com", "luckyorange.com", "luckyorange.net",
    ),
  ],
  ["die", on("optimizely.com", "kameleoon.com", "kameleoon.eu", "kameleoon.io", "abtasty.com", "vwo.com", "visualwebsiteoptimizer.com", "convert.com")],
  ["rosette", on("trustpilot.com", "bazaarvoice.com", "yotpo.com", "reviews.io", "avis-verifies.com", "feefo.com")],
  ["flyers", on("imasdk.googleapis.com", "madisonlogic.com", "upliftads.com")],
  ["cards", on("quantserve.com", "scorecardresearch.com", "ahrefs.com")],
];
// A site's own file goes on the pile only under a name that 1 product alone uses.
const files: [Kind, RegExp][] = [["tin", /\/(otSDKStub|otBannerSdk)\.js(\?|$)/]];
// What a visitor asked for, even when another company serves it: paying, finding the shop
// and the check that lets a person through a form.
const needed = on(
  "stripe.com", "stripe.network", "paypal.com", "paypalobjects.com", "adyen.com", "mollie.com", "klarna.com", "klarnacdn.net",
  "klarnaservices.com", "braintreegateway.com", "braintree-api.com", "checkout.com", "maps.googleapis.com", "maps.gstatic.com",
  "mapbox.com", "openstreetmap.org", "recaptcha.net", "hcaptcha.com", "challenges.cloudflare.com",
);
// reCAPTCHA has no host of its own: it lives under a path at Google.
const neededFile = /^https:\/\/(www\.)?(google\.com|gstatic\.com)\/recaptcha\//i;
// Where a site's own pictures and files often live, though the public list calls these
// hosts "utility". Nobody can tell from outside whose files they are, so they stay with the site.
const stores = on(
  "imgix.net", "firebasestorage.googleapis.com", "firebasestorage.app", "storage.googleapis.com", "storage.cloud.google.com",
  "googleusercontent.com", "fastly.net", "fastlylb.net", "cdn77.org", "akamaized.net", "akamaihd.net", "azureedge.net",
  "blob.core.windows.net", "digitaloceanspaces.com", "backblazeb2.com", "r2.dev", "b-cdn.net", "kxcdn.com", "amazonaws.com",
  "cloudfront.net",
);
const categories: Record<string, Kind> = {
  "consent-provider": "tin",
  "customer-success": "phone",
  social: "pigeon",
  "tag-manager": "strip",
  ad: "flyers",
  marketing: "flyers",
  analytics: "cards",
  video: "tape",
  library: "hexkey",
  utility: "hexkey",
};
// A host or a delivery network is often where the site itself lives: Wix, Shopify,
// Framer. It only counts as a borrowed tool when a person has listed the site's own domains.
const lodgings: Record<string, Kind> = { cdn: "hexkey", hosting: "hexkey" };
const keptFonts = 2;

const host = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};
const path = (url: string) => {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
};
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((item) => item !== null && typeof item === "object") : [];

/**
 * `own` lists the site's other domains, which Lighthouse can't know. A person gives it
 * after reading the report. A live weighing has no such list, so anything doubtful stays
 * with the site: its host, its delivery network and every company Lighthouse does not know.
 */
export function weigh(report: Report, own?: string[]): Weighed {
  const checked = own !== undefined;
  const items = <T>(audit: string) => list(report.audits?.[audit]?.details?.items) as T[];
  const entities = new Map(
    list(report.entities)
      .filter((entity) => typeof entity.name === "string")
      .map((entity) => [entity.name as string, entity as NonNullable<Report["entities"]>[number]]),
  );
  // Only a real download counts: an address and a positive number of bytes.
  const requests = items<Request>("network-requests").filter(
    (request) =>
      // Number.isFinite is false for text: "99999999" is not a weight.
      typeof request.url === "string" && Number.isFinite(request.transferSize) && request.transferSize! > 0,
  );
  const things = new Map<Kind, Thing & { from: Set<string> }>();
  let total = 0;

  const put = (kind: Kind, bytes: number, maker?: string, files = 1) => {
    if (bytes <= 0) return;
    let thing = things.get(kind);
    if (!thing) things.set(kind, (thing = { kind, bytes: 0, files: 0, makers: 0, from: new Set() }));
    thing.bytes += bytes;
    thing.files += files;
    if (maker) thing.from.add(maker);
    if (kind === "letter") (thing.parts ??= []).push(bytes);
  };
  const sort = (table: Record<string, Kind>, category: unknown) =>
    typeof category === "string" && Object.hasOwn(table, category) ? table[category] : undefined;

  const kept: Request[] = [];
  const fonts: Request[] = [];
  for (const request of requests) {
    const bytes = request.transferSize!;
    total += bytes;
    const entity = typeof request.entity === "string" ? entities.get(request.entity) : undefined;
    const name = host(request.url);
    const mine =
      entity?.isFirstParty === true || (own ?? []).some((domain) => name === domain || name.endsWith(`.${domain}`));
    const type = request.resourceType;
    const maker = entity?.name ?? name;
    const tool = mine
      ? files.find(([, pattern]) => pattern.test(path(request.url)))
      : (tools.find(([, pattern]) => pattern.test(name)) ?? files.find(([, pattern]) => pattern.test(path(request.url))));
    const lodging = sort(lodgings, entity?.category);
    const kind = sort(categories, entity?.category) ?? (checked ? lodging : undefined);
    // Unchecked, a file host keeps everything unless the public list knows the address as a tool's
    // own, and a "utility" company keeps what a page is made of.
    const stored =
      !checked &&
      ((stores.test(name) && (!kind || entity?.category === "utility")) ||
        (entity?.category === "utility" && (type === "Image" || type === "Stylesheet")));
    if (tool) put(tool[0], bytes, maker);
    else if (type === "Media") put("tape", bytes, mine ? undefined : name);
    else if (type === "Font") fonts.push(request);
    else if (mine || needed.test(name) || neededFile.test(request.url) || (lodging && !checked) || stored) kept.push(request);
    else if (kind) put(kind, bytes, maker);
    else if (type === "Image" || type === "Stylesheet") kept.push(request);
    // A company the public list knows, in a category with no thing of its own.
    else if (checked || typeof entity?.category === "string") put("key", bytes, maker);
    // Nobody we can name: it may be the site's own second domain.
    else kept.push(request);
  }

  // A site needs lettering. The first 2 fonts stay, the others are spares.
  for (const font of fonts.slice(keptFonts)) put("letter", font.transferSize!);

  // For the site's own files, only the part Lighthouse reports as waste goes.
  const waste = (kind: Kind, audits: string[]) => {
    for (const audit of audits) {
      const seen = new Set<string>();
      for (const { url, wastedBytes } of items<Waste>(audit)) {
        const file = kept.find((request) => request.url === url);
        if (!file || seen.has(url) || !Number.isFinite(wastedBytes)) continue;
        seen.add(url);
        const bytes = Math.min(Math.round(wastedBytes!), file.transferSize!);
        file.transferSize! -= bytes;
        put(kind, bytes);
      }
    }
  };
  // Work on copies: the report stays as it was.
  kept.forEach((request, i) => (kept[i] = { ...request }));
  waste("frame", ["image-delivery-insight"]);
  waste("battery", ["unused-javascript", "unused-css-rules"]);

  const sorted = [...things.values()]
    .map(({ from, ...thing }) => ({ ...thing, makers: from.size }))
    .sort((a, b) => b.bytes - a.bytes);
  return {
    total,
    left: total - sorted.reduce((sum, thing) => sum + thing.bytes, 0),
    requests: requests.length,
    things: sorted,
  };
}
