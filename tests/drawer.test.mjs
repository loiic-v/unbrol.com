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

const known = [
  { name: "shop.be", isFirstParty: true },
  { name: "Ads Inc", category: "ad" },
  { name: "Consent Ltd", category: "consent-provider" },
];
const report = (requests, audits = {}, entities = known) => ({
  entities,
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
  assert.deepEqual(readAddress("yourshop.be."), { host: "yourshop.be", url: "https://yourshop.be/" });
});

test("a name with accents or another alphabet is weighed, and shown the way it was typed", () => {
  assert.deepEqual(readAddress("Crêperie.be/carte"), { host: "crêperie.be", url: "https://xn--crperie-kya.be/" });
  assert.deepEqual(readAddress("https://www.кремль.рф"), {
    host: "кремль.рф",
    url: "https://www.xn--e1ajeds9e.xn--p1ai/",
  });
  // Typed as it travels, it is shown as it travels.
  assert.equal(readAddress("xn--crperie-kya.be").host, "xn--crperie-kya.be");
  // 2 Cyrillic letters among Latin ones read as another shop: the name is shown as it travels.
  assert.deepEqual(readAddress("\u0440\u0430ypal.com"), { host: "xn--ypal-43d9g.com", url: "https://xn--ypal-43d9g.com/" });
  assert.equal(readAddress("caf\u00e9-\u043c\u0438\u0440.be").host.startsWith("xn--"), true);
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
    // Private names that a public resolver would still be asked about.
    "router.home.arpa",
    "nas.localdomain",
    "app.intranet",
    "x.private",
    "127.0.0.1.nip.io",
    "10.0.0.1.sslip.io",
    // Not names a registry would give out.
    "-a.be",
    "a-.be",
    `${"a".repeat(64)}.be`,
    `${"a".repeat(300)}.be`,
    `${"abcdefghi.".repeat(26)}be`,
    "a".repeat(1_000_000),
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
  // Nobody knows who.example: it may be the shop's second domain, so its script stays with the site.
  assert.deepEqual(bytes, { frame: 500_000, battery: 60_000, flyers: 40_000, tin: 30_000, letter: 7_000 });
  assert.equal(result.left, 10_000 + 30_000 + 3_000 + 7_000);
  assert.equal(result.left + result.things.reduce((sum, thing) => sum + thing.bytes, 0), result.total);
});

const own = (host, items) => items.map(([path, transferSize, resourceType]) => ({ url: `https://${host}${path}`, transferSize, resourceType, entity: host }));
const pileOf = (result) => Object.fromEntries(result.things.map((thing) => [thing.kind, thing.bytes]));

test("a live weighing never calls a site's own files brol", async (t) => {
  // sketch.com holds "ketch", the name of a cookie banner, in every address of its own.
  await t.test("sketch.com: 12 of its own files are not a cookie banner", () => {
    const files = own("www.sketch.com", [
      ["/", 38_000, "Document"],
      ...Array.from({ length: 11 }, (_, n) => [`/static/sketch-${n}.js`, 60_000, "Script"]),
    ]);
    const result = weigh(report(files, {}, [{ name: "www.sketch.com", isFirstParty: true }]));
    assert.deepEqual(result.things, []);
    assert.equal(result.left, 698_000);
  });
  for (const host of ["sketch-studio.be", "intercommunale.be"]) {
    await t.test(`${host}: 1 page and 1 photo are neither a cookie banner nor a chat bubble`, async () => {
      const files = own(host, [
        ["/", 30_000, "Document"],
        ["/photo.jpg", 400_000, "Image"],
      ]);
      const result = await measure(`https://${host}/`, answer(200, run(files, [{ name: host, isFirstParty: true }])));
      assert.equal(result.ok, true);
      assert.deepEqual(result.weighed.things, []);
      assert.equal(result.weighed.left, 430_000);
    });
  }
  // The same 2 sites when Lighthouse does not mark them as the page's own company.
  await t.test("the names stay clean when the report forgets whose files they are", () => {
    for (const host of ["sketch-studio.be", "intercommunale.be", "www.sketch.com"]) {
      const files = own(host, [["/photo.jpg", 400_000, "Image"], ["/app.js", 50_000, "Script"]]);
      assert.deepEqual(weigh(report(files, {}, [])).things, [], host);
    }
  });
  await t.test("a site built on Framer keeps the pictures its host serves", () => {
    const files = [
      ...own("atelier.be", [["/", 17_674, "Document"]]),
      ...Array.from({ length: 8 }, (_, n) => ({
        url: `https://framerusercontent.com/images/${n}.jpg`,
        transferSize: 170_000,
        resourceType: "Image",
        entity: "Framer",
      })),
      { url: "https://framerusercontent.com/sites/a/script.mjs", transferSize: 232_051, resourceType: "Script", entity: "Framer" },
    ];
    const entities = [
      { name: "atelier.be", isFirstParty: true },
      { name: "Framer", category: "hosting" },
    ];
    const result = weigh(report(files, {}, entities));
    assert.deepEqual(result.things, []);
    assert.equal(result.left, 1_609_725);
  });
  await t.test("a bakery on Wix is not fetched from another workshop", async () => {
    const files = [
      ...own("boulangerie.be", [["/", 200_000, "Document"]]),
      { url: "https://static.wixstatic.com/media/pain.jpg", transferSize: 900_000, resourceType: "Image", entity: "Wix" },
      { url: "https://static.parastorage.com/services/a.js", transferSize: 500_000, resourceType: "Script", entity: "Wix" },
    ];
    const entities = [
      { name: "boulangerie.be", isFirstParty: true },
      { name: "Wix", category: "hosting" },
    ];
    const result = await measure("https://boulangerie.be/", answer(200, run(files, entities)));
    assert.deepEqual(result.weighed.things, []);
    assert.equal(result.weighed.left, 1_600_000);
  });
  await t.test("a delivery network, a payment form and a map stay with the site", () => {
    const files = [
      ...own("shop.be", [["/", 10_000, "Document"]]),
      { url: "https://cdn.jsdelivr.net/npm/x.js", transferSize: 40_000, resourceType: "Script", entity: "JSDelivr CDN" },
      { url: "https://js.stripe.com/v3/", transferSize: 60_000, resourceType: "Script", entity: "Stripe" },
      { url: "https://www.paypal.com/sdk/js", transferSize: 50_000, resourceType: "Script", entity: "PayPal" },
      { url: "https://maps.googleapis.com/maps/api/js", transferSize: 70_000, resourceType: "Script", entity: "Google Maps" },
    ];
    const entities = [
      { name: "shop.be", isFirstParty: true },
      { name: "JSDelivr CDN", category: "cdn" },
      { name: "Stripe", category: "utility" },
      { name: "PayPal", category: "utility" },
      { name: "Google Maps", category: "utility" },
    ];
    const result = weigh(report(files, {}, entities));
    assert.deepEqual(result.things, []);
    assert.equal(result.left, result.total);
  });
  // The public list files these hosts under "utility". A shop's photos live there.
  const stores = {
    imgix: "shop.imgix.net",
    "Firebase Storage": "firebasestorage.googleapis.com",
    "Google Cloud Storage": "storage.googleapis.com",
    Fastly: "shop.global.ssl.fastly.net",
    CDN77: "1234567890.rsc.cdn77.org",
    Akamai: "shop.akamaized.net",
  };
  for (const [company, name] of Object.entries(stores)) {
    await t.test(`a photo, a style sheet and a script kept at ${company} stay with the site`, () => {
      const files = [
        ...own("shop.be", [["/", 10_000, "Document"]]),
        { url: `https://${name}/photo.jpg`, transferSize: 500_000, resourceType: "Image", entity: company },
        { url: `https://${name}/shop.css`, transferSize: 30_000, resourceType: "Stylesheet", entity: company },
        { url: `https://${name}/shop.js`, transferSize: 80_000, resourceType: "Script", entity: company },
      ];
      const result = weigh(report(files, {}, [{ name: "shop.be", isFirstParty: true }, { name: company, category: "utility" }]));
      assert.deepEqual(result.things, []);
      assert.equal(result.left, 620_000);
    });
  }
  await t.test("a tool the public list knows by its own address at a file host goes on the pile", () => {
    // Addresses from the public list, each with the category it gives the company.
    const tools = [
      ["Crazy Egg", "analytics", "https://dnn506yrbagrg.cloudfront.net/pages/scripts/0011/2233.js", "Script", 40_000],
      ["AB Tasty", "analytics", "https://d1447tq2m68ekg.cloudfront.net/tag.js", "Script", 60_000],
      ["Freshdesk", "customer-success", "https://d36mpcpuzc4ztk.cloudfront.net/widget.js", "Script", 70_000],
      ["Smartsupp", "customer-success", "https://smartsupp-widget-161959.c.cdn77.org/built/widget.js", "Script", 50_000],
      ["The Trade Desk", "ad", "https://d1eoo1tco6rr5e.cloudfront.net/up_loader.js", "Script", 20_000],
      ["Sumo", "marketing", "https://sumo.b-cdn.net/api/load.js", "Script", 30_000],
      ["Facebook", "social", "https://fbcdn-photos-e-a.akamaihd.net/face.jpg", "Image", 90_000],
      ["Wistia", "video", "https://embedwistia-a.akamaihd.net/player.js", "Script", 110_000],
    ];
    // The site's own files on the same hosts, as the list names those hosts or not at all.
    const kept = [
      ["Amazon CloudFront", "utility", "https://d111111abcdef8.cloudfront.net/photo.jpg", "Image", 400_000],
      ["Amazon CloudFront", "utility", "https://d111111abcdef8.cloudfront.net/shop.js", "Script", 80_000],
      ["Akamai", "cdn", "https://shop-a.akamaihd.net/photo.jpg", "Image", 300_000],
      ["Datacamp", "utility", "https://1234567890.rsc.cdn77.org/photo.jpg", "Image", 200_000],
      [undefined, undefined, "https://shop.b-cdn.net/photo.jpg", "Image", 100_000],
      [undefined, undefined, "https://shop.b-cdn.net/shop.js", "Script", 10_000],
    ];
    const files = [
      ...own("shop.be", [["/", 10_000, "Document"]]),
      ...[...tools, ...kept].map(([entity, , url, resourceType, transferSize]) => ({ url, transferSize, resourceType, entity })),
    ];
    const entities = [
      { name: "shop.be", isFirstParty: true },
      ...new Map([...tools, ...kept].filter(([name]) => name).map(([name, category]) => [name, { name, category }])).values(),
    ];
    const result = weigh(report(files, {}, entities));
    assert.deepEqual(pileOf(result), { cards: 100_000, phone: 120_000, flyers: 50_000, pigeon: 90_000, tape: 110_000 });
    assert.equal(result.left, 1_100_000);
  });
  await t.test("a utility company we cannot place keeps its pictures and styles, and its script is a borrowed tool", () => {
    const files = [
      ...own("shop.be", [["/", 10_000, "Document"]]),
      { url: "https://img.widgets.example/photo.jpg", transferSize: 500_000, resourceType: "Image", entity: "Widgets Ltd" },
      { url: "https://img.widgets.example/w.css", transferSize: 30_000, resourceType: "Stylesheet", entity: "Widgets Ltd" },
      { url: "https://img.widgets.example/w.js", transferSize: 80_000, resourceType: "Script", entity: "Widgets Ltd" },
    ];
    const entities = [{ name: "shop.be", isFirstParty: true }, { name: "Widgets Ltd", category: "utility" }];
    assert.deepEqual(pileOf(weigh(report(files, {}, entities))), { hexkey: 80_000 });
    // With the site's domains listed by hand, a picture host that is not on the list is someone else's.
    assert.deepEqual(pileOf(weigh(report(files, {}, entities), [])), { hexkey: 610_000 });
  });
  await t.test("the check that lets a person through a form stays, the rest of that company does not", () => {
    const stay = [
      "https://cdn.checkout.com/js/framesv2.min.js",
      "https://www.google.com/recaptcha/api.js",
      "https://www.gstatic.com/recaptcha/releases/abc/recaptcha__en.js",
      "https://www.recaptcha.net/recaptcha/api.js",
      "https://js.hcaptcha.com/1/api.js",
      "https://challenges.cloudflare.com/turnstile/v0/api.js",
    ];
    const go = ["https://www.google.com/cse/cse.js", "https://www.gstatic.com/charts/loader.js", "https://recaptcha.example/recaptcha/api.js"];
    const files = [
      ...own("shop.be", [["/", 10_000, "Document"]]),
      ...[...stay, ...go].map((url) => ({ url, transferSize: 20_000, resourceType: "Script", entity: "Helpers" })),
    ];
    const result = weigh(report(files, {}, [{ name: "shop.be", isFirstParty: true }, { name: "Helpers", category: "utility" }]));
    assert.deepEqual(pileOf(result), { hexkey: 60_000 });
    assert.equal(result.left, 10_000 + 20_000 * stay.length);
  });
});

test("a tool is known by its host name, on another company's host only", () => {
  const hosts = {
    tin: ["cdn.cookielaw.org", "consent.cookiebot.com", "sdk.privacy-center.org", "app.usercentrics.eu", "static.axept.io", "cdn.iubenda.com", "global.ketchcdn.com"],
    phone: ["widget.intercom.io", "js.intercomcdn.com", "static.zdassets.com", "client.crisp.chat", "embed.tawk.to", "code.tidio.co", "static.iadvize.com"],
    camera: ["static.hotjar.com", "t.contentsquare.net", "www.clarity.ms", "edge.fullstory.com"],
    die: ["cdn.optimizely.com", "dev.visualwebsiteoptimizer.com", "try.abtasty.com", "abc.kameleoon.eu"],
    rosette: ["widget.trustpilot.com", "apps.bazaarvoice.com", "staticw2.yotpo.com"],
    flyers: ["imasdk.googleapis.com"],
    cards: ["secure.quantserve.com", "sb.scorecardresearch.com"],
  };
  for (const [kind, names] of Object.entries(hosts)) {
    for (const name of names) {
      const files = [...page.slice(0, 2), { url: `https://${name}/tag.js`, transferSize: 25_000, resourceType: "Script" }];
      assert.deepEqual(pileOf(weigh(report(files))), { [kind]: 25_000 }, name);
    }
  }
  // A look-alike is not the tool: the name must end in the tool's own domain.
  for (const name of ["notintercom.io.example.org", "hotjar.com.shop.be", "mycookiebot.computer", "optimizely.com.evil.net"]) {
    const files = [...page.slice(0, 2), { url: `https://${name}/tag.js`, transferSize: 25_000, resourceType: "Script" }];
    assert.deepEqual(weigh(report(files)).things, [], name);
  }
  // A banner the site serves itself is still a banner when its file has the product's own name.
  const banner = own("shop.be", [["/", 10_000, "Document"], ["/consent/otSDKStub.js", 21_000, "Script"]]);
  assert.deepEqual(pileOf(weigh(report(banner))), { tin: 21_000 });
});

test("each category of the public list goes to its own thing", () => {
  const sorted = {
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
    other: "key",
    content: "key",
  };
  for (const [category, kind] of Object.entries(sorted)) {
    const files = [...page.slice(0, 2), { url: "https://partner.example/x.js", transferSize: 25_000, resourceType: "Script", entity: "Partner" }];
    const entities = [{ name: "shop.be", isFirstParty: true }, { name: "Partner", category }];
    assert.deepEqual(pileOf(weigh(report(files, {}, entities))), { [kind]: 25_000 }, category);
  }
  // A name that only looks like a category is no category.
  for (const category of ["constructor", "toString", "__proto__", 7, null]) {
    const files = [...page.slice(0, 2), { url: "https://partner.example/x.js", transferSize: 25_000, resourceType: "Script", entity: "Partner" }];
    const entities = [{ name: "shop.be", isFirstParty: true }, { name: "Partner", category }];
    const result = weigh(report(files, {}, entities));
    assert.ok(result.things.every((thing) => thing.kind === "key"), String(category));
    assert.equal(result.total, 125_000);
  }
});

test("with the site's own domains listed by hand, hosts and unknown companies are sorted too", () => {
  const files = [
    ...page.slice(0, 2),
    { url: "https://static.shopcdn.example/app.js", transferSize: 80_000, resourceType: "Script" },
    { url: "https://host.example/lib.js", transferSize: 30_000, resourceType: "Script", entity: "Host" },
    { url: "https://fast.example/lib.js", transferSize: 20_000, resourceType: "Script", entity: "Fast" },
    { url: "https://who.example/x.js", transferSize: 7_000, resourceType: "Script" },
  ];
  const entities = [
    { name: "shop.be", isFirstParty: true },
    { name: "Host", category: "hosting" },
    { name: "Fast", category: "cdn" },
  ];
  const result = weigh(report(files, {}, entities), ["shopcdn.example"]);
  assert.deepEqual(pileOf(result), { hexkey: 50_000, key: 7_000 });
  assert.equal(result.left, 180_000);
  // The same report without the list: only what is certain leaves the site.
  assert.deepEqual(weigh(report(files, {}, entities)).things, []);
});

test("code the page never ran counts once per file, script or style sheet", () => {
  const files = own("shop.be", [
    ["/", 10_000, "Document"],
    ["/app.js", 90_000, "Script"],
    ["/site.css", 50_000, "Stylesheet"],
  ]);
  const result = weigh(
    report(files, {
      "unused-javascript": [{ url: "https://shop.be/app.js", wastedBytes: 40_000 }],
      "unused-css-rules": [
        { url: "https://shop.be/site.css", wastedBytes: 30_000 },
        { url: "https://shop.be/site.css", wastedBytes: 30_000 },
        { url: "https://shop.be/site.css", wastedBytes: "30000" },
      ],
    }),
  );
  assert.deepEqual(result.things, [{ kind: "battery", bytes: 70_000, files: 2, makers: 0 }]);
  assert.equal(result.left, 80_000);
});

const answer = (status, body) => async () => Response.json(body, { status });
const run = (items, entities) => ({ status: "success", data: { insights: { lighthouse: report(items, {}, entities) } } });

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
    // The same status with quota left: more than 2 weighings at once from 1 connection.
    [answer(429, { status: "fail", code: "ECONCURRENCY" }), "busy"],
    [answer(408, { status: "fail", code: "EBRWSRTIMEOUT" }), "slow"],
    [answer(200, { status: "fail", code: "ETIMEOUT" }), "slow"],
    [answer(400, { status: "fail", code: "EINVALURL" }), "refused"],
    [answer(200, { status: "success", data: {} }), "refused"],
    [answer(200, run([])), "refused"],
    [async () => new Response("<html>", { status: 502 }), "silent"],
    [async () => Promise.reject(new TypeError("Failed to fetch")), "silent"],
    [async (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))), "slow"],
    // Safari and Firefox report our own timeout as an abort.
    [
      async (url, { signal }) =>
        new Promise((resolve, reject) =>
          signal.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError"))),
        ),
      "slow",
    ],
    // The headers arrive, then the body stalls until our patience runs out.
    [
      async (url, { signal }) => ({
        status: 200,
        ok: true,
        json: () =>
          new Promise((resolve, reject) =>
            signal.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError"))),
          ),
      }),
      "slow",
    ],
    // Answers that are not a report at all.
    [answer(200, null), "silent"],
    [answer(200, "weighed"), "refused"],
    [answer(200, []), "refused"],
    [answer(200, { status: "success", data: { insights: { lighthouse: { audits: { "network-requests": { details: { items: [null] } } } } } } }), "refused"],
    [answer(200, { status: "success", data: { insights: { lighthouse: { audits: { "network-requests": { details: { items: {} } } } } } } }), "refused"],
    [answer(200, { status: "success", data: { insights: { lighthouse: { audits: { "network-requests": null } } } } }), "refused"],
    // A weight written as text is not a weight: nobody reads 500,000 seconds off it.
    [answer(200, run([{ url: "https://shop.be/", transferSize: "99999999", resourceType: "Document", entity: "shop.be" }])), "refused"],
    [answer(200, run([{ url: "https://shop.be/", transferSize: Infinity, resourceType: "Document", entity: "shop.be" }])), "refused"],
    [answer(200, run([{ url: "https://shop.be/", transferSize: -5, resourceType: "Document", entity: "shop.be" }])), "refused"],
  ];
  for (const [fetcher, failure] of cases) {
    assert.deepEqual(await measure("https://shop.be/", fetcher, 30), { ok: false, failure });
  }
});

test("a report with odd entries is still weighed, on what it really holds", async () => {
  const items = [
    ...page,
    null,
    "a string",
    { url: 5, transferSize: 4_000 },
    { url: "https://shop.be/b.js", transferSize: "1000", resourceType: "Script", entity: "shop.be" },
    { url: "https://partner.example/p.js", transferSize: 25_000, resourceType: "Script", entity: "constructor" },
    { url: "https://other.example/o.js", transferSize: 5_000, resourceType: "Script", entity: { name: "Ads Inc" } },
  ];
  const body = run(items, [...known, null, "x", { name: "constructor", category: "constructor" }, { category: "ad" }]);
  const result = await measure("https://shop.be/", answer(200, body));
  assert.equal(result.ok, true);
  assert.equal(result.weighed.total, 170_900 + 25_000 + 5_000);
  assert.deepEqual(pileOf(result.weighed), { flyers: 40_000, tin: 30_000, key: 25_000 });
});

test("the scale is given a full minute before the page calls it slow", async () => {
  // A weighing takes 6 to 30 seconds. This one answers after a third of a second.
  const late = async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return Response.json(run(page));
  };
  assert.equal((await measure("https://shop.be/", late)).ok, true);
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

test("the page says who weighs a visitor's address, in How we weigh and nowhere under the field", () => {
  const html = read("dist/drawer/index.html").replace(/\s+/g, " ");
  const method = html.slice(html.indexOf('id="method-title"'));
  for (const fact of [/domain name/, /IP address/, /Microlink Labs in Murcia, Spain/, /15 days/, /United States/]) {
    assert.match(method, fact);
  }
  assert.match(method, /<a href="https:\/\/microlink\.io\/privacy"[^>]*>privacy page<\/a>/);
  assert.match(method, /<a href="#contact">write to us<\/a>/);
  // What starts the request, and where to object or complain.
  assert.match(method, /Nothing is sent until you press (")Weigh it\1\./);
  assert.match(method, /To ask a question or object, <a href="#contact">/);
  assert.match(
    method,
    /complain to the <a href="https:\/\/www\.dataprotectionauthority\.be\/citizen\/actions\/lodge-a-complaint"[^>]*>\s*Belgian Data Protection Authority\s*<\/a\s*>\./,
  );
  const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
  assert.doesNotMatch(form, /Microlink|IP address/);
});

test("the homepage sentence about drawers leads to the drawer", () => {
  const html = read("dist/index.html").replace(/\s+/g, " ");
  assert.match(html, /just in case\. <a href="\/drawer\/"[^>]*>Websites have drawers too\.<\/a>/);
  assert.equal(html.match(/href="\/drawer\/"/g).length, 1);
});
