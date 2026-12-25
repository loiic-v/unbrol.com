// Direction 3 – The current. The signal of the homepage runs across a dark page, and what the site
// loads lies in it as stones. The lines bend around each stone and wobble behind it. Lift a stone
// out and the current straightens. Move it instead and the current follows.

directions.stream = ({ el, state, sprites, still, place, away, retire }) => {
  const ctx = el.canvas.getContext('2d')
  const rocks = ['moon_rock_04', 'boulder_01', 'namaqualand_boulder_04', 'moon_rock_01', 'rock_09', 'stone_01', 'moon_rock_05', 'namaqualand_boulder_02',
    'moon_rock_02', 'boulder_01_b', 'namaqualand_boulder_05', 'stone_01_b', 'moon_rock_03', 'rock_09_b']
  let stones = []
  let geo = {}
  let heights = new Float32Array(0)
  let merge = 0
  let flow = 0
  let calm = 0

  // Same numbers on every visit, so a stone lies where it lay.
  const seeded = seed => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const wet = stone => !stone.sinking && Math.abs(stone.y - geo.mid) < geo.band / 2 - stone.r * 0.15

  function layout() {
    const { w, h } = state
    // The current runs under the words and leaves a bank below, where a stone can be put down.
    const top = Math.max($('.band', el.section).offsetHeight + (w < 600 ? 62 : 56), h * 0.3)
    const bottom = h - Math.max(44, h * 0.1)
    geo = { top, bottom, band: bottom - top, mid: (top + bottom) / 2, lines: clamp(Math.round((bottom - top) / 10), 18, 40), step: Math.max(6, w / 170) }
    geo.columns = Math.ceil(w / geo.step) + 2
    heights = new Float32Array(geo.lines * geo.columns)
    const heaviest = Math.max(...stones.map(stone => stone.thing.bytes))
    const sizes = stones.map(stone => scale(stone.thing.bytes, heaviest, 0.3))
    const unit = Math.min(Math.sqrt((0.2 * w * geo.band) / (Math.PI * sizes.reduce((sum, size) => sum + size * size, 0))), geo.band * 0.24)
    stones.forEach((stone, i) => {
      stone.r = Math.max(unit * sizes[i], 17)
      const image = sprites[stone.sprite]
      const fit = (stone.r * 2.1) / Math.max(image.width, image.height)
      stone.w = image.width * fit
      stone.h = image.height * fit
    })
    const random = seeded(state.site.total)
    for (const stone of [...stones].sort((a, b) => b.r - a.r)) {
      if (stone.moved) {
        stone.x = stone.u * w
        stone.y = top + stone.v * geo.band
        continue
      }
      for (let tries = 0; tries < 90; tries++) {
        stone.x = (0.07 + 0.86 * random()) * w
        stone.y = top + (0.2 + 0.6 * random()) * geo.band
        if (stones.every(other => other === stone || !other.set || Math.hypot(other.x - stone.x, other.y - stone.y) > (other.r + stone.r) * 1.25)) break
      }
      stone.set = true
    }
  }

  function enter(buttons) {
    const things = state.site.things
    const order = things.map((thing, i) => i).sort((a, b) => things[b].bytes - things[a].bytes)
    stones = things.map((thing, i) => ({
      i, thing, sprite: rocks[Object.keys(kinds).indexOf(thing.kind) % rocks.length], x: 0, y: 0, grown: still() ? 1 : 0,
      due: 0.2 + order.indexOf(i) * 0.12, turn: ((i * 53) % 9 - 4) * 0.12, sunk: 0, button: buttons[i],
    }))
    merge = 0
    state.time = 0
    layout()
  }

  function frame(dt, time) {
    const { w, h } = state
    const { top, band, mid, lines, step, columns } = geo
    let load = 0
    for (const stone of stones) {
      if (time >= stone.due) stone.grown = Math.min(1, stone.grown + dt * 2.2)
      if (stone.sinking && stone.sunk < 1) {
        // Out of the current, a stone sinks into the dark.
        stone.sunk = still() ? 1 : Math.min(1, stone.sunk + dt * 3.2)
        stone.x += (stone.vx || 0) * dt
        stone.y += (stone.vy || 0) * dt
        if (stone.sunk === 1) stone.button.classList.add('gone')
      }
      const out = !wet(stone)
      if (out !== !!stone.out) {
        stone.out = out
        away(stone.i, out)
      }
      if (!out) load += stone.thing.bytes
      if (stone.sunk < 1) place(stone.i, stone.x, stone.y, Math.max(44, stone.w * 0.86), Math.max(44, stone.h * 0.86))
    }
    load /= state.site.total - state.site.left
    const clear = load === 0 && stones.every(stone => stone.grown === 1)
    merge = still() ? +clear : clamp(merge + (clear ? dt * 0.9 : -dt * 2.5), 0, 1)
    // Once clear, the current draws itself into a tight, fast ribbon.
    const gather = merge * merge * (3 - 2 * merge) * 0.62
    calm += ((1 - load) - calm) * Math.min(1, dt * 3)
    if (!still()) flow += dt * (0.05 + 0.3 * calm * calm + 0.25 * gather)
    const moving = still() ? 0 : 1

    ctx.fillStyle = '#121212'
    ctx.fillRect(0, 0, w, h)
    for (let j = 0; j < lines; j++) {
      const lane = (j + 0.5) / lines - 0.5
      const base = mid + lane * band * (1 - gather)
      for (let k = 0; k < columns; k++) {
        const x = (k - 1) * step
        let y = base
        for (const stone of stones) {
          const r = stone.r * stone.grown * (1 - stone.sunk) * 1.1
          const dy = base - stone.y || (j % 2 ? 0.01 : -0.01)
          const dx = x - stone.x
          if (r < 1 || Math.abs(dy) > r * 5 || dx < -r * 7) continue
          if (dx < r * 9) y += around(dy, dx, r) - dy
          if (dx > 0) {
            // Behind a stone the water wobbles, widest a few stones downstream.
            const rise = Math.min(1, dx / (r * 2.4))
            y += r * 0.36 * rise * rise * Math.exp(-dx / (w * 0.42) - (dy * dy) / (r * r * 4.2)) * Math.sin(dx / (r * 0.85) - moving * time * 2.8 + j * 0.45)
          }
        }
        heights[j * columns + k] = y + moving * Math.sin(x * 0.005 + time * 0.7 + j * 0.5) * 2.2 * (1 - gather)
      }
    }
    ctx.strokeStyle = '#e2ff00'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1.15 + gather * 0.5
    ctx.globalAlpha = 0.55
    ctx.beginPath()
    for (let j = 0; j < lines; j++) {
      for (let k = 0; k < columns; k++) {
        const x = (k - 1) * step
        k ? ctx.lineTo(x, heights[j * columns + k]) : ctx.moveTo(x, heights[j * columns])
      }
    }
    ctx.stroke()
    // Brighter stretches travel along each line: slow in a cluttered current, quick in a clear one.
    ctx.globalAlpha = 1
    ctx.lineWidth = 2.1 + gather * 0.6
    ctx.beginPath()
    const length = Math.max(5, Math.round(columns * 0.07))
    for (let j = 0; j < lines; j++) {
      for (let n = 0; n < 2; n++) {
        const head = Math.floor((((flow + j * 0.377 + n * 0.5) % 1) * 1.2 - 0.1) * columns)
        for (let k = Math.max(0, head - length); k <= Math.min(columns - 1, head); k++) {
          const x = (k - 1) * step
          k === Math.max(0, head - length) ? ctx.moveTo(x, heights[j * columns + k]) : ctx.lineTo(x, heights[j * columns + k])
        }
      }
    }
    if (!still()) ctx.stroke()

    for (const stone of stones) {
      if (stone.grown <= 0 || stone.sunk === 1) continue
      const size = stone.grown * (stone.held ? 1.06 : 1) * (1 - stone.sunk * 0.4)
      ctx.save()
      ctx.translate(stone.x, stone.y)
      const shade = ctx.createRadialGradient(0, stone.r * 0.12, stone.r * 0.5, 0, stone.r * 0.12, stone.r * 1.5)
      shade.addColorStop(0, `rgba(0,0,0,${0.75 * (1 - stone.sunk)})`)
      shade.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = shade
      ctx.fillRect(-stone.r * 1.6, -stone.r * 1.6, stone.r * 3.2, stone.r * 3.2)
      ctx.rotate(stone.turn)
      ctx.globalAlpha = (stone.out ? 0.6 : 1) * (1 - stone.sunk)
      ctx.drawImage(sprites[stone.sprite], (-stone.w * size) / 2, (-stone.h * size) / 2, stone.w * size, stone.h * size)
      ctx.restore()
    }
  }

  const sink = (stone, vx, vy) => {
    Object.assign(stone, { sinking: true, vx, vy })
    retire(stone.i)
  }
  const remember = stone => {
    stone.moved = true
    stone.u = stone.x / state.w
    stone.v = (stone.y - geo.top) / geo.band
  }

  return {
    verb: 'Lift it out',
    again: 'Throw them back in',
    keeps: true,
    enter, layout, frame,
    grab(i, x, y) {
      const stone = stones[i]
      Object.assign(stone, { held: true, dx: stone.x - x, dy: stone.y - y })
    },
    drag(i, x, y) {
      const stone = stones[i]
      stone.x = clamp(x + stone.dx, stone.r, state.w - stone.r)
      stone.y = clamp(y + stone.dy, stone.r, state.h - stone.r)
      remember(stone)
    },
    drop(i, vx, vy) {
      const stone = stones[i]
      stone.held = false
      // Put down outside the current, or thrown: either way it is out.
      if (!wet(stone) || Math.hypot(vx, vy) > 1100) sink(stone, vx * 0.5, vy * 0.5)
    },
    take: i => sink(stones[i], 0, 0),
    says: (site, bytes) => `On slow 4G, a phone waits <b>${Math.round(wait(bytes))} seconds</b> for this page. ${weight(bytes)} ${bytes > site.left ? 'in the current.' : 'and no stone left.'}`,
    ends: (site, host) => `${host || site.owner[0].toUpperCase() + site.owner.slice(1)}, minus the brol: ${Math.round(wait(site.left))} seconds instead of ${Math.round(wait(site.total))}.`,
  }
}
