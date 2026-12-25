import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
  kinds,
  weight,
  wait,
  seconds,
  scale,
  carried,
  readAddress,
  pile,
  pieces,
  rows,
} from "../src/drawer/sums.ts";
import { weigh, kinds as order } from "../src/drawer/weigh.ts";
import { measure, request } from "../src/drawer/measure.ts";

const at = (file) => new URL(`../${file}`, import.meta.url);
const read = (file) => readFileSync(at(file), "utf8");
const sites = JSON.parse(read("src/drawer/sites.json"));
const sprites = JSON.parse(read("src/drawer/sprites.json"));
const prompts = JSON.parse(read("design/drawer/prompts.json"));

const report = (requests, audits = {}) => ({
  entities: [
    { name: "shop.be", isFirstParty: true },
    { name: "Ads Inc", category: "ad" },
    { name: "Consent Ltd", category: "consent-provider" },
  ],
  audits: {
    "network-requests": { details: { items: requests } },
    ...Object.fromEntries(Object.entries(audits).map(([name, items]) => [name, { details: { items } }])),
  },
});
const page = [
  { url: "https://shop.be/", transferSize: 10_000, resourceType: "Document", entity: "shop.be" },
  { url: "https://shop.be/app.js", transferSize: 90_000, resourceType: "Script", entity: "shop.be" },
  { url: "https://ads.example/a.js", transferSize: 40_000, resourceType: "Script", entity: "Ads Inc" },
  { url: "https://cmp.example/c.js", transferSize: 30_000, resourceType: "Script", entity: "Consent Ltd" },
  { url: "https://who.example/x.js", transferSize: 900, resourceType: "Script" },
];

test("each measured site adds up: its brol plus what is left is the page", () => {
  assert.equal(sites.length, 3);
  for (const site of sites) {
    const brol = site.things.reduce((sum, thing) => sum + thing.bytes, 0);
    assert.equal(brol + site.left, site.total, site.id);
    assert.equal(new Set(site.things.map((thing) => thing.kind)).size, site.things.length, site.id);
    // The published total is the median of the 3 loads.
    assert.equal([...site.totals].sort((a, b) => a - b)[1], site.total, site.id);
  }
});

test("the seconds on the page are the measured bytes at 1.6 Mbit/s", () => {
  assert.equal(wait(200_000), 1);
  const shown = Object.fromEntries(
    sites.map((site) => [site.id, [Math.round(wait(site.total)), Math.round(wait(site.left))]]),
  );
  assert.deepEqual(shown, { news: [77, 23], shop: [15, 5], holiday: [28, 8] });
  const news = sites.find((site) => site.id === "news");
  assert.equal(seconds(news.total), "77 seconds");
  assert.equal(seconds(news.left), "23 seconds");
  assert.equal(seconds(200_000), "1 second");
  assert.equal(seconds(40_000), "under 1 second");
});

test("every kind has its words and its pictures, and a caption never prints a hole", () => {
  assert.deepEqual(Object.keys(kinds).sort(), [...order].sort());
  for (const kind of order) {
    for (const thing of [
      { kind, bytes: 5000, files: 1, makers: 1 },
      { kind, bytes: 5000, files: 12, makers: 3 },
    ]) {
      const line = kinds[kind].line(thing);
      assert.match(line, /\.$/, kind);
      assert.doesNotMatch(line, /undefined|NaN|\b1 (files|downloads|companies|networks|workshops)\b/, line);
    }
    assert.ok(sprites[kind]?.w > 0 && sprites[kind].h > 0, kind);
    for (const format of ["avif", "webp"]) assert.ok(existsSync(at(`public/images/drawer/${kind}.${format}`)), kind);
    assert.ok(prompts.objects[kind]?.prompt.includes("#ffffff"), `no prompt for ${kind}`);
  }
});

test("the published data names no measured site", () => {
  const text = read("src/drawer/sites.json") + JSON.stringify(Object.values(kinds).map((kind) => kind.means));
  assert.doesNotMatch(text, /https?:|www\.|\.(com|be|nl|fr)\b/i);
});

test("weights read in kB below 1 MB and in MB from there", () => {
  assert.equal(weight(400), "1 kB");
  assert.equal(weight(57_000), "57 kB");
  assert.equal(weight(999_499), "999 kB");
  assert.equal(weight(999_500), "1.0 MB");
  assert.equal(weight(15_361_583), "15.4 MB");
});

test("removing things takes their bytes off, down to what is left", () => {
  const [site] = sites;
  const gone = new Set();
  assert.equal(carried(site, gone), site.total);
  gone.add(site.things[0].kind);
  assert.equal(carried(site, gone), site.total - site.things[0].bytes);
  for (const thing of site.things) gone.add(thing.kind);
  assert.equal(carried(site, gone), site.left);
});

test("size follows the cube root of weight and never goes under the floor", () => {
  assert.equal(scale(800, 800), 1);
  assert.equal(scale(100, 800, 0.2), 0.2 + 0.8 * 0.5);
  assert.ok(scale(1, 8_000_000) >= 0.3);
  assert.ok(scale(4_000, 8_000) > scale(2_000, 8_000));
});

test("an address becomes a name to show and a homepage to weigh", () => {
  assert.deepEqual(readAddress("  https://www.Example-Shop.be/promo?token=1#x "), {
    host: "example-shop.be",
    url: "https://www.example-shop.be/",
  });
  assert.deepEqual(readAddress("shop.example.co.uk"), { host: "shop.example.co.uk", url: "https://shop.example.co.uk/" });
  assert.equal(readAddress("HTTP://YourShop.be").url, "https://yourshop.be/");
  assert.ok(readAddress("crêperie.be"));
});

test("an address a public scale must never be sent is refused", () => {
  for (const bad of [
    "",
    "   ",
    "hello",
    "my shop.be",
    "localhost",
    "127.0.0.1",
    "2130706433",
    "0x7f.1",
    "192.168.1.10/admin",
    "[::1]",
    "printer.local",
    "router.lan",
    "metadata.google.internal",
    "site.test",
    "yourshop.be:8080",
    "https://user:secret@yourshop.be",
    "ftp://yourshop.be",
    "file:///etc/hosts",
    "javascript:alert(1)",
  ]) {
    assert.equal(readAddress(bad), null, bad);
  }
});

test("things pile on the lowest column and never overlap", () => {
  const placed = pile([{ h: 50 }, { h: 30 }, { h: 20 }, { h: 20 }, { h: 10 }], 2);
  assert.deepEqual(placed.map((thing) => [thing.column, thing.floor]), [[0, 0], [1, 0], [1, 30], [0, 50], [1, 50]]);
  for (const a of placed) {
    for (const b of placed) {
      if (a === b || a.column !== b.column) continue;
      assert.ok(a.floor + a.h <= b.floor || b.floor + b.h <= a.floor);
    }
  }
});

test("a name breaks between words, after a hyphen or before a dot, and never inside a word", () => {
  assert.deepEqual(rows("a big news site", 2)[0], ["a big", "news site"]);
  assert.deepEqual(rows("yourshop.be", 2)[0], ["yourshop", ".be"]);
  assert.deepEqual(rows("my-very-long-shop-name.co.uk", 3)[0], ["my-very-", "long-shop-", "name.co.uk"]);
  assert.deepEqual(rows("thisisaverylongdomainname.com", 3), []);
  for (const name of ["boulangerie-du-coin.brussels", "a.b-c.de", "xn--crperie-6ya.be", "a big electronics shop"]) {
    const { parts, glue } = pieces(name);
    assert.equal(parts.join(glue), name);
    for (let count = 1; count <= parts.length; count++) {
      for (const split of rows(name, count)) {
        assert.equal(split.length, count);
        assert.equal(split.join(glue), name);
        // Every row starts and ends on a piece boundary.
        let rest = name;
        for (const row of split) {
          assert.ok(rest.startsWith(row));
          rest = rest.slice(row.length + glue.length);
          assert.ok(!/^[a-z\d]/i.test(rest) || glue === " " || /-$/.test(row), `${name} cut inside a word: ${split}`);
        }
      }
    }
  }
});

test("every downloaded byte is counted once, on the pile or in the site", () => {
  const app = "https://shop.be/app.js";
  const photo = "https://shop.be/photo.jpg";
  const result = weigh(
    report(
      [
        ...page.slice(0, 4),
        { url: photo, transferSize: 500_000, resourceType: "Image", entity: "shop.be" },
        { url: "https://who.example/x.js", transferSize: 7_000, resourceType: "Script" },
        ...[1, 2, 3, 4].map((n) => ({
          url: `https://shop.be/${n}.woff2`,
          transferSize: n * 1000,
          resourceType: "Font",
          entity: "shop.be",
        })),
      ],
      {
        // The ad script is already on the pile: its unused part must not count again.
        "unused-javascript": [
          { url: app, wastedBytes: 60_000 },
          { url: "https://ads.example/a.js", wastedBytes: 35_000 },
        ],
        // Lighthouse can report more waste than the file weighs on the network.
        "image-delivery-insight": [{ url: photo, wastedBytes: 900_000 }],
      },
    ),
  );
  const bytes = Object.fromEntries(result.things.map((thing) => [thing.kind, thing.bytes]));
  assert.deepEqual(bytes, { frame: 500_000, battery: 60_000, flyers: 40_000, tin: 30_000, key: 7_000, letter: 7_000 });
  assert.equal(result.left, 10_000 + 30_000 + 3_000);
  assert.equal(result.left + result.things.reduce((sum, thing) => sum + thing.bytes, 0), result.total);
});

const answer = (status, body) => async () => Response.json(body, { status });
const run = (items) => ({ status: "success", data: { insights: { lighthouse: report(items) } } });

test("only the homepage address and the needed fields are asked of the scale", () => {
  const url = new URL(request("https://www.yourshop.be/"));
  assert.equal(url.origin, "https://api.microlink.io");
  assert.equal(url.searchParams.get("url"), "https://www.yourshop.be/");
  assert.equal(url.searchParams.get("insights.lighthouse"), "true");
  const fields = url.searchParams.get("filter").split(",");
  assert.ok(fields.every((field) => field.startsWith("insights.lighthouse.")));
  assert.ok(fields.some((field) => field.endsWith("network-requests.details.items")));
  assert.doesNotMatch(url.search, /screenshot|key=/);
});

test("a live weighing sorts the report and leaves crumbs with the site", async () => {
  const result = await measure("https://shop.be/", answer(200, run(page)));
  assert.equal(result.ok, true);
  assert.equal(result.weighed.total, 170_900);
  assert.deepEqual(
    result.weighed.things.map((thing) => [thing.kind, thing.bytes]),
    [
      ["flyers", 40_000],
      ["tin", 30_000],
    ],
  );
  assert.equal(result.weighed.left, 100_900);
});

test("a failed weighing says why and never brings a number back", async () => {
  const cases = [
    [answer(429, { status: "fail", code: "ERATE" }), "closed"],
    [answer(408, { status: "fail", code: "EBRWSRTIMEOUT" }), "slow"],
    [answer(200, { status: "fail", code: "ETIMEOUT" }), "slow"],
    [answer(400, { status: "fail", code: "EINVALURL" }), "refused"],
    [answer(200, { status: "success", data: {} }), "refused"],
    [answer(200, run([])), "refused"],
    [async () => new Response("<html>", { status: 502 }), "silent"],
    [async () => Promise.reject(new TypeError("Failed to fetch")), "silent"],
    [async (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))), "slow"],
  ];
  for (const [fetcher, failure] of cases) {
    assert.deepEqual(await measure("https://shop.be/", fetcher, 30), { ok: false, failure });
  }
});

// The page sells lightness, so its own first load has a budget: 200 kB over the network,
// which is 1 second on the phone it talks about. `npm test` builds the site first.
test("the drawer page opens within its 200 kB budget", () => {
  const html = read("dist/drawer/index.html");
  const files = new Set(["drawer/index.html", "fonts/archivo-black.woff2"]);
  for (const [, path] of html.matchAll(/(?:src|href)="\/(_astro\/[^"]+\.(?:js|css))"/g)) files.add(path);
  for (const [, path] of html.matchAll(/url\(\/?(_astro\/[^)"']+\.woff2)\)/g)) files.add(path);
  const news = sites.find((site) => site.id === "news");
  for (const thing of news.things) files.add(`images/drawer/${thing.kind}.avif`);
  let bytes = 0;
  for (const file of files) {
    const path = at(`dist/${file}`);
    // Text travels compressed. Fonts and pictures already are.
    bytes += /\.(html|js|css)$/.test(file) ? gzipSync(readFileSync(path)).length : statSync(path).size;
  }
  assert.ok(files.size >= 14, `only ${files.size} files found`);
  assert.ok(bytes < 200_000, `${bytes} bytes`);
  assert.match(html, /weighs under 200 kB/);
  // The homepage photographs belong to the homepage.
  assert.doesNotMatch(html, /brussels\.webp|sky\.webp/);
});
