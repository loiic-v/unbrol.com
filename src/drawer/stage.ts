// The stage of /drawer/: the site's name in the wordmark's type, pressed flat by a pile of
// things. Each thing is a real button that this file moves every frame, so the pointer,
// the keyboard and a screen reader all act on the same element.
import sites from "./sites.json";
import sprites from "./sprites.json";
import { carried, kinds, pieces, pile, readAddress, rows, scale, seconds, wait, weight, type Site } from "./sums";
import type { Failure, measure } from "./measure";
import type { Kind, Thing } from "./weigh";

type Mode = "wait" | "drop" | "rest" | "held" | "fall" | "gone";
interface Body {
  i: number;
  thing: Thing;
  button: HTMLButtonElement;
  mode: Mode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  size: number;
  w0: number;
  h0: number;
  w: number;
  h: number;
  column: number;
  rank: number;
  floor: number;
  homeX: number;
  due: number;
  dx: number;
  dy: number;
}

const examples = sites as Site[];
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const cap = 0.7; // height of Archivo Black capitals, in em
const flat = 0.3; // how far the pile can press the name down

// What the page says when the scale brings nothing back. No figure is ever made up.
const excuses: Record<Failure, (host: string, waited: number) => string> = {
  slow: (host, waited) =>
    `The scale gave up on ${host} after ${waited} seconds. That is a result too. Send us the address and we will weigh it by hand.`,
  closed: () => "The scale is closed for today: 5 weighings a day per connection. The 3 we weighed ourselves are still open.",
  busy: () => "The scale is busy: too many weighings at once from this connection. Try again in a minute.",
  refused: (host) => `${host} did not open for the test phone. Some sites turn robots away. Send us the address instead.`,
  silent: () => "The scale did not answer. If a blocker stopped the request, it did its job.",
};

export function mountDrawer(section: HTMLElement) {
  const $ = <T extends HTMLElement>(selector: string) => section.querySelector<T>(selector)!;
  const stage = $(".stage");
  const name = $(".name");
  const box = $(".things");
  const label = $(".label");
  const figure = $(".readout b");
  const rest = $(".readout span");
  const unit = $(".unit");
  const after = $(".after");
  const send = $<HTMLAnchorElement>(".ask");
  const again = $<HTMLButtonElement>(".again");
  const form = $<HTMLFormElement>("form");
  const input = $<HTMLInputElement>("input");
  const submit = $<HTMLButtonElement>('button[type="submit"]');
  const note = $(".note");
  const picks = section.querySelectorAll<HTMLElement>("[data-site]");
  const live = $(".live");
  const hint = label.innerHTML;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const pen = document.createElement("canvas").getContext("2d")!;

  let site = examples[0];
  let host = "";
  let gone = new Set<Kind>();
  let bodies: Body[] = [];
  let width = 0;
  let height = 0;
  let pad = 0;
  let base = 0;
  let word = { text: "", height: 0, squash: 1, v: 0 };
  let time = 0;
  let shown = -1;
  let orphan = false;
  let weighing = 0;
  let held: {
    i: number;
    id: number;
    x: number;
    y: number;
    fromX: number;
    fromY: number;
    vx: number;
    vy: number;
    at: number;
    moved: boolean;
    mouse: boolean;
  } | null = null;

  // --- The name -----------------------------------------------------------------------------

  /** Sets the name on the rows that fill the stage best. Each row spans the width; no word is cut. */
  function setName(text: string) {
    word.text = text;
    const room = width - pad * 2;
    pen.font = '100px "Archivo Black", Arial, sans-serif';
    let best: { rows: { text: string; size: number }[]; height: number; miss: number } | null = null;
    // A name in many pieces has too many ways to be split in 3 or 4 rows to try them all.
    const most = pieces(text).parts.length > 20 ? 2 : 4;
    for (let count = 1; count <= most; count++) {
      const split = rows(text, count)[0];
      if (!split) break;
      const fit = split.map((row) => (room / pen.measureText(row).width) * 100);
      // A short row, such as ".be", is not blown up to the full width.
      const limit = Math.min(...fit) * 2.1;
      const sized = split.map((row, i) => ({ text: row, size: Math.min(fit[i], limit) }));
      const tall = sized.reduce((sum, row) => sum + row.size * cap * 1.1, 0);
      // Standing, the name should nearly fill the stage. Rows that must shrink to fit lose a little.
      const shrink = Math.min(1, (height * 0.92) / tall);
      const miss = Math.abs(tall * shrink - height * 0.78) + (1 - shrink) * height * 0.5;
      if (!best || miss < best.miss) best = { rows: sized, height: tall, miss };
    }
    if (!best) return;
    const shrink = Math.min(1, (height * 0.92) / best.height);
    word.height = best.height * shrink;
    name.replaceChildren(
      ...best.rows.map((row) => {
        const span = document.createElement("span");
        span.textContent = row.text;
        span.style.fontSize = `${row.size * shrink}px`;
        return span;
      }),
    );
  }

  const title = () => (host || site.owner).toUpperCase();

  /** The name is pressed down by what is piled on it, and never rises through the pile. */
  function goal() {
    // Waiting for the scale, the bare name breathes.
    if (weighing) return still.matches ? 1 : 0.9 + 0.07 * Math.sin(time * 2.6);
    let all = 0;
    let on = 0;
    let top = 0;
    for (const body of bodies) {
      all += body.size;
      if (body.mode !== "rest") continue;
      on += body.size;
      top = Math.max(top, body.floor + body.h);
    }
    if (!all) return 1;
    return Math.min(1 - (1 - flat) * (on / all), Math.max(flat, (height - base - top - 6) / word.height));
  }

  // --- The pile -----------------------------------------------------------------------------

  function layout() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    pad = parseFloat(getComputedStyle(section).columnGap) || 17;
    base = pad * 0.7;
    name.style.left = `${pad}px`;
    name.style.bottom = `${base}px`;
    setName(word.text || title());
    const room = width - pad * 2;
    const columns = clamp(Math.round(room / 330), 3, 4);
    const heaviest = Math.max(1, ...bodies.map((body) => body.thing.bytes));
    const live = bodies.filter((body) => body.mode !== "gone" && body.mode !== "fall");
    for (const body of bodies) body.size = scale(body.thing.bytes, heaviest, 0.36);
    for (const body of live) {
      const image = sprites[body.thing.kind];
      const fit = body.size / Math.max(image.w, image.h * 0.9);
      body.w0 = image.w * fit;
      body.h0 = image.h * fit;
    }
    const stacked = pile(
      live
        .filter((body) => body.mode !== "held")
        .sort((a, b) => b.thing.bytes - a.thing.bytes)
        .map((body) => ({ body, h: body.h0 * 0.94 })),
      columns,
    );
    const tallest = Math.max(
      0.01,
      ...Array.from({ length: columns }, (_, column) =>
        stacked.filter((s) => s.column === column).reduce((sum, s) => sum + s.h, 0),
      ),
    );
    // Everything is scaled to the room above the flattened name.
    const above = height - base - word.height * flat - 8;
    const unit = Math.min(((room / columns) * 1.08) / Math.max(0.01, ...live.map((body) => body.w0)), above / tallest);
    for (const body of live) {
      // The lightest thing still has to be picked with a finger: 24 px on its short side.
      const grow = Math.max(unit, 24 / Math.min(body.w0, body.h0));
      body.w = body.w0 * grow;
      body.h = body.h0 * grow;
      body.button.style.width = `${body.w}px`;
      body.button.style.height = `${body.h}px`;
    }
    stacked.forEach(({ body, column }, rank) => {
      body.column = column;
      body.rank = rank;
      const nudge = ((((body.i * 37) % 17) - 8) * 0.012 * room) / columns;
      body.homeX = clamp(pad + (room / columns) * (column + 0.5) + nudge, body.w / 2 + 6, width - body.w / 2 - 6);
    });
    settle();
  }

  /** What is left in a column sinks onto what is under it. */
  function settle() {
    const floors: Record<number, number> = {};
    const standing = bodies.filter((body) => body.mode === "wait" || body.mode === "drop" || body.mode === "rest");
    for (const body of standing.sort((a, b) => a.rank - b.rank)) {
      body.floor = floors[body.column] ?? 0;
      floors[body.column] = body.floor + body.h * 0.94;
    }
  }

  const place = (body: Body) => {
    body.button.style.transform = `translate(${body.x - body.w / 2}px,${body.y - body.h / 2}px) rotate(${body.turn}rad)`;
  };

  function off(body: Body, vx: number, vy: number) {
    if (body.mode === "fall" || body.mode === "gone") return;
    body.mode = still.matches ? "gone" : "fall";
    body.vx = vx;
    body.vy = vy;
    body.spin = clamp(vx / 160, -5, 5) || (body.i % 2 ? 2 : -2);
    body.button.classList.remove("held");
    if (still.matches) body.button.classList.add("gone");
    gone.add(body.thing.kind);
    retire(body);
    count();
    const done = gone.size === site.things.length;
    say(`${kinds[body.thing.kind].means} removed. ${done ? `${figure.textContent} ${rest.textContent}` : `${seconds(carried(site, gone))} left.`}`);
    settle();
    wake();
  }

  /** A thing that will not come back leaves the tab order, and keyboard focus moves to the next one. */
  function retire(body: Body) {
    if (body.button.matches(":focus-visible")) {
      const next = bodies.find((other) => other !== body && other.button.tabIndex === 0);
      if (next) next.button.focus();
      else orphan = true;
    }
    body.button.tabIndex = -1;
    body.button.classList.add("off");
    if (shown === body.i) show(-1);
  }

  // --- The words ----------------------------------------------------------------------------

  const say = (text: string) => {
    live.textContent = text;
  };

  function count() {
    const bytes = carried(site, gone);
    const who = host || site.owner;
    const done = site.things.length > 0 && gone.size === site.things.length;
    figure.textContent = seconds(bytes);
    if (done) {
      // Under 1 second with or without the pile: a light site gains megabytes, not seconds.
      const same = seconds(bytes) === seconds(site.total);
      rest.textContent = `${same ? "either way" : `instead of ${Math.round(wait(site.total))}`}. ${who[0].toUpperCase()}${who.slice(1)}, minus the brol: ${weight(site.left)} instead of ${weight(site.total)}.`;
    } else if (!site.things.length) {
      rest.textContent = `for all of ${who}, ${weight(bytes)}. Nothing in the drawer. We have nothing to sell you.`;
    } else if (gone.size) {
      rest.textContent = `still to download for ${who}. ${weight(bytes)} of ${weight(site.total)}.`;
    } else {
      rest.textContent = `before a phone has all of ${who}. ${weight(bytes)}.`;
    }
    after.hidden = !done;
    send.dataset.subject = host ? `What is sitting on ${host}?` : "What is sitting on our site?";
    if (done && orphan) {
      orphan = false;
      send.focus();
    }
  }

  function show(i: number) {
    if (shown === i && i >= 0) return;
    shown = i;
    if (i < 0) {
      // Once the name is bare there is nothing left to pick.
      label.innerHTML = bodies.some((body) => body.button.tabIndex === 0) ? hint : "";
      return;
    }
    const thing = site.things[i];
    const kind = kinds[thing.kind];
    const line = (className: string, text: string) => {
      const p = document.createElement("p");
      p.className = className;
      p.textContent = text;
      return p;
    };
    const take = document.createElement("button");
    take.type = "button";
    take.className = "take";
    take.tabIndex = -1;
    take.textContent = "Take it off";
    const foot = document.createElement("div");
    foot.className = "foot";
    foot.append(
      line("cost", `${seconds(thing.bytes)}. ${weight(thing.bytes)} in ${thing.files} ${thing.files === 1 ? "file" : "files"}.`),
      take,
    );
    label.replaceChildren(
      line("not", `${kind.plural ? "These are" : "This is"} not ${kind.thing}.`),
      line("means", kind.means),
      line("line", kind.line(thing)),
      foot,
    );
  }

  // --- A site arrives -----------------------------------------------------------------------

  function start(next: Site, as = "") {
    site = next;
    host = as;
    gone = new Set();
    orphan = false;
    held = null;
    const order = site.things.map((_, i) => i).sort((a, b) => site.things[b].bytes - site.things[a].bytes);
    box.replaceChildren();
    bodies = site.things.map((thing, i) => {
      const kind = kinds[thing.kind];
      const image = sprites[thing.kind];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "thing waiting";
      button.dataset.i = String(i);
      button.setAttribute(
        "aria-label",
        `${kind.means}: ${seconds(thing.bytes)}, ${weight(thing.bytes)}. ${kind.line(thing)} Press Enter to take it off.`,
      );
      button.innerHTML = `<picture><source srcset="/images/drawer/${thing.kind}.avif" type="image/avif"><img src="/images/drawer/${thing.kind}.webp" alt="" width="${image.w}" height="${image.h}" draggable="false" decoding="async"></picture>`;
      box.append(button);
      return {
        i, thing, button, mode: "wait", x: 0, y: -400, vx: 0, vy: 0, turn: 0, spin: 0, size: 0, w0: 0, h0: 0, w: 0,
        h: 0, column: 0, rank: 0, floor: 0, homeX: 0, due: 0.25 + order.indexOf(i) * 0.13, dx: 0, dy: 0,
      } satisfies Body;
    });
    unit.style.visibility = "";
    word = { text: "", height: 0, squash: still.matches ? flat : 1, v: 0 };
    time = 0;
    // The hint needs the things to exist: with nothing to pick it stays empty.
    show(-1);
    layout();
    count();
    wake();
  }

  /**
   * While the scale works: the visitor's name alone, breathing, and the seconds going by.
   * The pile and the figures of the site shown before leave at once, so that a name never
   * stands with another site's weight, things or labels.
   */
  function weighNow(target: { host: string; url: string }) {
    const began = performance.now();
    const elapsed = () => Math.max(1, Math.round((performance.now() - began) / 1000));
    host = target.host;
    site = { id: "yours", owner: target.host, total: 0, left: 0, requests: 0, things: [] };
    gone = new Set();
    orphan = false;
    held = null;
    box.replaceChildren();
    bodies = [];
    show(-1);
    after.hidden = true;
    // The line about download seconds would be false under a counter of the wait.
    unit.style.visibility = "hidden";
    note.textContent = "";
    send.dataset.subject = `What is sitting on ${target.host}?`;
    // 1 weighing at a time. The button and the examples say they are off and keep the focus:
    // a disabled button would drop a keyboard user back to the top of the page.
    submit.setAttribute("aria-disabled", "true");
    input.readOnly = true;
    picks.forEach((pick) => pick.setAttribute("aria-disabled", "true"));
    stage.classList.add("weighing");
    word.text = "";
    layout();
    const tick = () => {
      const s = elapsed();
      figure.textContent = `${s} ${s === 1 ? "second" : "seconds"}`;
      rest.textContent = `so far. A test phone is opening ${target.host} and we count every file. A visitor would be waiting too.`;
    };
    tick();
    weighing = window.setInterval(tick, 1000);
    say(`Weighing ${target.host}. This takes up to a minute.`);
    wake();
    // On a phone the address field sits under the stage: the press brings the name back into
    // view. The answer never moves the page: by then the visitor may be reading or writing
    // elsewhere, and the result is announced instead.
    if (stage.getBoundingClientRect().top < 0) {
      section.scrollIntoView({ block: "start", behavior: still.matches ? "auto" : "smooth" });
    }
    const answer = (result: Awaited<ReturnType<typeof measure>>) => {
      clearInterval(weighing);
      weighing = 0;
      stage.classList.remove("weighing");
      submit.removeAttribute("aria-disabled");
      input.readOnly = false;
      picks.forEach((pick) => pick.removeAttribute("aria-disabled"));
      if (result.ok) {
        again.hidden = false;
        start({ ...result.weighed, id: "yours", owner: target.host }, target.host);
        note.textContent = `Weighed just now: ${target.host} as a phone gets it on a first visit, with nothing clicked.`;
        say(`${target.host}: ${figure.textContent} ${rest.textContent}`);
      } else {
        say(`No weight for ${target.host}.`);
        // The name stays with what we know of it: no weight.
        figure.textContent = "No weight";
        rest.textContent = `for ${target.host}, and we will not invent one.`;
        note.textContent = excuses[result.failure](target.host, elapsed());
        after.hidden = false;
        again.hidden = true;
        wake();
      }
    };
    // The weighing code is fetched on demand. If it cannot be, that is a scale that did not answer.
    import("./measure")
      .then(({ measure }) => measure(target.url))
      .catch(() => ({ ok: false, failure: "silent" }) as const)
      .then(answer);
  }
  // --- Frames -------------------------------------------------------------------------------

  let frame = 0;
  let moved = false;
  let last = 0;
  let visible = true;

  function step(now: number) {
    frame = 0;
    const dt = clamp((now - last) / 1000, 0.001, 0.034);
    last = now;
    time += dt;
    const target = goal();
    let busy = weighing > 0 && !still.matches;
    if (still.matches) word.squash = target;
    else {
      word.v += (170 * (target - word.squash) - 13 * word.v) * dt;
      word.squash = clamp(word.squash + word.v * dt, 0.12, 1.08);
      if (Math.abs(target - word.squash) > 0.001 || Math.abs(word.v) > 0.01) busy = true;
    }
    name.style.transform = `scaleY(${word.squash})`;
    const shelf = height - base - word.height * word.squash;
    for (const body of bodies) {
      const home = shelf - body.floor - body.h / 2;
      if (body.mode === "wait") {
        busy = true;
        if (still.matches) {
          body.mode = "rest";
          body.x = body.homeX;
          body.y = home;
          body.button.classList.remove("waiting");
        } else if (time >= body.due) {
          body.mode = "drop";
          body.x = body.homeX;
          body.y = -body.h;
          body.vy = 600;
          body.button.classList.remove("waiting");
        }
      }
      if (body.mode === "drop") {
        busy = true;
        body.vy += 4200 * dt;
        body.y += body.vy * dt;
        if (body.y >= home) {
          body.mode = "rest";
          body.y = home;
          body.vy = 0;
          word.v -= 1.1 * (body.thing.bytes / site.total) + 0.25;
        }
      } else if (body.mode === "rest") {
        // A thing follows the name up, and drops when what was under it has gone.
        if (still.matches) body.y = home;
        else if (body.y < home - 1) {
          busy = true;
          body.vy += 4200 * dt;
          body.y = Math.min(home, body.y + body.vy * dt);
          if (body.y === home) body.vy = 0;
        } else body.y = home;
        if (Math.abs(body.homeX - body.x) > 0.5 || Math.abs(body.turn) > 0.004) busy = true;
        body.x += (body.homeX - body.x) * Math.min(1, dt * 12);
        body.turn *= 0.8;
      } else if (body.mode === "fall") {
        busy = true;
        body.vy += 3600 * dt;
        body.x += body.vx * dt;
        body.y += body.vy * dt;
        body.turn += body.spin * dt;
        if (body.y - body.h > height + 40) {
          body.mode = "gone";
          body.button.classList.add("gone");
        }
      } else if (body.mode === "held") busy = true;
      if (body.mode !== "gone" && body.mode !== "wait") place(body);
    }
    // Nothing moves: the loop sleeps until the visitor does something.
    if (busy && visible) frame = requestAnimationFrame(step);
    // The pile has settled: the thing that has the keyboard may have risen under the label.
    else if (moved) uncover();
    moved = busy;
  }
  function wake() {
    if (frame || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  }

  // --- Pointer, keyboard --------------------------------------------------------------------

  let checking = 0;
  let focused = -1e6;
  /**
   * Under 1,024 px the label sticks to the top of the window, and a browser that scrolls to a
   * focused thing does not know it is there. A thing reached with the keyboard is moved clear of it.
   */
  function uncover() {
    const thing = document.activeElement;
    if (!(thing instanceof HTMLElement) || !box.contains(thing) || !thing.matches(":focus-visible")) return;
    if (held || getComputedStyle(label).position !== "sticky") return;
    const rect = thing.getBoundingClientRect();
    const roof = label.getBoundingClientRect().bottom + 6;
    const floor = innerHeight - 6;
    let by = 0;
    if (rect.top < roof) by = rect.top - roof;
    else if (rect.bottom > floor) by = Math.min(rect.bottom - floor, rect.top - roof);
    if (Math.abs(by) >= 1) scrollBy({ top: by, behavior: "instant" });
  }

  const point = (event: PointerEvent) => {
    const rect = stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const index = (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>(".thing");
    return button ? Number(button.dataset.i) : -1;
  };
  const take = (i: number) => {
    const body = bodies[i];
    if (body?.mode === "rest") off(body, body.i % 2 ? 260 : -260, -900);
  };

  box.addEventListener("pointerdown", (event) => {
    const i = index(event);
    const body = bodies[i];
    if (!body || event.button || body.mode !== "rest") return;
    const p = point(event);
    body.button.setPointerCapture(event.pointerId);
    held = { i, id: event.pointerId, ...p, fromX: p.x, fromY: p.y, vx: 0, vy: 0, at: event.timeStamp, moved: false, mouse: event.pointerType === "mouse" };
    body.mode = "held";
    body.dx = body.x - p.x;
    body.dy = body.y - p.y;
    body.button.classList.add("held");
    settle();
    show(i);
    wake();
  });
  box.addEventListener("pointermove", (event) => {
    if (!held || event.pointerId !== held.id) return;
    const body = bodies[held.i];
    const p = point(event);
    const dt = Math.max(1, event.timeStamp - held.at) / 1000;
    held.vx = 0.6 * held.vx + (0.4 * (p.x - held.x)) / dt;
    held.vy = 0.6 * held.vy + (0.4 * (p.y - held.y)) / dt;
    Object.assign(held, p, { at: event.timeStamp });
    if (Math.hypot(p.x - held.fromX, p.y - held.fromY) > 8) held.moved = true;
    body.turn = clamp((p.x + body.dx - body.x) * 0.02, -0.3, 0.3);
    body.x = p.x + body.dx;
    body.y = p.y + body.dy;
    wake();
  });
  const release = (event: PointerEvent) => {
    if (!held || event.pointerId !== held.id) return;
    const was = held;
    const body = bodies[was.i];
    held = null;
    body.button.classList.remove("held");
    if (event.timeStamp - was.at > 90) was.vx = was.vy = 0;
    if (body.mode === "held") {
      // A finger that scrolls the page cancels the hold: the thing goes back to its place.
      if (was.moved && event.type === "pointerup") off(body, was.vx * 0.5, was.vy * 0.5);
      else {
        body.mode = "rest";
        settle();
        // A mouse click takes the thing at once. A finger first reads the label, which holds the button.
        if (was.mouse && event.type === "pointerup") take(was.i);
      }
    }
    wake();
  };
  box.addEventListener("pointerup", release);
  box.addEventListener("pointercancel", release);
  box.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse" && !held) show(index(event));
  });
  box.addEventListener("pointerout", (event) => {
    if (event.pointerType === "mouse" && !held) show(-1);
  });
  box.addEventListener("focusin", (event) => {
    show(index(event));
    // The label has just changed height, and the browser may still be scrolling to the thing.
    focused = performance.now();
    requestAnimationFrame(uncover);
    clearTimeout(checking);
    checking = window.setTimeout(uncover, 450);
  });
  // Only the scroll the browser makes to reach the thing: later, the visitor scrolls where they like.
  addEventListener("scrollend", () => {
    if (performance.now() - focused < 700) uncover();
  });
  box.addEventListener("focusout", () => {
    if (!held && !matchMedia("(hover: none)").matches) show(-1);
  });
  // A click with no pointer behind it comes from the keyboard or from assistive technology.
  box.addEventListener("click", (event) => {
    if (event.detail === 0) take(index(event));
  });
  label.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest(".take")) take(shown);
  });
  again.addEventListener("click", (event) => {
    // The button disappears with the verdict. A keyboard user goes back to the first thing.
    const keyboard = event.detail === 0;
    start(site, host);
    if (keyboard) bodies[0]?.button.focus();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (weighing) return;
    const target = readAddress(input.value);
    if (!target) {
      note.textContent = "That is not an address customers can open. Try yourshop.be.";
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    weighNow(target);
  });
  form.addEventListener("click", (event) => {
    const pick = (event.target as HTMLElement).closest<HTMLElement>("[data-site]");
    // While the scale works the stage belongs to the name being weighed.
    if (!pick || weighing) return;
    note.textContent = "";
    input.value = "";
    input.removeAttribute("aria-invalid");
    again.hidden = false;
    start(examples.find((example) => example.id === pick.dataset.site)!);
  });
  // Typing changes nothing on the stage: the name there belongs to the figures beside it.
  input.addEventListener("input", () => input.removeAttribute("aria-invalid"));

  new ResizeObserver(() => {
    if (stage.clientWidth === width && stage.clientHeight === height) return;
    layout();
    wake();
  }).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && !document.hidden;
    if (visible) wake();
  }).observe(stage);
  document.addEventListener("visibilitychange", () => {
    visible = !document.hidden;
    if (visible) wake();
  });

  start(examples.find((example) => example.id === "news") ?? examples[0]);
  // The name is measured again once its typeface has arrived.
  document.fonts.load('100px "Archivo Black"').then(() => {
    layout();
    wake();
  });
}
