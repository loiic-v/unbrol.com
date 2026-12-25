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
  audits: Record<string, Table<unknown> | undefined>;
}

// Tools whose job is clearer than their category in the public
// third-party-web list that Lighthouse uses.
const tools: [Kind, RegExp][] = [
  ["tin", /cookielaw|onetrust|otBanner|otSDK|cookiebot|didomi|usercentrics|quantcast\.mgr|axeptio|tarteaucitron|iubenda|ketch/i],
  ["phone", /iadvize|intercom|zendesk|zopim|crisp\.chat|tawk\.to|livechat|drift\.com|tidio/i],
  ["camera", /hotjar|contentsquare|clarity\.ms|fullstory|mouseflow|smartlook|luckyorange/i],
  ["die", /optimizely|kameleoon|abtasty|vwo\.com|visualwebsiteoptimizer|convert\.com/i],
  ["rosette", /trustpilot|bazaarvoice|yotpo|reviews\.io|avis-verifies|feefo/i],
  ["flyers", /imasdk\.googleapis|madisonlogic|upliftads/i],
  ["cards", /quantserve|scorecardresearch|ahrefs/i],
];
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
  cdn: "hexkey",
  hosting: "hexkey",
};
const keptFonts = 2;

const host = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

/** `own` lists other domains of the same company, which Lighthouse can't know. */
export function weigh(report: Report, own: string[] = []): Weighed {
  const items = <T>(audit: string) => (report.audits[audit]?.details?.items ?? []) as T[];
  const entities = new Map((report.entities ?? []).map((entity) => [entity.name, entity]));
  const requests = items<Request>("network-requests").filter((request) => request.transferSize);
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

  const kept: Request[] = [];
  const fonts: Request[] = [];
  for (const request of requests) {
    const bytes = request.transferSize!;
    total += bytes;
    const entity = entities.get(request.entity ?? "");
    const name = host(request.url);
    const mine =
      entity?.isFirstParty === true || own.some((domain) => name === domain || name.endsWith(`.${domain}`));
    const type = request.resourceType;
    const tool = tools.find(([, pattern]) => pattern.test(mine ? request.url : name + request.url));
    if (tool) put(tool[0], bytes, request.entity ?? name);
    else if (type === "Media") put("tape", bytes, mine ? undefined : name);
    else if (type === "Font") fonts.push(request);
    else if (mine) kept.push(request);
    else if (entity?.category && categories[entity.category]) {
      put(categories[entity.category], bytes, entity.name);
    } else if (type === "Image" || type === "Stylesheet") kept.push(request);
    else put("key", bytes, request.entity ?? name);
  }

  // A site needs lettering. The first 2 fonts stay, the others are spares.
  for (const font of fonts.slice(keptFonts)) put("letter", font.transferSize!);

  // For the site's own files, only the part Lighthouse reports as waste goes.
  const waste = (kind: Kind, audits: string[]) => {
    for (const audit of audits) {
      const seen = new Set<string>();
      for (const { url, wastedBytes = 0 } of items<Waste>(audit)) {
        const file = kept.find((request) => request.url === url);
        if (!file || seen.has(url)) continue;
        seen.add(url);
        const bytes = Math.min(Math.round(wastedBytes), file.transferSize!);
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
