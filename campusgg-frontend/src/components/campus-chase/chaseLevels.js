import map from './purdueMap.json' with { type: 'json' }

// These indices select surveyed sidewalk polylines in the shared north-up map.
// Each addition opens a complete circuit, so the runner can always turn back
// around the block, even when a patrol approaches from the other direction.
const towerWalks = [1, 2, 6, 7, 11, 12, 15, 16, 19, 20, 21, 22, 23, 24, 25, 26, 29, 30, 31, 33]
const fountainWalks = [4, 5, 10, 13, 14, 17, 18, 28, 36]
const towerDots = [23, 35, 71, 6, 88, 41, 95]
const fountainDots = [...towerDots, 34, 50, 44]

export const chaseLevels = [
  {
    paths: towerWalks.map(id => map.paths[id]),
    beans: towerDots,
    enemySpawns: [54],
    home: map.home,
  },
  {
    paths: [...towerWalks, ...fountainWalks].map(id => map.paths[id]),
    beans: fountainDots,
    enemySpawns: [map.enemySpawn, 42],
    home: map.home,
  },
  {
    paths: map.paths,
    beans: [...fountainDots, 4, 22, 98, 89],
    enemySpawns: [map.enemySpawn, 42, 87],
    home: map.home,
  },
]
