const { sin, cos, round } = Math;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

// Coordinates match the 2172 × 724 photograph. Each strand passes through
// the opening with a continuous tangent. As energy falls, all control points
// move onto the same diagonal, including those outside the crop.
function ribbon(time: number, energy: number, x: number, y: number) {
  const centreX = 1086 + x;
  const centreY = 360 + y;
  const lift = sin(time * 1.13) * 75;
  const sway = cos(time * 0.82) * 126;
  let d = "";
  for (let i = 0; i < 38; i++) {
    const u = i / 37 - 0.5;
    const phase = time * 1.38 + u * 2.8;
    const twist = sin(phase);
    const depth = cos(phase);
    const start = 80 + 238 * sin(phase + 2.7);
    const end = 50 + 256 * cos(phase - 1.3);
    const tangent = 185 + 180 * sin(phase + 0.45);
    const point = (dx: number, dy: number) => {
      const rest = (-dx * 936) / 872 + u * 40;
      return `${round((centreX + dx) * 10) / 10} ${round((centreY + rest + (dy * 0.85 - rest) * energy) * 10) / 10} `;
    };
    d +=
      "M" +
      point(-1260, start) +
      "C" +
      point(-845 + sway, -480 + 360 * depth) +
      point(-777 + 142 * twist, 506 - 325 * depth) +
      point(-495 + 68 * twist, 94 + lift + 180 * twist) +
      "S" +
      point(-190 + 88 * depth, tangent) +
      point(0, 0) +
      "S" +
      point(310 + 143 * depth, -226 - lift + 385 * depth) +
      point(592 + 69 * depth, -101 + 167 * depth) +
      "S" +
      point(846 - sway, 508 + 385 * twist) +
      point(1260, end);
  }
  return d;
}

export function mountSignal(poster: HTMLElement) {
  const button = poster.querySelector("button")!;
  const scene = poster.querySelector<SVGSVGElement>(".scene")!;
  const ring = scene.querySelector(".ring")!;
  const rim = scene.querySelector(".rim")!;
  const threads = scene.querySelector(".threads")!;
  const diagonal = scene.querySelector(".diagonal")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let steady = reduced.matches;
  let progress = steady ? 0 : 1;
  let visible = true;
  let frame = 0;
  let previous = 0;
  let time = 3.15;
  let stillTime = 0;
  let steadyAtPress = false;
  let anchor: { x: number; y: number } | null = null;
  let x = 0,
    y = 0;
  let targetX = 0,
    targetY = 0;

  function clearAnchor() {
    anchor = null;
    stillTime = 0;
    poster.classList.remove("centred");
  }

  function draw() {
    const energy = smooth(progress);
    const dx = (sin(time * 0.94) * 13 + x * 12) * energy;
    const dy = (cos(time * 1.48) * 10 + y * 5) * energy;
    const transform = `translate(${dx} ${dy})`;
    ring.setAttribute("transform", transform);
    rim.setAttribute("transform", transform);
    // The light comes forward as it settles, drawing a slash over the rim.
    rim.setAttribute("opacity", String(smooth(clamp((progress - 0.38) / 0.45))));
    const blend = smooth(clamp(progress / 0.23));
    diagonal.setAttribute("opacity", String(1 - blend));
    threads.setAttribute("opacity", String(blend));
    if (energy > 0) {
      const ax = dx + (-15 + x * 76 + 26 * sin(time * 1.7)) * energy;
      const ay = dy + (-36 + y * 78 + 23 * cos(time * 1.25)) * energy;
      threads.setAttribute("d", ribbon(time, energy, ax, ay));
    }
  }

  function tick(now: number) {
    frame = 0;
    const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
    previous = now;
    if (anchor) stillTime += dt;
    const damping = steady ? 0.74 : stillTime > 0.18 ? 0.63 : 0;
    progress = clamp(progress + dt * (damping ? -damping : 1.1));
    if (anchor && progress === 0) {
      steady = true;
      clearAnchor();
      poster.classList.add("is-steady");
    }
    time += dt * (0.23 + progress * 0.64);
    const follow = 1 - Math.exp(-dt * 6);
    x += (targetX - x) * follow;
    y += (targetY - y) * follow;
    draw();
    if (!steady || progress > 0) frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    previous = 0;
    poster.classList.toggle("is-steady", steady);
    if (steady || !visible || document.hidden) clearAnchor();
    if (steady && reduced.matches) progress = 0;
    if (visible && !document.hidden) {
      draw();
      if (!steady || progress > 0) frame = requestAnimationFrame(tick);
    }
  }

  function followPointer(event: PointerEvent) {
    if (steady || !event.isPrimary) return;
    const box = scene.getBoundingClientRect();
    targetX = ((event.clientX - box.left) / box.width) * 2 - 1;
    targetY = ((event.clientY - box.top) / box.height) * 2 - 1;

    // Scrolling past the ring under a stationary mouse must not lock it.
    if (event.pointerType === "mouse" && !(event.movementX || event.movementY)) return;
    const inOpening =
      Math.hypot(
        (event.clientX - box.left - box.width / 2) / box.height,
        (event.clientY - box.top) / box.height - 0.45,
      ) < 0.15;
    if (!inOpening) {
      clearAnchor();
    } else if (!anchor || Math.hypot(event.clientX - anchor.x, event.clientY - anchor.y) > 5) {
      anchor = { x: event.clientX, y: event.clientY };
      stillTime = 0;
      poster.classList.add("centred");
    }
  }
  scene.addEventListener("pointermove", followPointer);
  scene.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    steadyAtPress = steady;
    if (event.pointerType !== "mouse") followPointer(event);
  });
  scene.addEventListener("pointercancel", clearAnchor);
  scene.addEventListener("pointerleave", () => {
    targetX = targetY = 0;
    clearAnchor();
  });
  window.addEventListener("scroll", clearAnchor, { passive: true });
  scene.addEventListener("click", (event) => {
    // Releasing a long press can fire a click after the Ø has formed.
    if (!steady || steadyAtPress || !event.detail) button.click();
  });
  button.addEventListener("click", () => {
    steady = !steady;
    sync();
  });
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      steady = true;
      sync();
    }
  });
  document.addEventListener("visibilitychange", sync);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(scene);
  button.hidden = false;
  poster.classList.add("interactive");
  sync();
}
