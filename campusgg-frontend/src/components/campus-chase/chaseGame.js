import { chaseAvatars } from './avatars.js'
import { BOARD_WIDTH, BOARD_HEIGHT, drawBackdrop, drawPellets, drawRoute, drawPatrol } from './chaseMap.js'
import map from './purdueMap.json' with { type: 'json' }

const RUN_SPEED = 88
const PATROL_SPEED = 44
const CAPTURE_DISTANCE = 7.4
const MIN_SPAWN_ROUTE = PATROL_SPEED * 4 + CAPTURE_DISTANCE
const MIN_SPAWN_SEPARATION = 85
const DIRECTIONS = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v)
const dot = ([x, y], [u, v]) => x * u + y * v

const edges = map.nodes.map(() => new Map())
for (const path of map.paths) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1]
    const to = path[i]
    const length = distance(map.nodes[from], map.nodes[to])
    edges[from].set(to, length)
    edges[to].set(from, length)
  }
}

// Each table is a weighted shortest-path tree rooted at a destination. Both
// the patrol and click-to-move use the same sidewalk lengths and topology.
const destinations = new Map()
function routesTo(goal) {
  if (destinations.has(goal)) return destinations.get(goal)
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
  const table = { lengths, toward }
  destinations.set(goal, table)
  return table
}

const patrolDistances = routesTo(map.enemySpawn).lengths
const spawnNodes = [...patrolDistances.keys()].filter(node => {
  const point = map.nodes[node]
  // Leave room for the score/buttons above and the instructions below, even on phones.
  return point[1] >= 82 && point[1] <= 305
    && node !== map.home && !map.beans.includes(node)
    && edges[node].size >= 2
    && patrolDistances.get(node) >= MIN_SPAWN_ROUTE
    && distance(point, map.nodes[map.enemySpawn]) >= MIN_SPAWN_SEPARATION
})

function actorAt(node) {
  return { at: node, to: null, along: 0, previous: null }
}

function location(actor) {
  const from = map.nodes[actor.at]
  if (actor.to === null) return from
  const to = map.nodes[actor.to]
  const t = actor.along / edges[actor.at].get(actor.to)
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]
}

function reverse(actor) {
  actor.along = edges[actor.at].get(actor.to) - actor.along
  const from = actor.at
  actor.at = actor.to
  actor.to = from
  actor.previous = null
}

function advance(actor, budget, choose, arrived) {
  while (budget > 1e-7) {
    if (actor.to === null) actor.to = choose()
    if (actor.to === null) return
    const length = edges[actor.at].get(actor.to)
    const travel = Math.min(budget, length - actor.along)
    actor.along += travel
    budget -= travel
    if (actor.along < length - 1e-7) return
    actor.previous = actor.at
    actor.at = actor.to
    actor.to = null
    actor.along = 0
    if (arrived?.(actor.at)) return
  }
}

// Short OSM segments can be bends in the same sidewalk. Look ahead to find
// its direction, so a key press describes a turn rather than a survey vertex.
function bearing(from, to) {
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

function contact(player, patrol) {
  if (distance(location(player), location(patrol)) > CAPTURE_DISTANCE) return false
  if (player.to !== null && patrol.to !== null) {
    if (player.at === patrol.at && player.to === patrol.to) {
      return Math.abs(player.along - patrol.along) <= CAPTURE_DISTANCE
    }
    if (player.at === patrol.to && player.to === patrol.at) {
      return Math.abs(edges[player.at].get(player.to) - player.along - patrol.along) <= CAPTURE_DISTANCE
    }
  }
  // Sprites on close parallel paths cannot catch one another through a wall.
  const ends = actor => actor.to === null ? [[actor.at, 0]] : [
    [actor.at, actor.along],
    [actor.to, edges[actor.at].get(actor.to) - actor.along],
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
  let spawnNode, player, patrol, remaining, phase, time, nextScan, aim
  let planned, driving, queuedTurn

  function reset() {
    const choices = spawnNodes.filter(node => node !== spawnNode)
    spawnNode = choices[Math.floor(random() * choices.length)]
    player = actorAt(spawnNode)
    patrol = actorAt(map.enemySpawn)
    remaining = new Set(map.beans)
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

  function chooseWalk() {
    if (planned.length) return planned.shift()
    if (!driving) return null
    const options = [...edges[player.at].keys()]
    const best = (choices, direction) => choices.reduce((a, b) =>
      dot(bearing(player.at, b), direction) > dot(bearing(player.at, a), direction) ? b : a)
    if (queuedTurn && (options.length !== 2 || player.previous === null)) {
      const turn = best(options, queuedTurn)
      if (dot(bearing(player.at, turn), queuedTurn) > 0.35) {
        queuedTurn = null
        return turn
      }
    }
    const forward = options.filter(node => node !== player.previous)
    if (forward.length === 1) return forward[0]
    if (!forward.length || player.previous === null) return null
    return best(forward, bearing(player.at, player.previous).map(value => -value))
  }

  function collect(node) {
    remaining.delete(node)
    if (!remaining.size && node === map.home) phase = 'won'
    return phase === 'won'
  }

  function step(dtSeconds) {
    if (phase !== 'active' || !Number.isFinite(dtSeconds)) return
    let elapsed = Math.min(0.08, dtSeconds)
    while (elapsed > 0 && phase === 'active') {
      const dt = Math.min(0.01, elapsed)
      elapsed -= dt
      time += dt
      advance(player, dt * RUN_SPEED, chooseWalk, collect)
      if (phase !== 'active') continue
      if (time >= nextScan) {
        aim = player.to !== null && player.along > edges[player.at].get(player.to) / 2 ? player.to : player.at
        nextScan = time + 0.85
      }
      const speed = PATROL_SPEED + 12 * (1 - remaining.size / map.beans.length)
      advance(patrol, dt * speed, () => routesTo(aim).toward.get(patrol.at) ?? null)
      if (contact(player, patrol)) phase = 'lost'
    }
  }

  function target(x, y) {
    if (phase !== 'active') return
    const point = [x, y]
    const pellet = closestNode(point, remaining.size ? remaining : [map.home])
    const hitPellet = distance(point, map.nodes[pellet]) < 22
    const goal = hitPellet ? pellet : closestNode(point, map.nodes.keys())
    if (distance(point, map.nodes[goal]) > 25 || (player.to === null && goal === player.at)) return
    const routes = routesTo(goal)
    if (player.to !== null) {
      const length = edges[player.at].get(player.to)
      const back = player.along + routes.lengths.get(player.at)
      const forward = length - player.along + routes.lengths.get(player.to)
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
    if (player.to === null && !driving) player.previous = null
    if (player.to === null && player.previous === null &&
        ![...edges[player.at].keys()].some(n => dot(bearing(player.at, n), direction) > 0.35)) return
    driving = true
    planned = []
    queuedTurn = direction
    if (player.to !== null && dot(bearing(player.at, player.to), direction) < -0.86) {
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

  function drawField(ctx, backdrop) {
    ctx.save()
    ctx.drawImage(backdrop, 0, 0, BOARD_WIDTH, BOARD_HEIGHT)
    drawPellets(ctx, remaining)
    const position = location(player)
    if (!driving) drawRoute(ctx, position, player.to, planned)
    drawPatrol(ctx, location(patrol), patrol.to === null ? null : bearing(patrol.at, patrol.to), phase !== 'ready')
    ctx.restore()
  }

  function draw(ctx, backdrop) {
    drawField(ctx, backdrop)
    drawAvatar(ctx, ...location(player), 15)
  }

  reset()
  return {
    reset, start, step, target, steer, draw, drawField, drawBackdrop, drawAvatar,
    get position() { return location(player) },
    get spawn() { return map.nodes[spawnNode] },
    get status() { return {phase, collected: map.beans.length - remaining.size, total: map.beans.length} },
  }
}
