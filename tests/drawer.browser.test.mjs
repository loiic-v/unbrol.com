// The drawer in a real browser, with the scale replaced by answers written here.
// `npm test` builds the site first; this file serves dist/ and lets nothing else out.
//
// It needs a Chromium: CHROME_PATH, or `npx playwright-core install chromium`.
// DRAWER_ENGINE=webkit or firefox runs the same checks in those engines.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import * as playwright from "playwright-core";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const engine = process.env.DRAWER_ENGINE ?? "chromium";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".avif": "image/avif", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml" };

let server;
let browser;
let origin;

before(async () => {
  server = createServer((request, response) => {
    let file = join(dist, normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!file.startsWith(dist) || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const found = [process.env.CHROME_PATH, join(homedir(), ".local/bin/chrome-for-testing"), playwright.chromium.executablePath()];
  const executablePath = engine === "chromium" ? found.find((path) => path && existsSync(path)) : undefined;
  if (engine === "chromium" && !executablePath) {
    throw new Error("No Chromium for the browser test. Set CHROME_PATH or run: npx playwright-core install chromium");
  }
  browser = await playwright[engine].launch({ executablePath });
});
after(async () => {
  await browser?.close();
  server?.close();
});

const file = (url, transferSize, resourceType, entity) => ({ url, transferSize, resourceType, entity });
const answer = (items) => ({
  status: 200,
  body: {
    status: "success",
    data: {
      insights: {
        lighthouse: {
          entities: [
            { name: "yourshop.be", isFirstParty: true },
            { name: "Ads <img src=x onerror=alert(1)>", category: "ad" },
            { name: "Tags Ltd", category: "tag-manager" },
          ],
          audits: { "network-requests": { details: { items } } },
        },
      },
    },
  },
});
// 800 kB: 4 seconds on the page's phone. Half of it is ads.
const shop = answer([
  file("https://yourshop.be/", 200_000, "Document", "yourshop.be"),
  file("https://ads.example/a.js", 400_000, "Script", "Ads <img src=x onerror=alert(1)>"),
  file("https://tags.example/t.js", 200_000, "Script", "Tags Ltd"),
]);

/** Opens the drawer. `scale` answers each weighing; everything outside the site is cut off. */
async function open({ scale = () => shop, viewport = { width: 1440, height: 900 }, touch = false, lose = "", motion = "reduce" } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion: motion });
  const page = await context.newPage();
  const asked = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => errors.push(`dialog: ${dialog.message()}`) && dialog.dismiss());
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("https://api.microlink.io/")) {
      asked.push(new URL(url).searchParams.get("url"));
      const { status, body, wait = 400 } = scale(asked.length);
      await new Promise((resolve) => setTimeout(resolve, wait));
      return route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    }
    if (!url.startsWith(origin) || (lose && url.includes(lose))) return route.abort();
    return route.continue();
  });
  // A thing can be taken once it has landed on the name.
  const landed = () => page.waitForFunction(() => document.querySelectorAll(".thing").length > 0 && !document.querySelector(".thing.waiting"));
  await page.goto(`${origin}/drawer/`);
  await landed();
  const read = () =>
    page.evaluate(() => ({
      figure: document.querySelector(".readout b").textContent,
      rest: document.querySelector(".readout span").textContent,
      name: [...document.querySelectorAll(".name span")].map((row) => row.textContent).join(" "),
      things: document.querySelectorAll(".thing:not(.off)").length,
      label: document.querySelector(".label").innerText.trim().replace(/\s+/g, " "),
      note: document.querySelector(".note").textContent,
      drawn: document.querySelectorAll(".thing").length,
      unit: getComputedStyle(document.querySelector(".unit")).visibility === "visible",
      live: document.querySelector(".live").textContent,
      scroll: Math.round(scrollY),
      focus: document.activeElement.tagName,
      locked: document.querySelector('.address button[type="submit"]').getAttribute("aria-disabled") === "true",
      after: !document.querySelector(".after").hidden,
      again: !document.querySelector(".again").hidden,
    }));
  const weigh = async (address) => {
    await page.fill("#address", address);
    await page.press("#address", "Enter");
  };
  const settled = async () => {
    await page.waitForFunction(() => !document.querySelector('.address button[type="submit"]').hasAttribute("aria-disabled"));
    await page.waitForFunction(() => !document.querySelector(".thing.waiting"));
  };
  return { page, context, asked, errors, read, weigh, settled, landed };
}

test("the drawer in a browser", async (t) => {
  await t.test("on load: the news site, its 77 seconds and the 1 instruction", async () => {
    const { context, read, errors } = await open();
    const seen = await read();
    assert.equal(seen.figure, "77 seconds");
    assert.equal(seen.name, "A BIG NEWS SITE");
    assert.equal(seen.things, 10);
    assert.equal(seen.label, "Pick a thing to read its label. Then drag it off the name.");
    assert.deepEqual(errors, []);
    await context.close();
  });

  await t.test("an example button changes the site, and Enter takes a thing off", async () => {
    const { page, context, read, landed } = await open();
    await page.click('[data-site="shop"]');
    await landed();
    let seen = await read();
    assert.equal(seen.figure, "15 seconds");
    assert.equal(seen.name, "A BIG ELECTRONICS SHOP");
    await page.focus(".thing");
    assert.match((await read()).label, /^(This is|These are) not .+\. .+ \d+ seconds?\. .+ in \d+ files?\./);
    await page.keyboard.press("Enter");
    seen = await read();
    assert.equal(seen.things, 12);
    assert.equal(seen.figure, "12 seconds");
    assert.match(await page.textContent(".live"), /removed\. 12 seconds left\./);
    await context.close();
  });

  await t.test("typing changes nothing, and 1 weighing is asked however often it is pressed", async () => {
    const { page, context, asked, errors, read, settled } = await open();
    await page.fill("#address", "https://www.YourShop.be/cart?token=1#pay");
    let seen = await read();
    assert.deepEqual([seen.name, seen.figure], ["A BIG NEWS SITE", "77 seconds"]);
    // The page says so: nothing is sent until the press.
    assert.deepEqual(asked, []);
    for (let press = 0; press < 4; press++) await page.press("#address", "Enter");
    await page.click('.address button[type="submit"]', { force: true });
    // While the scale works: the name alone, and the seconds going by.
    seen = await read();
    assert.deepEqual([seen.name, seen.drawn, seen.locked], ["YOURSHOP .BE", 0, true]);
    // The counter is the wait, not a download: the line about download seconds steps aside.
    assert.equal(seen.unit, false);
    assert.match(`${seen.figure} ${seen.rest}`, /^\d+ seconds? so far\. A test phone is opening yourshop\.be/);
    await settled();
    seen = await read();
    assert.deepEqual(asked, ["https://www.yourshop.be/"]);
    assert.deepEqual([seen.name, seen.figure, seen.things], ["YOURSHOP .BE", "4 seconds", 2]);
    assert.equal(seen.rest, "before a phone has all of yourshop.be. 800 kB.");
    assert.equal(seen.unit, true);
    // A company name from the report is never written into the page as markup.
    assert.equal(await page.locator(".drawer img[src='x']").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  });

  await t.test("while a site is weighed, nothing of another site shows with its name", async () => {
    const { page, context, asked, read, settled } = await open({ scale: (nth) => ({ ...shop, wait: nth === 1 ? 4000 : 600 }), motion: "no-preference" });
    // A label of the news site is on screen when the visitor presses.
    await page.focus(".thing");
    assert.match((await read()).label, /^Th(is is|ese are) not /);
    const others = /77|15\.4 MB|news site|\bnot\b|Take it off/i;
    const stageText = () => {
      const section = document.querySelector(".drawer");
      const text = (selector) => section.querySelector(selector).innerText.trim().replace(/\s+/g, " ");
      return {
        name: text(".name"),
        words: [".readout", ".label", ".note"].map(text).join(" | "),
        drawn: section.querySelectorAll(".thing").length,
        after: !section.querySelector(".after").hidden,
        squash: getComputedStyle(section.querySelector(".name")).transform,
      };
    };
    // Read in the same task as the press: no frame can show the old pile under the new name.
    const press = (address) =>
      page.evaluate(
        ([read, address]) => {
          document.querySelector("#address").value = address;
          document.querySelector(".address").requestSubmit();
          return new Function(`return (${read})()`)();
        },
        [stageText.toString(), address],
      );
    const pressed = await press("yourshop.be");
    for (const seen of [pressed, await page.evaluate(stageText), await page.waitForTimeout(700).then(() => page.evaluate(stageText))]) {
      assert.equal(seen.name, "YOURSHOP .BE");
      assert.deepEqual([seen.drawn, seen.after], [0, false]);
      assert.match(seen.words, /^\d+ seconds? so far\. A test phone is opening yourshop\.be and we count every file\. A visitor would be waiting too\. \|  \| $/);
      assert.doesNotMatch(seen.words, others);
    }
    // Once the name has sprung back from under the pile, it breathes.
    await page.waitForTimeout(500);
    const breaths = [];
    for (let sample = 0; sample < 4; sample++) {
      // The fourth number of the matrix is how tall the name stands.
      breaths.push(Number((await page.evaluate(stageText)).squash.split(",")[3]));
      await page.waitForTimeout(300);
    }
    assert.ok(Math.max(...breaths) - Math.min(...breaths) > 0.02, `the name does not breathe: ${breaths}`);
    assert.ok(breaths.every((tall) => tall > 0.8 && tall < 1), `the name leaves its breath: ${breaths}`);
    // An example cannot put its pile under the name being weighed.
    assert.equal(await page.getAttribute('[data-site="shop"]', "aria-disabled"), "true");
    await page.click('[data-site="shop"]', { force: true });
    const during = await page.evaluate(stageText);
    assert.deepEqual([during.name, during.drawn], ["YOURSHOP .BE", 0]);
    await settled();
    const seen = await read();
    assert.deepEqual(asked, ["https://yourshop.be/"]);
    assert.deepEqual([seen.name, seen.figure, seen.things], ["YOURSHOP .BE", "4 seconds", 2]);
    // A verdict is on screen when the next address is sent: it leaves with its site too.
    for (let left = 2; left > 0; left--) {
      // A thing can be taken once it has landed.
      await page.waitForFunction((left) => {
        const things = document.querySelectorAll(".thing:not(.off)");
        if (things.length < left) return true;
        things[0].click();
        return false;
      }, left, { polling: 100 });
    }
    assert.equal((await read()).after, true);
    const next = await press("othershop.be");
    assert.deepEqual([next.name, next.drawn, next.after], ["OTHERSHOP .BE", 0, false]);
    assert.doesNotMatch(next.words, /yourshop|800 kB|400 kB|instead|4 seconds/i);
    await settled();
    await context.close();
  });

  await t.test("a weighing that fails shows No weight, its reason and no figure", async () => {
    const { page, context, read, settled } = await open({
      scale: () => ({ status: 408, body: { status: "fail", code: "EBRWSRTIMEOUT" } }),
    });
    // Pressed with the keyboard, the button locks and keeps the focus.
    const focused = () => page.evaluate(() => document.activeElement.textContent.trim());
    await page.fill("#address", "yourshop.be");
    await page.focus('.address button[type="submit"]');
    await page.keyboard.press("Space");
    assert.deepEqual([(await read()).locked, await focused()], [true, "Weigh it"]);
    await settled();
    const seen = await read();
    assert.deepEqual([seen.locked, await focused()], [false, "Weigh it"]);
    assert.equal(seen.figure, "No weight");
    assert.equal(seen.rest, "for yourshop.be, and we will not invent one.");
    assert.match(seen.note, /^The scale gave up on yourshop\.be after \d+ seconds?\./);
    assert.deepEqual([seen.name, seen.drawn, seen.after, seen.again], ["YOURSHOP .BE", 0, true, false]);
    // The 3 sites we weighed stay within reach.
    assert.equal(await page.getAttribute('[data-site="shop"]', "aria-disabled"), null);
    await page.click('[data-site="shop"]');
    await page.waitForFunction(() => document.querySelector(".readout b").textContent === "15 seconds");
    assert.equal((await read()).note, "");
    await context.close();
  });

  await t.test("the page never hangs: lost code and answers that are no report end in a reason", async () => {
    const cases = [
      [{ lose: "/_astro/measure" }, /^The scale did not answer\./],
      [{ scale: () => ({ status: 200, body: null }) }, /^The scale did not answer\./],
      [{ scale: () => answer([null]) }, /did not open for the test phone/],
      [{ scale: () => answer({}) }, /did not open for the test phone/],
      [{ scale: () => ({ status: 429, body: { status: "fail", code: "ECONCURRENCY" } }) }, /^The scale is busy/],
    ];
    for (const [options, reason] of cases) {
      const { page, context, read, weigh, settled } = await open(options);
      await weigh("yourshop.be");
      await settled();
      const seen = await read();
      assert.equal(seen.figure, "No weight");
      assert.match(seen.note, reason);
      // The examples still answer afterwards.
      await page.click('[data-site="holiday"]');
      assert.equal((await read()).figure, "28 seconds");
      await context.close();
    }
  });

  await t.test("a light site gains no second, and the verdict says so", async () => {
    const light = answer([
      file("https://yourshop.be/", 20_000, "Document", "yourshop.be"),
      file("https://tags.example/t.js", 30_000, "Script", "Tags Ltd"),
    ]);
    const { page, context, read, weigh, settled } = await open({ scale: () => light });
    await weigh("yourshop.be");
    await settled();
    await page.focus(".thing");
    await page.keyboard.press("Enter");
    let seen = await read();
    assert.equal(seen.figure, "under 1 second");
    assert.equal(seen.rest, "either way. Yourshop.be, minus the brol: 20 kB instead of 50 kB.");
    // A bare name has nothing to pick. The instruction comes back with the pile.
    assert.equal(seen.label, "");
    await page.click(".again");
    // The thing falls back past the pointer, and Firefox counts that as pointing at it.
    await page.mouse.move(2, 2);
    await page.waitForFunction(() => !document.querySelector(".label .take"));
    seen = await read();
    assert.deepEqual([seen.things, seen.label], [1, "Pick a thing to read its label. Then drag it off the name."]);
    await context.close();
  });

  await t.test("an address the scale must not get is refused in the page", async () => {
    const { page, context, asked, read, weigh } = await open();
    await weigh("router.home.arpa");
    assert.match((await read()).note, /^That is not an address customers can open\./);
    assert.equal(await page.getAttribute("#address", "aria-invalid"), "true");
    assert.deepEqual(asked, []);
    await page.fill("#address", "r");
    assert.equal(await page.getAttribute("#address", "aria-invalid"), null);
    await context.close();
  });

  await t.test("at 200% zoom the label stays in view with the thing it describes", async () => {
    const { page, context, read } = await open({ viewport: { width: 720, height: 450 } });
    await page.focus(".thing");
    const box = await page.evaluate(() => {
      const label = document.querySelector(".label").getBoundingClientRect();
      const thing = document.activeElement.getBoundingClientRect();
      const stage = document.querySelector(".stage").getBoundingClientRect();
      return { top: label.top, bottom: label.bottom, thingTop: thing.top, thingBottom: thing.bottom, thingHeight: thing.height, height: innerHeight, stage: [stage.width, stage.height], width: innerWidth };
    });
    assert.ok(box.stage[0] >= box.width - 1 && box.stage[1] >= 300, `stage of ${box.stage}`);
    assert.ok(box.thingHeight >= 44, `a thing ${box.thingHeight} px high`);
    assert.match((await read()).label, /^(This is|These are) not /);
    assert.ok(box.top >= 0 && box.bottom <= box.height, `label at ${box.top}–${box.bottom} of ${box.height}`);
    assert.ok(box.thingBottom > box.bottom && box.thingTop < box.height, "the focused thing is on screen under the label");
    await context.close();
  });

  await t.test("under 1,024 px the label never covers the thing that has the keyboard", async () => {
    const tab = engine === "webkit" ? "Alt+Tab" : "Tab";
    // How many pixels of the focused thing are behind the label or outside the window.
    const hidden = () => {
      const thing = document.activeElement;
      if (!thing.classList.contains("thing")) return null;
      const rect = thing.getBoundingClientRect();
      const label = document.querySelector(".label").getBoundingClientRect();
      const behind = Math.max(0, Math.min(label.bottom, rect.bottom) - Math.max(label.top, rect.top));
      const outside = rect.height - Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
      return Math.round(Math.max(behind, outside));
    };
    const windows = [
      [720, 450, "reduce"],
      [844, 390, "reduce"],
      [390, 844, "reduce"],
      [390, 844, "no-preference"],
    ];
    for (const [width, height, motion] of windows) {
      const { page, context } = await open({ viewport: { width, height }, motion });
      await page.waitForTimeout(motion === "reduce" ? 0 : 2200);
      await page.focus('.address button[data-site="holiday"]');
      const seen = [];
      for (const key of [...Array(10).fill(tab), ...Array(9).fill(`Shift+${tab}`)]) {
        await page.keyboard.press(key);
        await page.waitForFunction((read) => new Function(`return (${read})()`)() === 0, hidden.toString(), { timeout: 2500 }).catch(() => {});
        seen.push(await page.evaluate(hidden));
      }
      assert.deepEqual(seen, Array(19).fill(0), `${width} × ${height}, ${motion}: pixels hidden of each focused thing`);
      await context.close();
    }
  });

  await t.test("the answer never moves the page, and says the result instead", async () => {
    const phone = { width: 390, height: 844 };
    // Where the field the visitor writes in sits in the window. The note that arrives above it may
    // take 2 lines where the browser does not hold the reading position: 40 px, never a jump.
    const field = (page) =>
      page.evaluate(() => {
        const rect = document.activeElement.getBoundingClientRect();
        return { top: Math.round(rect.top), seen: rect.top >= 0 && rect.bottom <= innerHeight };
      });
    const same = (before, after) => assert.ok(after.seen && Math.abs(after.top - before.top) <= 40, `the field went from ${before.top} to ${after.top}`);
    // The visitor scrolls down to the contact form and puts the cursor in the message field.
    const leave = async (page) => {
      await page.evaluate(() => {
        const message = document.querySelector("#contact textarea");
        message.scrollIntoView({ block: "center", behavior: "instant" });
        message.focus({ preventScroll: true });
      });
      await page.waitForFunction(() => scrollY > 800);
    };
    // Off screen the pile waits to fall, so only the unlocked button says the answer is in.
    const answered = (page) =>
      page.waitForFunction(() => !document.querySelector('.address button[type="submit"]').hasAttribute("aria-disabled"));
    // The visitor has gone to write in the contact form while the scale works.
    let { page, context, read, weigh } = await open({ viewport: phone, scale: () => ({ ...shop, wait: 1500 }) });
    await weigh("yourshop.be");
    // The press itself brings the name into view: on a phone the field sits under the stage.
    const stageTop = await page.evaluate(() => Math.round(document.querySelector(".stage").getBoundingClientRect().top));
    assert.ok(stageTop >= 0, `the stage starts at ${stageTop}`);
    await leave(page);
    assert.ok((await read()).scroll > 800, "the contact form is far below the stage");
    const away = await field(page);
    await answered(page);
    await page.waitForTimeout(300);
    let seen = await read();
    assert.equal(seen.focus, "TEXTAREA");
    same(away, await field(page));
    assert.equal(seen.live, "yourshop.be: 4 seconds before a phone has all of yourshop.be. 800 kB.");
    await context.close();
    // The visitor has stayed: nothing moves either.
    ({ page, context, read, weigh } = await open({ viewport: phone, scale: () => ({ ...shop, wait: 1500 }) }));
    await weigh("yourshop.be");
    await page.waitForTimeout(300);
    const stayed = (await read()).scroll;
    await answered(page);
    await page.waitForTimeout(300);
    assert.equal((await read()).scroll, stayed);
    await context.close();
    // A failure is said too, and leaves the page where it is.
    ({ page, context, read, weigh } = await open({
      viewport: phone,
      scale: () => ({ status: 408, body: { status: "fail", code: "EBRWSRTIMEOUT" }, wait: 1500 }),
    }));
    await weigh("yourshop.be");
    await leave(page);
    const far = await field(page);
    await answered(page);
    await page.waitForTimeout(300);
    seen = await read();
    assert.deepEqual([seen.focus, seen.live, seen.unit], ["TEXTAREA", "No weight for yourshop.be.", false]);
    same(far, await field(page));
    await context.close();
  });

  await t.test("a finger that starts on a thing can still scroll the page", async (t) => {
    const { page, context } = await open({ viewport: { width: 390, height: 844 }, touch: true });
    // On a phone the lightest thing is still 24 px on its short side.
    const smallest = await page.evaluate(() =>
      Math.min(...[...document.querySelectorAll(".thing")].map((thing) => Math.min(thing.offsetWidth, thing.offsetHeight))),
    );
    assert.ok(smallest >= 24, `a thing is ${smallest} px on its short side`);
    // The swipe must start on a thing, so wait until the pile has stopped moving.
    const still = await page.waitForFunction(() => {
      const rect = document.querySelector(".thing:not(.off)").getBoundingClientRect();
      const now = { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
      const same = window.__last && window.__last.x === now.x && window.__last.y === now.y;
      window.__last = now;
      return same && document.elementFromPoint(now.x, now.y)?.closest(".thing") ? now : false;
    }, null, { polling: 150 });
    const point = await still.jsonValue();
    if (engine !== "chromium") {
      // Only Chromium can be sent a real swipe. Elsewhere the rule that allows it is read.
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".thing")).touchAction), "pan-y");
      await context.close();
      return t.diagnostic("swipe not sent in this engine");
    }
    const session = await context.newCDPSession(page);
    await session.send("Input.synthesizeScrollGesture", { ...point, yDistance: -300, gestureSourceType: "touch", speed: 1200 });
    assert.ok((await page.evaluate(() => scrollY)) > 100, "the page did not scroll");
    assert.equal(await page.evaluate(() => document.querySelectorAll(".thing:not(.off)").length), 10);
    await context.close();
  });
});
