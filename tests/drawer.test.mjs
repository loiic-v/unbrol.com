import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  kinds,
  weight,
  wait,
  scale,
  carried,
  load,
  readAddress,
  pile,
  around,
} from "../design/drawer/shared.mjs";

const at = (file) => new URL(`../design/drawer/${file}`, import.meta.url);
const sites = JSON.parse(readFileSync(at("sites.json"), "utf8"));
const meta = JSON.parse(readFileSync(at("assets/meta.json"), "utf8"));

test("each measured site adds up: its brol plus what is left is the page", () => {
  assert.equal(sites.length, 3);
  for (const site of sites) {
    const brol = site.things.reduce((sum, thing) => sum + thing.bytes, 0);
    assert.equal(brol + site.left, site.total, site.id);
    assert.ok(site.things.length >= 10, site.id);
    assert.equal(new Set(site.things.map((thing) => thing.kind)).size, site.things.length, site.id);
  }
});

test("every kind of brol in the data has its words and its photographed object", () => {
  for (const site of sites) {
    for (const thing of site.things) {
      const kind = kinds[thing.kind];
      assert.ok(kind, thing.kind);
      assert.match(kind.line(thing), /\.$/);
      assert.doesNotMatch(kind.line(thing), /undefined|NaN/);
      assert.ok(meta[kind.sprite], kind.sprite);
      assert.ok(existsSync(at(`assets/${kind.sprite}.webp`)), kind.sprite);
    }
  }
});

test("the data names no measured site", () => {
  const text = JSON.stringify(sites) + JSON.stringify(Object.values(kinds).map((kind) => [kind.means, kind.thing]));
  assert.doesNotMatch(text, /https?:|www\.|\.(com|be|nl|fr)\b/i);
});

test("weights read in kB below 1 MB and in MB from there", () => {
  assert.equal(weight(400), "1 kB");
  assert.equal(weight(57_000), "57 kB");
  assert.equal(weight(999_499), "999 kB");
  assert.equal(weight(999_500), "1.0 MB");
  assert.equal(weight(15_361_583), "15.4 MB");
});

test("the wait is the download alone at 1.6 Mbit/s", () => {
  assert.equal(wait(200_000), 1);
  const news = sites.find((site) => site.id === "news");
  assert.equal(Math.round(wait(news.total)), 77);
  assert.equal(Math.round(wait(news.left)), 23);
});

test("removing things takes their bytes off, down to what is left", () => {
  const [site] = sites;
  const gone = new Set();
  assert.equal(carried(site, gone), site.total);
  assert.equal(load(site, gone), 1);
  gone.add(site.things[0].kind);
  assert.equal(carried(site, gone), site.total - site.things[0].bytes);
  for (const thing of site.things) gone.add(thing.kind);
  assert.equal(carried(site, gone), site.left);
  assert.equal(load(site, gone), 0);
});

test("size follows the cube root of weight and never goes under the floor", () => {
  assert.equal(scale(800, 800), 1);
  assert.equal(scale(100, 800, 0.2), 0.2 + 0.8 * 0.5);
  assert.ok(scale(1, 8_000_000) >= 0.3);
  assert.ok(scale(4_000, 8_000) > scale(2_000, 8_000));
});

test("an address becomes a bare host", () => {
  assert.equal(readAddress("  https://www.Example-Shop.be/promo?x=1 "), "example-shop.be");
  assert.equal(readAddress("shop.example.co.uk"), "shop.example.co.uk");
  assert.equal(readAddress("http://example.org"), "example.org");
});

test("an address a public scan must never fetch is refused", () => {
  for (const bad of [
    "",
    "   ",
    "localhost",
    "127.0.0.1",
    "192.168.1.10",
    "[::1]",
    "printer.local",
    "wiki.internal",
    "site.test",
    "example.org:8080",
    "user:secret@example.org",
    "ftp://example.org",
    "file:///etc/hosts",
    "javascript:alert(1)",
    "not an address",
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

test("the current goes around a stone and comes back to its line", () => {
  const radius = 60;
  for (const height of [0.5, 10, 40, 90]) {
    for (let along = -200; along <= 200; along += 20) {
      const y = around(height, along, radius);
      assert.ok(Math.hypot(along, y) >= radius - 0.01, `inside the stone at ${along}, ${height}`);
      assert.ok(y >= height - 0.01);
    }
    assert.ok(Math.abs(around(height, 4000, radius) - height) < 0.2);
    assert.equal(around(-height, 0, radius), -around(height, 0, radius));
    assert.ok(Math.abs(around(height, 80, radius) - around(height, -80, radius)) < 1e-9);
  }
  assert.ok(around(10, 0, radius) > around(10, 120, radius));
});
