import { chaseAvatars } from './avatars.js'
import { chaseLevels } from './chaseLevels.js'
import { BOARD_WIDTH, BOARD_HEIGHT, drawBackdrop, drawPellets, drawRoute, drawPatrol } from './chaseMap.js'
import map from './purdueMap.json' with { type: 'json' }

const RUN_SPEED = 88
const PATROL_SPEED = 44
// Slightly different paces keep the patrols from travelling as one sprite.
const PATROL_PACE = [1, 0.93, 0.87]
const CAPTURE_DISTANCE = 7.4
const MIN_SPAWN_ROUTE = PATROL_SPEED * 4 + CAPTURE_DISTANCE
const MIN_SPAWN_SEPARATION = 85
const DIRECTIONS = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v)
const segmentLength = (from, to) => distance(map.nodes[from], map.nodes[to])
const dot = ([x, y], [u, v]) => x * u + y * v

function shortestPaths(edges, goal) {
  const lengths = new Map([[goal, 0]])
  const toward = new Map()
  const pending = new Set([goal])
  while (pending.size) {
    let nearest
    for (const node of pending) {
      if (nearest === undefined || lengths.get(node) < lengths.get(nearest)) nearest = node
    }
    pending.delete(nearest)
    for (const [neighbor, length] of edges[nearest]) {
      const via = lengths.get(nearest) + length
      if (via >= (lengths.get(neighbor) ?? Infinity)) continue
      lengths.set(neighbor, via)
      toward.set(neighbor, nearest)
      pending.add(neighbor)
    }
  }
  return { lengths, toward }
}

// Click-to-move, patrols, and safe landings all use the sidewalks open in this level.
const courses = chaseLevels.map(level => {
  const edges = map.nodes.map(() => new Map())
  for (const path of level.paths) {
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1]
      const to = path[i]
      const length = segmentLength(from, to)
      edges[from].set(to, length)
      edges[to].set(from, length)
    }
  }
  const destinations = new Map()
  function routesTo(goal) {
    if (!destinations.has(goal)) destinations.set(goal, shortestPaths(edges, goal))
    return destinations.get(goal)
  }
  const patrolRoutes = level.enemySpawns.map(node => routesTo(node).lengths)
  const activeNodes = [...patrolRoutes[0].keys()]
  const spawnNodes = activeNodes.filter(node => {
    const point = map.nodes[node]
    // Keep the landing clear of the mobile HUD and leave at least two escape directions.
    return point[1] >= 82 && point[1] <= 305
      && node !== level.home && !level.beans.includes(node) && edges[node].size >= 2
      && level.enemySpawns.every((enemySpawn, i) =>
        patrolRoutes[i].get(node) >= MIN_SPAWN_ROUTE &&
        distance(point, map.nodes[enemySpawn]) >= MIN_SPAWN_SEPARATION)
  })
  return { level, edges, routesTo, activeNodes, spawnNodes }
})

function actorAt(node) {
  return { at: node, to: null, along: 0, length: 0, previous: null }
}

function location(actor) {
  const from = map.nodes[actor.at]
  if (actor.to === null) return from
  const to = map.nodes[actor.to]
  const t = actor.along / actor.length
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
}

function reverse(actor) {
  actor.along = actor.length - actor.along
  const from = actor.at
  actor.at = actor.to
  actor.to = from
  actor.previous = null
}

function advance(actor, budget, choose, arrived) {
  while (budget > 1e-7) {
    if (actor.to === null) {
      actor.to = choose()
      if (actor.to === null) return
      actor.length = segmentLength(actor.at, actor.to)
    }
    const travel = Math.min(budget, actor.length - actor.along)
    actor.along += travel
    budget -= travel
    if (actor.along < actor.length - 1e-7) return
    actor.previous = actor.at
    actor.at = actor.to
    actor.to = null
    actor.along = 0
    if (arrived?.(actor.at)) return
  }
}

// Short OSM segments can be bends in the same sidewalk. Look ahead to find
// its direction, so a key press describes a turn rather than a survey vertex.
function bearing(edges, from, to) {
  let last = from
  let end = to
  let length = edges[from].get(to)
  while (length < 11 && edges[end].size === 2) {
    const after = [...edges[end].keys()].find(id => id !== last)
    if (after === from) break
    length += edges[end].get(after)
    last = end
    end = after
  }
  const [x, y] = map.nodes[from]
  const [u, v] = map.nodes[end]
  const norm = Math.hypot(u - x, v - y) || 1
  return [(u - x) / norm, (v - y) / norm]
}

function closestNode(point, candidates) {
  let nearest = null
  let best = Infinity
  for (const id of candidates) {
    const length = distance(point, map.nodes[id])
    if (length < best) {
      nearest = id
      best = length
    }
  }
  return nearest
}

function contact(player, patrol, routesTo) {
  if (distance(location(player), location(patrol)) > CAPTURE_DISTANCE) return false
  if (player.to !== null && patrol.to !== null) {
    if (player.at === patrol.at && player.to === patrol.to) {
      return Math.abs(player.along - patrol.along) <= CAPTURE_DISTANCE
    }
    if (player.at === patrol.to && player.to === patrol.at) {
      return Math.abs(player.length - player.along - patrol.along) <= CAPTURE_DISTANCE
    }
  }
  // Sprites on close parallel paths cannot catch one another through a wall.
  const ends = actor => actor.to === null ? [[actor.at, 0]] : [
    [actor.at, actor.along],
    [actor.to, actor.length - actor.along],
  ]
  for (const [a, start] of ends(player)) {
    for (const [b, end] of ends(patrol)) {
      if (start + end <= CAPTURE_DISTANCE &&
          start + routesTo(b).lengths.get(a) + end <= CAPTURE_DISTANCE) return true
    }
  }
  return false
}

export function createChaseGame(skin, random = Math.random) {
  const avatar = typeof skin === 'number' ? chaseAvatars[skin] : skin
  let bodyPath, facePath
  let levelIndex = 0
  let spawnNode, player, patrols, remaining, phase, time, nextScan, aim
  let planned, driving, queuedTurn

  function reset() {
    if (phase === 'won') levelIndex = 0
    const { level, spawnNodes } = courses[levelIndex]
    const choices = spawnNodes.filter(node => node !== spawnNode)
    spawnNode = choices[Math.floor(random() * choices.length)]
    player = actorAt(spawnNode)
    patrols = level.enemySpawns.map(actorAt)
    remaining = new Set(level.beans)
    phase = 'ready'
    time = 0
    nextScan = 0
    aim = spawnNode
    planned = []
    driving = false
    queuedTurn = null
  }

  function start() {
    if (phase === 'ready') phase = 'active'
  }

  function nextLevel() {
    if (phase !== 'cleared') return
    levelIndex++
    reset()
  }

  function chooseWalk() {
    if (planned.length) return planned.shift()
    if (!driving) return null
    const { edges } = courses[levelIndex]
    const options = [...edges[player.at].keys()]
    const best = (choices, direction) => choices.reduce((a, b) =>
      dot(bearing(edges, player.at, b), direction) > dot(bearing(edges, player.at, a), direction) ? b : a)
    if (queuedTurn && (options.length !== 2 || player.previous === null)) {
      const turn = best(options, queuedTurn)
      if (dot(bearing(edges, player.at, turn), queuedTurn) > 0.35) {
        queuedTurn = null
        return turn
      }
    }
    const forward = options.filter(node => node !== player.previous)
    if (forward.length === 1) return forward[0]
    if (!forward.length || player.previous === null) return null
    return best(forward, bearing(edges, player.at, player.previous).map(value => -value))
  }

  function collect(node) {
    remaining.delete(node)
    if (remaining.size || node !== courses[levelIndex].level.home) return false
    phase = levelIndex === courses.length - 1 ? 'won' : 'cleared'
    return true
  }

  function step(dtSeconds) {
    if (phase !== 'active' || !Number.isFinite(dtSeconds)) return
    const { level, routesTo } = courses[levelIndex]
    let elapsed = Math.min(0.08, dtSeconds)
    while (elapsed > 0 && phase === 'active') {
      const dt = Math.min(0.01, elapsed)
      elapsed -= dt
      time += dt
      advance(player, dt * RUN_SPEED, chooseWalk, collect)
      if (phase !== 'active') continue
      if (time >= nextScan) {
        aim = player.to !== null && player.along > player.length / 2 ? player.to : player.at
        nextScan = time + 0.85
      }
      const speed = PATROL_SPEED + 12 * (1 - remaining.size / level.beans.length)
      const { toward } = routesTo(aim)
      for (const [i, patrol] of patrols.entries()) {
        advance(patrol, dt * speed * PATROL_PACE[i], () => toward.get(patrol.at) ?? null)
        if (contact(player, patrol, routesTo)) {
          phase = 'lost'
          break
        }
      }
    }
  }

  function target(x, y) {
    if (phase !== 'active') return
    const { level, activeNodes, routesTo } = courses[levelIndex]
    const point = [x, y]
    const pellet = closestNode(point, remaining.size ? remaining : [level.home])
    const hitPellet = distance(point, map.nodes[pellet]) < 22
    const goal = hitPellet ? pellet : closestNode(point, activeNodes)
    if (distance(point, map.nodes[goal]) > 25 || (player.to === null && goal === player.at)) return
    const routes = routesTo(goal)
    if (player.to !== null) {
      const back = player.along + routes.lengths.get(player.at)
      const forward = player.length - player.along + routes.lengths.get(player.to)
      if (back < forward) reverse(player)
    }
    planned = []
    for (let id = player.to ?? player.at; id !== goal;) {
      id = routes.toward.get(id)
      planned.push(id)
    }
    queuedTurn = null
    driving = false
  }

  function steer(key) {
    if (phase !== 'active') return
    const direction = DIRECTIONS[key]
    if (!direction) return
    const { edges } = courses[levelIndex]
    if (player.to === null && !driving) player.previous = null
    if (player.to === null && player.previous === null &&
        ![...edges[player.at].keys()].some(n => dot(bearing(edges, player.at, n), direction) > 0.35)) return
    driving = true
    planned = []
    queuedTurn = direction
    if (player.to !== null && dot(bearing(edges, player.at, player.to), direction) < -0.86) {
      reverse(player)
      queuedTurn = null
    }
  }

  function drawAvatar(ctx, x, y, width, rotation = 0) {
    bodyPath ??= new Path2D(avatar.body)
    facePath ??= new Path2D(avatar.face)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.scale(width / avatar.width, width / avatar.width)
    ctx.translate(-avatar.cx, -avatar.cy)
    ctx.strokeStyle = '#17232a'
    ctx.lineJoin = 'round'
    ctx.lineWidth = width < 21 ? 2.5 : 1
    ctx.stroke(bodyPath)
    ctx.fillStyle = avatar.color
    ctx.fill(bodyPath)
    ctx.fillStyle = '#20252c'
    ctx.fill(facePath)
    ctx.restore()
  }

  function drawField(ctx, backdrop, theme) {
    ctx.save()
    ctx.drawImage(backdrop, 0, 0, BOARD_WIDTH, BOARD_HEIGHT)
    const { level, edges } = courses[levelIndex]
    drawPellets(ctx, remaining, level.home, theme)
    const position = location(player)
    if (!driving) drawRoute(ctx, position, player.to, planned, theme)
    for (const patrol of patrols) {
      const heading = patrol.to === null ? null : bearing(edges, patrol.at, patrol.to)
      drawPatrol(ctx, location(patrol), heading, phase !== 'ready', theme)
    }
    ctx.restore()
  }

  function draw(ctx, backdrop, theme) {
    drawField(ctx, backdrop, theme)
    drawAvatar(ctx, ...location(player), 15)
  }

  reset()
  return {
    reset, start, nextLevel, step, target, steer, draw, drawField, drawAvatar,
    drawBackdrop(ctx, displayWidth, theme) { drawBackdrop(ctx, displayWidth, courses[levelIndex].level, theme) },
    get position() { return location(player) },
    get spawn() { return map.nodes[spawnNode] },
    get status() {
      const total = courses[levelIndex].level.beans.length
      return { phase, level: levelIndex + 1, collected: total - remaining.size, total }
    },
  }
}
