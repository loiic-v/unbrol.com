// The wording of each kind of brol and the sums of the drawer. No DOM here: the tests import this file.
import type { Kind, Thing, Weighed } from "./weigh.ts";

export interface Site extends Weighed {
  id: string;
  /** What the page calls the site: "a big news site", or the visitor's own domain. */
  owner: string;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Wording {
  /** What the files are. */
  means: string;
  /** What the picture shows. The caption denies it, as Magritte would. */
  thing: string;
  plural?: boolean;
  /** 1 dry line. It may only say what the measurement shows. */
  line: (thing: Thing) => string;
}

export const kinds: Record<Kind, Wording> = {
  tape: {
    means: "Video that loads before anyone presses play",
    thing: "a television",
    line: (t) => `${count(t.files, "download")}, and nobody pressed play.`,
  },
  frame: {
    means: "Images heavier than they need to be",
    thing: "a painting",
    line: () => "A museum frame around a passport photo.",
  },
  battery: {
    means: "Code the page never ran",
    thing: "2 suitcases",
    plural: true,
    line: () => "Packed for a trip nobody took.",
  },
  flyers: {
    means: "Ads and marketing",
    thing: "a pavement sign",
    line: (t) =>
      `${count(t.files, "file")} from ${count(t.makers, "company", "companies")}, set down in front of your door.`,
  },
  letter: {
    means: "Fonts beyond the first 2",
    thing: "an encyclopedia",
    line: (t) => `${count(t.files, "font file")} on top of the 2 we left the site.`,
  },
  hexkey: {
    means: "Tools borrowed from other companies",
    thing: "a wrench",
    line: (t) => `Fetched from ${count(t.makers, "other workshop")} on every first visit.`,
  },
  tin: {
    means: "A cookie banner",
    thing: "a garden gnome",
    line: () => "It greets everyone at the door. Nobody invited it.",
  },
  die: {
    means: "An A/B test",
    thing: "a dartboard",
    line: () => "Every visitor downloads the experiment. Somebody is still aiming.",
  },
  cards: {
    means: "Audience trackers",
    thing: "a tape measure",
    line: () => "It measures everyone who comes in.",
  },
  key: {
    means: "Scripts we could not sort",
    thing: "a mousetrap",
    line: () => "From other companies. No category fits what it catches.",
  },
  pigeon: {
    means: "Social network scripts",
    thing: "a pair of binoculars",
    line: (t) => `${count(t.makers, "network")} ${t.makers === 1 ? "looks" : "look"} at your visitors through them.`,
  },
  strip: {
    means: "A tag manager",
    thing: "a toolbox",
    line: () => "Its only job is to bring more tools.",
  },
  camera: {
    means: "A visit recorder",
    thing: "a security camera",
    line: () => "It can film every visit. Ask who watched the last tape.",
  },
  phone: {
    means: "A chat bubble",
    thing: "a megaphone",
    line: () => "It loads before anyone has said hello.",
  },
  rosette: {
    means: "A review widget",
    thing: "3 trophies",
    plural: true,
    line: () => "Stars, delivered by another company.",
  },
};

export const weight = (bytes: number) =>
  bytes >= 999_500 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`;

/** Bits per second of the phone. Lighthouse's slow 4G profile is 1.6 × 1024 kbit/s; the page says 1.6 Mbit/s and counts with it. */
export const speed = 1.6e6;

/** Seconds to download that many bytes, and nothing else: no connection, no waiting, no rendering. */
export const wait = (bytes: number) => (bytes * 8) / speed;

export const seconds = (bytes: number) => {
  const whole = Math.round(wait(bytes));
  return whole < 1 ? "under 1 second" : count(whole, "second");
};

/** How large a thing looks next to the heaviest one: volume follows weight, with a floor so a finger can take it. */
export const scale = (bytes: number, heaviest: number, floor = 0.3) =>
  floor + (1 - floor) * Math.cbrt(bytes / heaviest);

export const carried = (site: Weighed, gone: Set<Kind>) =>
  site.total - site.things.reduce((sum, thing) => sum + (gone.has(thing.kind) ? thing.bytes : 0), 0);

// Names that only exist on a private network, and public names that point back into one.
const privateNames =
  /(^|\.)(local|localdomain|localhost|internal|intranet|private|lan|home|corp|test|example|invalid|onion|arpa|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me)$/;

/** A name with accents travels as xn--. The visitor reads it the way they typed it. */
function readable(typed: string, name: string) {
  if (!name.includes("xn--")) return name;
  const written = typed
    .replace(/^[a-z][a-z\d+.-]*:\/\//i, "")
    .split(/[/?#]/)[0]
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\.$/, "");
  if (!/^[\p{L}\p{M}\p{N}.-]+$/u.test(written)) return name;
  // Latin letters mixed with another alphabet in 1 label can pass for another name: show what travels.
  const mixed = (label: string) => /\p{Script=Latin}/u.test(label) && /(?!\p{Script=Latin})\p{L}/u.test(label);
  if (written.split(".").some(mixed)) return name;
  try {
    return new URL(`https://${written}`).hostname.replace(/\.$/, "") === name ? written : name;
  } catch {
    return name;
  }
}

/**
 * Reads a typed address. Returns the name to show and the page to weigh, or null for
 * what a public scale must never be sent: other protocols, ports, credentials, IP
 * addresses and names that only exist on a private network.
 */
export function readAddress(text: string): { host: string; url: string } | null {
  const typed = text.trim();
  // No address is that long, and nothing longer is read at all.
  if (!typed || typed.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  const name = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password) return null;
  // A domain name holds 253 characters at most, in labels of 63 that do not start or end with a hyphen.
  // The ending is a word, or xn-- for a non-Latin one such as .рф. That leaves out IP addresses.
  if (name.length > 253) return null;
  if (!/^([a-z\d]([a-z\d-]{0,61}[a-z\d])?\.)+([a-z]{2,63}|xn--[a-z\d-]{1,59})$/.test(name)) return null;
  if (privateNames.test(name)) return null;
  // Only the domain travels: a path or a query string can hold something personal.
  return { host: readable(typed, name).replace(/^www\./, ""), url: `https://${name}/` };
}

/** Piles boxes into columns the way things settle in a drawer: each on the lowest column. */
export function pile<T extends { h: number }>(things: T[], columns: number) {
  const heights = Array<number>(columns).fill(0);
  return things.map((thing) => {
    const column = heights.indexOf(Math.min(...heights));
    const placed = { ...thing, column, floor: heights[column] };
    heights[column] += thing.h;
    return placed;
  });
}

/**
 * The pieces a name may be broken between. Words split at spaces. A domain splits
 * after a hyphen and before a dot, and nowhere else: a word is never cut.
 */
export function pieces(name: string): { parts: string[]; glue: string } {
  if (name.includes(" ")) return { parts: name.split(/\s+/).filter(Boolean), glue: " " };
  return { parts: name.match(/\.?[^.-]+-?|[.-]/g) ?? [name], glue: "" };
}

/** Every way to set the name on `count` rows without cutting a piece, most even first. */
export function rows(name: string, count: number): string[][] {
  const { parts, glue } = pieces(name);
  if (count < 1 || count > parts.length) return [];
  const found: string[][] = [];
  const walk = (from: number, left: number, sofar: string[]) => {
    if (left === 1) {
      found.push([...sofar, parts.slice(from).join(glue)]);
      return;
    }
    for (let to = from + 1; to <= parts.length - left + 1; to++) {
      walk(to, left - 1, [...sofar, parts.slice(from, to).join(glue)]);
    }
  };
  walk(0, count, []);
  const longest = (set: string[]) => Math.max(...set.map((row) => row.length));
  return found.sort((a, b) => longest(a) - longest(b));
}
