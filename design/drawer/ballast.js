// Direction 1 – Drop the ballast. The concrete Ø of the homepage hangs low over Brussels,
// held down by what the site loads. Pull a block until its thread gives: the Ø rises.

directions.ballast = ({ el, state, sprites, still, place, away }) => {
  const ctx = el.canvas.getContext('2d')
  const volt = '#e2ff00'
  const shapes = ['cube_a', 'drum', 'slab', 'cube_b', 'cyl', 'beam', 'cube_c', 'sphere', 'barrier']
  const gravity = 1500
  let blocks = []
  let geo = {}
  const ring = { x: 0, y: 0, v: 0, ax: 0, lastX: 0, lastV: 0 }
  let kick = 0

  const hanging = () => blocks.reduce((sum, block) => sum + (block.mode === 'hang' || (block.mode === 'pull' && !block.snapped) ? block.thing.bytes : 0), 0)
  const brol = () => state.site.total - state.site.left

  function layout() {
    const { w, h } = state
    const plate = META.roofs.plate
    const zoom = Math.max(w / plate[0], (h * (w / h > 1.2 ? 0.9 : 0.62)) / plate[1])
    const d = clamp(Math.min(w * 0.5, h * 0.42), 120, 420)
    const reach = Math.min(h * 0.4, d * 1.05)
    const horizon = h - (plate[1] - META.roofs.level) * zoom
    const light = Math.max(d / 2 + 18, h * 0.25)
    geo = {
      zoom, d, reach, horizon, light,
      heavy: Math.max(light + h * 0.1, horizon - reach * 0.78 - d / 2),
      left: (w - plate[0] * zoom) / 2,
      top: h - plate[1] * zoom,
      unit: d * 0.5,
    }
    const heaviest = Math.max(...blocks.map(block => block.thing.bytes))
    const placed = []
    const angles = [0, -0.34, 0.34, -0.68, 0.68, -1.0, 1.0, -0.17, 0.17, -0.5, 0.5, -0.85, 0.85, -1.2, 1.2]
    for (const block of [...blocks].sort((a, b) => b.thing.bytes - a.thing.bytes)) {
      block.size = geo.unit * scale(block.thing.bytes, heaviest, 0.34)
      const image = sprites[block.sprite]
      const fit = block.size / Math.max(image.width, image.height)
      block.w = image.width * fit
      block.h = image.height * fit
      // Shortest thread that keeps the block clear of the others.
      let best = null
      search: for (let length = 24; length < reach - block.size * 0.6; length += 12) {
        for (const angle of angles) {
          const x = Math.sin(angle) * d * 0.47
          const y = Math.cos(angle) * d * 0.47 + length + block.h / 2
          if (placed.every(other => Math.hypot(other.x - x, other.y - y) > (other.r + block.size / 2) * 0.86 + 4)) {
            best = { angle, length, x, y }
            break search
          }
        }
      }
      best ||= { angle: angles[placed.length % angles.length], length: reach - block.size, x: 0, y: reach }
      placed.push({ x: best.x, y: best.y, r: block.size / 2 })
      block.angle = best.angle
      block.length = best.length
    }
    ring.x = ring.lastX = w / 2
    if (!ring.y || still()) ring.y = target()
  }

  const target = () => geo.light + (geo.heavy - geo.light) * (hanging() / brol())

  function enter() {
    const things = state.site.things
    const order = things.map((thing, i) => i).sort((a, b) => things[b].bytes - things[a].bytes)
    blocks = things.map((thing, i) => ({
      i, thing, mode: 'wait', swing: 0, spin: 0, stretch: 0, x: 0, y: 0, vx: 0, vy: 0, turn: 0, recoil: 0,
      sprite: order.indexOf(i) === things.length - 1 ? 'cat' : shapes[order.indexOf(i) % shapes.length],
      // Blocks arrive one after the other, the heaviest first, and the Ø sinks under each.
      due: still() ? 0 : 0.25 + order.indexOf(i) * 0.13,
    }))
    ring.y = 0
    ring.v = 0
    layout()
    if (!still()) ring.y = geo.light
    state.time = 0
  }

  const pivot = block => ({
    x: ring.x + Math.sin(block.angle) * geo.d * 0.47,
    y: ring.y + Math.cos(block.angle) * geo.d * 0.47,
  })
  const snapAt = block => 46 + block.length * 0.22 + block.size * 0.25

  function cut(block, vx = 0, vy = 0) {
    if (block.mode === 'fall' || block.mode === 'gone') return
    block.mode = still() ? 'gone' : 'fall'
    block.vx = vx
    block.vy = vy
    block.spin = (vx / 300 || (block.i % 2 ? 0.6 : -0.6)) * 1.4
    block.recoil = 1
    away(block.i, true)
    // The Ø jumps, and the blocks left behind feel it.
    ring.v -= 120 + (300 * block.thing.bytes) / brol()
    for (const other of blocks) if (other.mode === 'hang') other.spin += (other.i % 2 ? 1 : -1) * 0.5
    navigator.vibrate?.(10)
  }

  function frame(dt, time) {
    const { w, h } = state
    // The Ø: a spring towards the height its load allows, and a slow drift like the homepage ring.
    const held = blocks.find(block => block.mode === 'pull' && !block.snapped)
    const light = 1 - hanging() / brol()
    const goal = target() + (held ? Math.min(held.stretch * 0.5, 70) : 0) + (still() ? 0 : Math.sin(time * 0.9) * (3 + light * 6))
    if (still()) ring.y = goal
    else {
      ring.v += (42 * (goal - ring.y) - 5.2 * ring.v) * dt
      ring.y += ring.v * dt
      ring.x = w / 2 + Math.sin(time * 0.45) * 5 + (held ? clamp((held.x - w / 2) * 0.04, -12, 12) : 0)
    }
    ring.ax = ((ring.x - ring.lastX) / dt - ring.lastV) / dt
    ring.lastV = (ring.x - ring.lastX) / dt
    ring.lastX = ring.x
    const lift = (ring.v - kick) / dt
    kick = ring.v

    for (const block of blocks) {
      const p = pivot(block)
      if (block.mode === 'wait' && time >= block.due) {
        block.mode = 'hang'
        block.stretch = -block.length * 0.7
        block.swing = (block.i % 2 ? 1 : -1) * 0.2
        ring.v += 60
      }
      if (block.mode === 'hang') {
        if (still()) block.swing = block.spin = block.stretch = 0
        else {
          // A pendulum under a pivot that moves, with a little wind.
          const length = block.length + block.size / 2
          block.spin += (-(gravity + lift * 0.4) / length * Math.sin(block.swing) - (ring.ax / length) * Math.cos(block.swing) * 0.6
            + Math.sin(time * 0.7 + block.i * 1.9) * 0.22 - 1.1 * block.spin) * dt
          block.swing += block.spin * dt
          block.stretch += (0 - block.stretch) * Math.min(1, dt * 14)
        }
        const length = block.length + block.stretch
        block.x = p.x + Math.sin(block.swing) * (length + block.h / 2)
        block.y = p.y + Math.cos(block.swing) * (length + block.h / 2)
        block.turn = -block.swing
      } else if (block.mode === 'fall') {
        block.vy += gravity * 1.25 * dt
        block.x += block.vx * dt
        block.y += block.vy * dt
        block.turn += block.spin * dt
        if (block.y - block.size > h) block.mode = 'gone'
      }
      block.recoil = Math.max(0, block.recoil - dt * 5)
      if (block.mode !== 'gone' && block.mode !== 'wait' && block.mode !== 'fall') {
        place(block.i, block.x, block.y, Math.max(44, block.w * 0.9), Math.max(44, block.h * 0.9))
      }
    }
    draw(time, light)
  }

  function draw(time, light) {
    const { w, h } = state
    const sky = META.roofs.sky
    const plateW = META.roofs.plate[0] * geo.zoom
    const plateH = META.roofs.plate[1] * geo.zoom
    ctx.fillStyle = `rgb(${sky - 14},${sky - 14},${sky - 14})`
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(sprites.sky, geo.left, geo.top, plateW, plateH)
    if (geo.top > 0) {
      // The photograph stops before the top of a tall screen: the sky goes on above it.
      const fade = ctx.createLinearGradient(0, 0, 0, geo.top + plateH * 0.3)
      fade.addColorStop(0, `rgb(${sky - 22},${sky - 22},${sky - 22})`)
      fade.addColorStop(geo.top / (geo.top + plateH * 0.3), `rgb(${sky - 4},${sky - 4},${sky - 4})`)
      fade.addColorStop(1, `rgba(${sky},${sky},${sky},0)`)
      ctx.fillStyle = fade
      ctx.fillRect(0, 0, w, geo.top + plateH * 0.3)
    }

    // Threads first, so that they leave from behind the concrete.
    ctx.strokeStyle = volt
    ctx.lineCap = 'round'
    for (const block of blocks) {
      const p = pivot(block)
      if (block.mode === 'hang' || (block.mode === 'pull' && !block.snapped)) {
        const tie = { x: block.x + Math.sin(block.turn) * block.h * 0.46, y: block.y - Math.cos(block.turn) * block.h * 0.46 }
        const tight = clamp(block.stretch / snapAt(block), 0, 1)
        ctx.lineWidth = 2.2 - tight * 1.3
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        // Slack hangs in a curve, a stretched thread trembles.
        const slack = block.mode === 'pull' ? Math.max(0, -block.stretch) * 0.5 : 0
        const shake = tight > 0.6 && !still() ? Math.sin(time * 90) * tight * 2.5 : 0
        ctx.quadraticCurveTo((p.x + tie.x) / 2 + shake, (p.y + tie.y) / 2 + slack, tie.x, tie.y)
        ctx.stroke()
      } else if (block.recoil > 0) {
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x + Math.sin(time * 40) * 6 * block.recoil, p.y + block.length * block.recoil)
        ctx.stroke()
      }
    }
    const paint = block => {
      ctx.save()
      ctx.translate(block.x, block.y)
      ctx.rotate(block.turn)
      ctx.drawImage(sprites[block.sprite], -block.w / 2, -block.h / 2, block.w, block.h)
      ctx.restore()
    }
    for (const block of blocks) if (block.mode === 'hang') paint(block)

    const ringW = geo.d
    const ringH = (geo.d * META.ring.h) / META.ring.w
    const rx = ring.x - ringW / 2
    const ry = ring.y - ringH / 2
    ctx.drawImage(sprites.ring, rx, ry, ringW, ringH)
    // The signal: a few threads squeeze through at first, all of them once the ballast is gone.
    const threads = Math.round(2 + 24 * light * light)
    ctx.lineWidth = 1.4
    ctx.globalAlpha = 0.35 + 0.65 * light
    ctx.beginPath()
    for (let j = 0; j < threads; j++) {
      const lane = threads > 1 ? j / (threads - 1) - 0.5 : 0
      for (let x = -20; x <= w + 20; x += 14) {
        const along = (x - ring.x) / geo.d
        const open = 1 - Math.exp(-along * along * 1.6)
        const y = ring.y + geo.d * 0.04 + lane * geo.d * (0.16 + 1.1 * open * (0.35 + light * 0.65))
          + Math.sin(along * 1.7 + (still() ? 0 : time * 0.9) + lane * 2.4) * geo.d * 0.3 * open - along * geo.d * 0.13 * (1 - open)
        x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      }
    }
    ctx.stroke()
    ctx.globalAlpha = 1
    // The far side of the ring goes back over the threads, as on the homepage.
    const half = 0.5
    ctx.drawImage(sprites.ring, META.ring.w * half, 0, META.ring.w * (1 - half), META.ring.h, rx + ringW * half, ry, ringW * (1 - half), ringH)

    for (const block of blocks) if (block.mode === 'fall') paint(block)
    ctx.drawImage(sprites.roofs, geo.left, h - META.roofs.h * geo.zoom, plateW, META.roofs.h * geo.zoom)
    for (const block of blocks) if (block.mode === 'pull') paint(block)
  }

  return {
    verb: 'Cut the thread',
    again: 'Hang it all back',
    enter, layout, frame,
    grab(i, x, y) {
      const block = blocks[i]
      if (block.mode !== 'hang') return
      block.mode = 'pull'
      block.dx = block.x - x
      block.dy = block.y - y
    },
    drag(i, x, y) {
      const block = blocks[i]
      if (block.mode !== 'pull') return
      block.x = x + block.dx
      block.y = y + block.dy
      if (block.snapped) return void (block.turn *= 0.9)
      const p = pivot(block)
      const far = Math.hypot(block.x - p.x, block.y - block.h / 2 - p.y)
      block.stretch = far - block.length
      block.swing = Math.atan2(block.x - p.x, block.y - p.y)
      block.turn = -block.swing * 0.6
      if (!block.snapped && block.stretch > snapAt(block)) {
        block.snapped = true
        cut(block)
        block.mode = 'pull'
      }
    },
    drop(i, vx, vy) {
      const block = blocks[i]
      if (block.mode !== 'pull') return
      if (block.snapped) {
        block.mode = still() ? 'gone' : 'fall'
        block.vx = vx * 0.6
        block.vy = vy * 0.6
        return
      }
      block.mode = 'hang'
      block.spin = clamp(vx / (block.length + block.h), -4, 4)
    },
    take: i => cut(blocks[i]),
    says: (site, bytes) =>
      bytes > site.left
        ? `<b>${weight(bytes)}</b> under the Ø. ${weight(site.total - site.left)} of what ${site.owner} sends to a phone is brol.`
        : `<b>${weight(bytes)}</b>. Nothing left to drop.`,
    ends: (site, host) => `${host || site.owner[0].toUpperCase() + site.owner.slice(1)}, minus the brol: ${weight(site.left)} instead of ${weight(site.total)}.`,
  }
}
