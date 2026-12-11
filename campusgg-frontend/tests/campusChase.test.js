import test from 'node:test'
import assert from 'node:assert/strict'
import { createChaseGame } from '../src/components/campus-chase/chaseGame.js'
import { chaseLevels } from '../src/components/campus-chase/chaseLevels.js'
import map from '../src/components/campus-chase/purdueMap.json' with { type: 'json' }

const distance = ([x, y], [u, v]) => Math.hypot(u - x, v - y)
const nodeAt = point => map.nodes.findIndex(node => distance(node, point) < 0.001)

// Clicks on campus intersections during one uninterrupted run with a fixed spawn sample.
const circuits = [
  [41, 88, 71, 39],
  [44, 71, 16, 39, 49],
  [41, 71, 98, 16, 5, 22, 6],
]

// Compute pedestrian distances independently of the engine's route selection.
function walkingDistances(level, origin) {
  const lengths = map.nodes.map(() => Infinity)
  lengths[origin] = 0
  for (let pass = 0; pass < map.nodes.length - 1; pass++) {
    let improved = false
    for (const path of level.paths) {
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

function clickAndWalk(game, node) {
  game.target(...map.nodes[node])
  for (let frame = 0; frame < 500; frame++) {
    const [x, y] = game.position
    game.step(0.032)
    if (game.status.phase !== 'active' || (game.position[0] === x && game.position[1] === y)) return
  }
  assert.fail('The runner did not reach the selected destination')
}

function clearLevel(game, index) {
  const level = chaseLevels[index]
  game.start()
  for (const node of circuits[index]) clickAndWalk(game, node)
  assert.deepEqual(game.status, {phase: 'active', level: index + 1, collected: level.beans.length, total: level.beans.length})
  clickAndWalk(game, level.home)
  assert.deepEqual(game.position, map.nodes[level.home])
  assert.equal(game.status.phase, index === 2 ? 'won' : 'cleared')
}

function enterLevel(index, random = () => 0.5) {
  const game = createChaseGame(index, random)
  for (let i = 0; i < index; i++) {
    clearLevel(game, i)
    game.nextLevel()
  }
  return game
}

test('each level adds connected campus routes, circuits and one patrol', () => {
  assert.equal(chaseLevels.length, 3)
  let previous = new Set()
  let previousCircuits = 0
  for (const [i, level] of chaseLevels.entries()) {
    const edges = new Set()
    const nodes = new Set(level.paths.flat())
    for (const path of level.paths) {
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1], b = path[j]
        edges.add(`${Math.min(a, b)}-${Math.max(a, b)}`)
      }
    }
    for (const edge of previous) assert.ok(edges.has(edge))
    assert.ok(edges.size > previous.size)
    const circuits = edges.size - nodes.size + 1
    assert.ok(circuits > previousCircuits)
    const walk = walkingDistances(level, level.home)
    for (const n of [...nodes, ...level.beans, ...level.enemySpawns]) assert.ok(Number.isFinite(walk[n]))
    assert.equal(level.enemySpawns.length, i + 1)
    assert.equal(new Set(level.enemySpawns).size, i + 1)
    previous = edges
    previousCircuits = circuits
  }
})

test('random starts give visual and four seconds of walking clearance from every patrol on the active map', () => {
  for (const [index, level] of chaseLevels.entries()) {
    let sample = 0.5
    const game = enterLevel(index, () => sample)
    const walks = level.enemySpawns.map(start => walkingDistances(level, start))
    const observed = new Set()
    const divisions = 2 * map.nodes.length
    for (let i = 0; i <= divisions; i++) {
      sample = Math.min(i / divisions, 1 - Number.EPSILON)
      game.reset()
      const node = nodeAt(game.spawn)
      assert.notEqual(node, -1)
      assert.deepEqual(game.position, game.spawn)
      assert.ok(game.spawn[1] >= 82 && game.spawn[1] <= 305)
      assert.ok(!level.beans.includes(node))
      assert.notEqual(node, level.home)
      for (const [bot, start] of level.enemySpawns.entries()) {
        assert.ok(Number.isFinite(walks[bot][node]) && walks[bot][node] >= 4 * 44 + 7.4)
        assert.ok(distance(game.spawn, map.nodes[start]) >= 85)
      }
      observed.add(node)
    }
    assert.ok(observed.size > 1)
  }
})

test('each patrol can catch an idle runner, starting immediately on landing', () => {
  const tick = 0.01
  for (const [index, level] of chaseLevels.entries()) {
    let sample = 0.5
    const game = enterLevel(index, () => sample)
    const walks = level.enemySpawns.map(id => walkingDistances(level, id))
    const caughtBy = new Set()
    for (let i = 0; i <= 2 * map.nodes.length && caughtBy.size < walks.length; i++) {
      sample = Math.min(i / (2 * map.nodes.length), 1 - Number.EPSILON)
      game.reset()
      const spawn = game.spawn
      const node = nodeAt(spawn)
      const arrivals = walks.map((walk, bot) => (walk[node] - 7.4) / (44 * [1, 0.93, 0.87][bot]))
      const expected = Math.min(...arrivals)
      const closestBot = arrivals.indexOf(expected)
      if (caughtBy.has(closestBot)) continue
      game.target(...map.nodes[level.beans[0]])
      game.steer('R')
      game.step(0.08)
      game.nextLevel()
      assert.equal(game.status.phase, 'ready')
      assert.equal(game.status.level, index + 1)
      game.start()
      let elapsed = 0
      while (elapsed < expected + 0.1 && game.status.phase === 'active') {
        game.start()
        game.step(tick)
        elapsed += tick
      }
      assert.equal(game.status.phase, 'lost')
      assert.ok(Math.abs(elapsed - expected) <= tick + 1e-6)
      assert.deepEqual(game.position, spawn)
      caughtBy.add(closestBot)
    }
    assert.equal(caughtBy.size, level.enemySpawns.length)
  }
})

test('being caught mid-level preserves the level and retry restores the dots with a new landing', () => {
  for (const [index, level] of chaseLevels.entries()) {
    const game = enterLevel(index)
    const spawn = game.spawn
    game.start()
    clickAndWalk(game, circuits[index][0])
    assert.ok(game.status.collected > 0)
    for (let frame = 0; frame < 500 && game.status.phase === 'active'; frame++) game.step(0.08)
    assert.equal(game.status.phase, 'lost')
    game.nextLevel()
    game.start()
    assert.equal(game.status.phase, 'lost')
    game.reset()
    assert.notDeepEqual(game.spawn, spawn)
    assert.deepEqual(game.status, {phase: 'ready', level: index + 1, collected: 0, total: level.beans.length})
  }
})

test('one run wins only after three collections and tower returns, then replay starts a new campaign', () => {
  const game = createChaseGame(0, () => 0.5)
  for (const [i, level] of chaseLevels.entries()) {
    assert.deepEqual(game.status, {phase: 'ready', level: i + 1, collected: 0, total: level.beans.length})
    clearLevel(game, i)
    game.start()
    game.step(0.08)
    assert.deepEqual(game.position, map.nodes[level.home])
    game.nextLevel()
  }
  assert.equal(game.status.phase, 'won')
  game.reset()
  assert.deepEqual(game.status, {phase: 'ready', level: 1, collected: 0, total: chaseLevels[0].beans.length})
})
