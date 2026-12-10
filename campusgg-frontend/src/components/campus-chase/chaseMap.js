import map from './purdueMap.json' with { type: 'json' }

export const BOARD_WIDTH = 440
export const BOARD_HEIGHT = 360

function trace(ctx, points, close = false) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  if (close) ctx.closePath()
}

function disk(ctx, x, y, radius, color) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

function label(ctx, text, x, y, fontSize, small = false) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${fontSize}px system-ui, sans-serif`
  ctx.strokeStyle = '#152332'
  ctx.lineWidth = 3
  ctx.strokeText(text, x, y)
  ctx.fillStyle = small ? '#d2dace' : '#f4e6c5'
  ctx.fillText(text, x, y)
}

// Projected geometry and on-location illustrations share the same north-up
// coordinates as the playable network. The UI caches this layer at device scale.
export function drawBackdrop(ctx, displayWidth = BOARD_WIDTH) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  ctx.clip()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const ground = ctx.createLinearGradient(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  ground.addColorStop(0, '#243342')
  ground.addColorStop(1, '#172535')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  for (const [kind, points] of map.areas) {
    trace(ctx, points, true)
    ctx.fillStyle = ['fountain', 'water'].includes(kind) ? '#416665' : '#293d3d'
    ctx.fill()
  }
  for (const points of map.walks) {
    trace(ctx, points)
    ctx.strokeStyle = '#465657'
    ctx.lineWidth = 0.85
    ctx.stroke()
  }
  for (const [kind, points] of map.roads) {
    trace(ctx, points)
    ctx.strokeStyle = '#1b2932'
    ctx.lineWidth = 5.3
    ctx.stroke()
    ctx.strokeStyle = kind === 'residential' ? '#536361' : '#434f53'
    ctx.lineWidth = 3.4
    ctx.stroke()
  }
  for (const [ref, points] of map.buildings) {
    const landmark = ref === 'HOVD' || ref === 'WALC'
    trace(ctx, points, true)
    ctx.fillStyle = landmark ? '#5a564d' : '#384650'
    ctx.fill()
    ctx.strokeStyle = landmark ? '#8d8069' : '#52616a'
    ctx.lineWidth = 0.75
    ctx.stroke()
  }
  for (const [x, y, shade] of map.trees) {
    const size = shade === 2 ? 3 : 2.5
    disk(ctx, x + 0.7, y + 0.9, size, '#223335')
    disk(ctx, x, y, size, shade === 2 ? '#6b7356' : '#48604e')
    disk(ctx, x - 0.45, y - 0.7, size * 0.57, shade === 2 ? '#838766' : '#57745d')
  }
  const streets = new Path2D()
  for (const path of map.paths) {
    streets.moveTo(...map.nodes[path[0]])
    for (let i = 1; i < path.length; i++) streets.lineTo(...map.nodes[path[i]])
  }
  for (const [color, width] of [['#192833', 8.2], ['#d7b97b', 6.1], ['#917549', 4.2]]) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke(streets)
  }
  for (const [color, width, outline] of map.landmarkArt) {
    const shape = new Path2D(outline)
    if (width) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.stroke(shape)
    } else {
      ctx.fillStyle = color
      ctx.fill(shape)
    }
  }
  const compact = displayWidth < 350
  const labelSize = Math.max(13, 11 * BOARD_WIDTH / displayWidth)
  const smallSize = Math.max(11, 10 * BOARD_WIDTH / displayWidth)
  label(ctx, 'Hovde', 167, 146, smallSize, true)
  label(ctx, 'WALC', 291, 262, smallSize, true)
  label(ctx, compact ? 'Fountain' : 'Engineering Fountain', compact ? 300 : 308, compact ? 80 : 65, labelSize)
  label(ctx, 'Bell Tower', 159, 271, labelSize)
  ctx.restore()
}

export function drawPellets(ctx, remaining) {
  ctx.strokeStyle = '#664826'
  ctx.lineWidth = 1.2
  for (const id of remaining) {
    const [x, y] = map.nodes[id]
    trace(ctx, [[x, y - 4.3], [x + 4.3, y], [x, y + 4.3], [x - 4.3, y]], true)
    ctx.fillStyle = '#ffda78'
    ctx.fill()
    ctx.stroke()
  }
  const [x, y] = map.nodes[map.home]
  disk(ctx, x, y, 6.4, remaining.size ? '#283b38' : '#f2d087')
  const star = []
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5 - Math.PI / 2
    const radius = i % 2 ? 2 : 4.8
    star.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius])
  }
  trace(ctx, star, true)
  ctx.fillStyle = remaining.size ? '#efd486' : '#22372d'
  ctx.fill()
}

export function drawRoute(ctx, position, next, planned) {
  if (next === null) return
  ctx.save()
  ctx.setLineDash([1.5, 4])
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#b5dacd'
  ctx.lineWidth = 2
  trace(ctx, [position, map.nodes[next], ...planned.map(id => map.nodes[id])])
  ctx.stroke()
  ctx.restore()
}

export function drawPatrol(ctx, [x, y], heading, pursuing) {
  ctx.save()
  ctx.translate(x, y)
  if (pursuing && heading) {
    ctx.save()
    ctx.rotate(Math.atan2(heading[1], heading[0]))
    const light = ctx.createLinearGradient(5, 0, 21, 0)
    light.addColorStop(0, '#ffc19a88')
    light.addColorStop(1, '#ffc19a00')
    trace(ctx, [[5, -1.8], [21, -4.4], [21, 4.4], [5, 1.8]], true)
    ctx.fillStyle = light
    ctx.fill()
    ctx.restore()
  }
  const rect = (color, rx, ry, width, height) => {
    ctx.fillStyle = color
    ctx.fillRect(rx, ry, width, height)
  }
  rect('#302b31', -9, -3, 4, 10)
  rect('#302b31', 5, -3, 4, 10)
  for (const wheel of [-8, 6]) {
    for (const tread of [-1, 3]) rect('#dcc4a2', wheel, tread, 2, 1.4)
  }
  rect('#512e2a', -7, -7, 14, 13)
  rect('#512e2a', -3, -9, 6, 3)
  rect('#e37e66', -6, -6, 12, 10)
  rect('#e37e66', -4, -7, 8, 2)
  rect('#762e30', -5, -4, 10, 5)
  rect(pursuing ? '#ffe7c4' : '#f7ce8c', -2.5, -3, 5, 2.5)
  rect('#443b36', 2, -11, 1.5, 4)
  rect('#f49a7c', 1, -12, 3, 2)
  ctx.restore()
}
