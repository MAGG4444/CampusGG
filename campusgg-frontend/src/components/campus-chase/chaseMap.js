import map from './purdueMap.json' with { type: 'json' }

export const BOARD_WIDTH = 440
export const BOARD_HEIGHT = 360

const palettes = {
  dark: {
    ground: ['#243342', '#172535'], lawn: '#293d3d', water: '#416665', walk: '#465657',
    roadEdge: '#1b2932', road: '#434f53', residential: '#536361',
    roof: '#384650', roofEdge: '#52616a', landmarkRoof: '#5a564d', landmarkEdge: '#8d8069',
    treeShadow: '#223335', tree: '#48604e', treeTip: '#57745d', olive: '#6b7356', oliveTip: '#838766',
    sidewalk: ['#192833', '#d7b97b', '#917549'],
    labelHalo: '#152332', labelInk: '#f4e6c5', secondaryInk: '#d2dace',
    dot: '#ffda78', dotEdge: '#664826', route: '#b5dacd',
    home: '#283b38', star: '#efd486', openHome: '#f2d087', openStar: '#22372d',
    patrolBody: '#e37e66', patrolLight: '#f49a7c', beam: '#ffc19a',
  },
  light: {
    ground: ['#f6f1e5', '#e9eadf'], lawn: '#d7e1c9', water: '#9ac9cb', walk: '#c1c5b3',
    roadEdge: '#c3c4b9', road: '#e6e4da', residential: '#ede9df',
    roof: '#e0d9cf', roofEdge: '#afa798', landmarkRoof: '#d8c7aa', landmarkEdge: '#ae9677',
    treeShadow: '#b3bea5', tree: '#91a486', treeTip: '#aabe98', olive: '#a4ad81', oliveTip: '#bbc599',
    sidewalk: ['#806746', '#f6dfa7', '#deb97b'],
    labelHalo: '#fff9e9', labelInk: '#3c352b', secondaryInk: '#424e42',
    dot: '#ffcf46', dotEdge: '#54360d', route: '#185c62',
    home: '#e9e3d1', star: '#685c46', openHome: '#224d45', openStar: '#ffdd84',
    patrolBody: '#c95c4c', patrolLight: '#af3c32', beam: '#ac4c27',
  },
}

// Daylight brings out the brick, limestone and oxidized copper in the landmark drawings.
const daylightMaterials = {
  '#233730': '#8b907e', '#182c29': '#898d7c', '#1c302c': '#778d85',
  '#61605a': '#918677', '#ac7056': '#c17b59', '#734c42': '#8c5141',
  '#e2cb9f': '#efdab1', '#f2e2bd': '#fff0ca', '#f3e3bf': '#fff1d0',
  '#41595a': '#4f7071', '#88a39c': '#a7c1b9', '#4b807b': '#478c91',
  '#77ada0': '#84b9b4', '#c9e0bd': '#e4f1da', '#ae6d55': '#bf7251',
  '#c78565': '#d69269', '#d89672': '#e6a777',
}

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

function label(ctx, text, x, y, fontSize, ink, halo) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${fontSize}px system-ui, sans-serif`
  ctx.strokeStyle = halo
  ctx.lineWidth = 3
  ctx.strokeText(text, x, y)
  ctx.fillStyle = ink
  ctx.fillText(text, x, y)
}

// Projected geometry and on-location illustrations share the same north-up
// coordinates as the playable network. The UI caches this layer at device scale.
export function drawBackdrop(ctx, displayWidth = BOARD_WIDTH, level = map, theme = 'dark') {
  const palette = palettes[theme]
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  ctx.clip()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const ground = ctx.createLinearGradient(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  ground.addColorStop(0, palette.ground[0])
  ground.addColorStop(1, palette.ground[1])
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  for (const [kind, points] of map.areas) {
    trace(ctx, points, true)
    ctx.fillStyle = ['fountain', 'water'].includes(kind) ? palette.water : palette.lawn
    ctx.fill()
  }
  for (const points of map.walks) {
    trace(ctx, points)
    ctx.strokeStyle = palette.walk
    ctx.lineWidth = 0.85
    ctx.stroke()
  }
  for (const [kind, points] of map.roads) {
    trace(ctx, points)
    ctx.strokeStyle = palette.roadEdge
    ctx.lineWidth = 5.3
    ctx.stroke()
    ctx.strokeStyle = kind === 'residential' ? palette.residential : palette.road
    ctx.lineWidth = 3.4
    ctx.stroke()
  }
  for (const [ref, points] of map.buildings) {
    const landmark = ref === 'HOVD' || ref === 'WALC'
    trace(ctx, points, true)
    ctx.fillStyle = landmark ? palette.landmarkRoof : palette.roof
    ctx.fill()
    ctx.strokeStyle = landmark ? palette.landmarkEdge : palette.roofEdge
    ctx.lineWidth = 0.75
    ctx.stroke()
  }
  for (const [x, y, shade] of map.trees) {
    const size = shade === 2 ? 3 : 2.5
    disk(ctx, x + 0.7, y + 0.9, size, palette.treeShadow)
    disk(ctx, x, y, size, shade === 2 ? palette.olive : palette.tree)
    disk(ctx, x - 0.45, y - 0.7, size * 0.57, shade === 2 ? palette.oliveTip : palette.treeTip)
  }
  const streets = new Path2D()
  for (const path of level.paths) {
    streets.moveTo(...map.nodes[path[0]])
    for (let i = 1; i < path.length; i++) streets.lineTo(...map.nodes[path[i]])
  }
  for (const [layer, width] of [8.2, 6.1, 4.2].entries()) {
    ctx.strokeStyle = palette.sidewalk[layer]
    ctx.lineWidth = width
    ctx.stroke(streets)
  }
  for (const [material, width, outline] of map.landmarkArt) {
    const shape = new Path2D(outline)
    const color = theme === 'light' ? (daylightMaterials[material] ?? material) : material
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
  label(ctx, 'Hovde', 167, 146, smallSize, palette.secondaryInk, palette.labelHalo)
  label(ctx, 'WALC', 291, 262, smallSize, palette.secondaryInk, palette.labelHalo)
  label(ctx, compact ? 'Fountain' : 'Engineering Fountain', compact ? 300 : 308, compact ? 80 : 65, labelSize, palette.labelInk, palette.labelHalo)
  label(ctx, 'Bell Tower', 159, 271, labelSize, palette.labelInk, palette.labelHalo)
  ctx.restore()
}

export function drawPellets(ctx, remaining, home = map.home, theme = 'dark') {
  const palette = palettes[theme]
  ctx.strokeStyle = palette.dotEdge
  ctx.lineWidth = theme === 'light' ? 1.6 : 1.2
  for (const id of remaining) {
    const [x, y] = map.nodes[id]
    trace(ctx, [[x, y - 4.3], [x + 4.3, y], [x, y + 4.3], [x - 4.3, y]], true)
    ctx.fillStyle = palette.dot
    ctx.fill()
    ctx.stroke()
  }
  const [x, y] = map.nodes[home]
  disk(ctx, x, y, 6.4, remaining.size ? palette.home : palette.openHome)
  if (theme === 'light') {
    ctx.strokeStyle = palette.star
    ctx.lineWidth = 1
    ctx.stroke()
  }
  const star = []
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5 - Math.PI / 2
    const radius = i % 2 ? 2 : 4.8
    star.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius])
  }
  trace(ctx, star, true)
  ctx.fillStyle = remaining.size ? palette.star : palette.openStar
  ctx.fill()
}

export function drawRoute(ctx, position, next, planned, theme = 'dark') {
  if (next === null) return
  ctx.save()
  ctx.setLineDash([1.5, 4])
  ctx.lineCap = 'round'
  ctx.strokeStyle = palettes[theme].route
  ctx.lineWidth = 2
  trace(ctx, [position, map.nodes[next], ...planned.map(id => map.nodes[id])])
  ctx.stroke()
  ctx.restore()
}

export function drawPatrol(ctx, [x, y], heading, pursuing, theme = 'dark') {
  const palette = palettes[theme]
  ctx.save()
  ctx.translate(x, y)
  if (pursuing && heading) {
    ctx.save()
    ctx.rotate(Math.atan2(heading[1], heading[0]))
    const light = ctx.createLinearGradient(5, 0, 21, 0)
    light.addColorStop(0, palette.beam + '88')
    light.addColorStop(1, palette.beam + '00')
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
  rect(palette.patrolBody, -6, -6, 12, 10)
  rect(palette.patrolBody, -4, -7, 8, 2)
  rect('#762e30', -5, -4, 10, 5)
  rect(pursuing ? '#ffe7c4' : '#f7ce8c', -2.5, -3, 5, 2.5)
  rect('#443b36', 2, -11, 1.5, 4)
  rect(palette.patrolLight, 1, -12, 3, 2)
  ctx.restore()
}
