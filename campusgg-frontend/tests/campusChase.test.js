import test from 'node:test'
import assert from 'node:assert/strict'
import { createChaseGame } from '../src/components/campus-chase/chaseGame.js'
import map from '../src/components/campus-chase/purdueMap.json' with { type: 'json' }

const distance = ([x, y], [u, v]) => Math.hypot(u - x, v - y)
const nodeAt = point => map.nodes.findIndex(node => distance(node, point) < 0.001)

// Compute pedestrian distances from the published geometry independently of
// the engine's pathfinder. Straight-line distance alone ignores campus walls.
function walkingDistances(origin) {
  const lengths = map.nodes.map(() => Infinity)
  lengths[origin] = 0
  for (let pass = 0; pass < map.nodes.length - 1; pass++) {
    let improved = false
    for (const path of map.paths) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]
        const b = path[i]
        const segment = distance(map.nodes[a], map.nodes[b])
        if (lengths[b] + segment < lengths[a]) {
          lengths[a] = lengths[b] + segment
          improved = true
        } else if (lengths[a] + segment < lengths[b]) {
          lengths[b] = lengths[a] + segment
          improved = true
        }
      }
    }
    if (!improved) break
  }
  return lengths
}

const fromPatrol = walkingDistances(map.enemySpawn)

function travel(game, point) {
  game.target(...point)
  for (let frame = 0; frame < 500; frame++) {
    const [x, y] = game.position
    game.step(0.032)
    if (game.status.phase !== 'active' || (game.position[0] === x && game.position[1] === y)) return
  }
  assert.fail('The runner did not reach the selected destination')
}

test('random starts span connected sidewalks with visual clearance and four seconds of walking clearance', () => {
  const observed = new Set()
  const divisions = 2 * map.nodes.length
  for (let i = 0; i <= divisions; i++) {
    const sample = Math.min(i / divisions, 1 - Number.EPSILON)
    const game = createChaseGame(0, () => sample)
    const node = nodeAt(game.spawn)
    assert.notEqual(node, -1)
    assert.deepEqual(game.position, game.spawn)
    assert.ok(game.spawn[1] >= 82 && game.spawn[1] <= 305, 'spawn stays clear of the mobile HUD')
    assert.ok(Number.isFinite(fromPatrol[node]))
    assert.ok(fromPatrol[node] >= 4 * 44 + 7.4)
    assert.ok(distance(game.spawn, map.nodes[map.enemySpawn]) >= 85)
    assert.ok(!map.beans.includes(node))
    assert.notEqual(node, map.home)
    observed.add(node)
  }
  assert.ok(observed.size > 1)
  for (const goal of [...map.beans, map.home]) assert.ok(Number.isFinite(fromPatrol[goal]))
})

test('input during entry cannot launch or queue movement; the patrol chases an idle runner on landing', () => {
  const game = createChaseGame(1, () => 0.5)
  game.target(...map.nodes[map.beans[0]])
  game.steer('R')
  for (let i = 0; i < 240; i++) game.step(0.04)
  assert.deepEqual(game.status, {phase: 'ready', collected: 0, total: 14})
  assert.deepEqual(game.position, game.spawn)
  game.start()
  assert.equal(game.status.phase, 'active')

  // With the runner still, the patrol follows a shortest path at 44 units/s.
  // Any landing grace period, input gate or restarted clock delays capture.
  const expected = (fromPatrol[nodeAt(game.spawn)] - 7.4) / 44
  const tick = 0.01
  let elapsed = 0
  while (elapsed < expected + 0.1 && game.status.phase === 'active') {
    game.start()
    game.step(tick)
    elapsed += tick
  }
  assert.equal(game.status.phase, 'lost')
  assert.ok(Math.abs(elapsed - expected) <= tick + 1e-6, `Captured in ${elapsed}s; expected ${expected}s`)
  assert.deepEqual(game.position, game.spawn)
  game.start()
  assert.equal(game.status.phase, 'lost')
})

test('retry chooses a fresh start, resets progress, and starts chasing before the next movement input', () => {
  const game = createChaseGame(2, () => 0)
  const first = game.spawn
  game.start()
  const closest = map.beans.reduce((a, b) =>
    distance(first, map.nodes[a]) <= distance(first, map.nodes[b]) ? a : b)
  travel(game, map.nodes[closest])
  assert.ok(game.status.collected > 0)
  game.reset()
  assert.notDeepEqual(game.spawn, first)
  assert.deepEqual(game.status, {phase: 'ready', collected: 0, total: 14})
  assert.deepEqual(game.position, game.spawn)
  game.start()
  assert.equal(game.status.phase, 'active')
  for (let i = 0; i < 600; i++) game.step(0.04)
  assert.equal(game.status.phase, 'lost')
})

test('the outdoor loops allow every pellet to be collected and the tower reached while pursued', () => {
  const game = createChaseGame(1, () => 0.5)
  game.start()
  const circuit = [[347.4, 49.6], [173.1, 303.8], [167.6, 58.3], [393.1, 268.1], [250.7, 287.4]]
  for (const waypoint of circuit) travel(game, waypoint)
  assert.deepEqual(game.status, {phase: 'active', collected: 14, total: 14})
  travel(game, [206, 243.2])
  assert.equal(game.status.phase, 'won')
})
