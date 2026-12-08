/**
 * Shared demo content for the CampusGG seed.
 *
 * Canonical game names for lobbies and gaming profiles are Dota 2 and
 * Overwatch 2. Forum channels use their own canonical names: Dota and OW2.
 *
 * All viewer-specific content lives under demoViewer and is only written when
 * DEMO_VIEWER_EMAIL is set. The runner never hardcodes a personal address.
 */

const canonicalGames = [
  'CS2',
  'Valorant',
  'League of Legends',
  'Dota 2',
  'Overwatch 2',
  'Rocket League',
  'It Takes Two',
]

const canonicalRoles = {
  CS2: ['IGL', 'Entry', 'AWPer', 'Lurker', 'Support'],
  Valorant: ['Duelist', 'Initiator', 'Controller', 'Sentinel'],
  'League of Legends': ['Top', 'Jungle', 'Mid', 'ADC', 'Support'],
  'Dota 2': ['Carry', 'Mid', 'Offlane', 'Soft Support', 'Hard Support'],
  'Overwatch 2': ['Tank', 'Damage', 'Support'],
  'Rocket League': [],
  'It Takes Two': [],
}

const gameAliases = {
  CS2: ['cs2', 'csgo', 'cs:go', 'counter-strike 2', 'counter strike 2'],
  Valorant: ['valorant', 'val'],
  'League of Legends': ['league of legends', 'league', 'lol'],
  'Dota 2': ['dota 2', 'dota', 'dota2'],
  'Overwatch 2': ['overwatch 2', 'overwatch', 'overwatch2', 'ow2', 'ow'],
  'Rocket League': ['rocket league', 'rocketleague', 'rl'],
  'It Takes Two': ['it takes two', 'itt'],
}

const forumChannels = [
  { id: 'valorant', name: 'Valorant', aliases: ['valorant'] },
  {
    id: 'counter-strike-2',
    name: 'CS2',
    aliases: ['cs2', 'counter-strike 2', 'counter strike 2'],
  },
  { id: 'minecraft', name: 'Minecraft', aliases: ['minecraft'] },
  {
    id: 'league-of-legends',
    name: 'League of Legends',
    aliases: ['league of legends', 'lol'],
  },
  { id: 'dota', name: 'Dota', aliases: ['dota', 'dota 2', 'dota2'] },
  {
    id: 'overwatch-2',
    name: 'OW2',
    aliases: ['ow2', 'overwatch 2'],
  },
  {
    id: 'rocket-league',
    name: 'Rocket League',
    aliases: ['rocket league'],
  },
  { id: 'it-takes-two', name: 'It Takes Two', aliases: ['it takes two'] },
]

const forumChannelByGame = {
  CS2: 'counter-strike-2',
  Valorant: 'valorant',
  'League of Legends': 'league-of-legends',
  Dota: 'dota',
  OW2: 'overwatch-2',
  'Rocket League': 'rocket-league',
  'It Takes Two': 'it-takes-two',
  Minecraft: 'minecraft',
}

const demoUsers = [
  {
    key: 'nova',
    username: 'demo_nova',
    displayName: 'Nova',
    bio: 'CS2 support main. I call the utility, you take the duel.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Support', 'Entry'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'riven',
    username: 'demo_riven',
    displayName: 'Riven',
    bio: 'AWPer looking for a consistent scrim five.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['AWPer'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'ember',
    username: 'demo_ember',
    displayName: 'Ember',
    bio: 'New to CS2 ranked, here for calm comms and first wins.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Support'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'atlas',
    username: 'demo_atlas',
    displayName: 'Atlas',
    bio: 'Valorant controller. I like a plan and a smoke timer.',
    profiles: [
      {
        game: 'Valorant',
        preferredRoles: ['Controller'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'moss',
    username: 'demo_moss',
    displayName: 'Moss',
    bio: 'Overwatch flex player. Chill queue, no ego.',
    profiles: [
      {
        game: 'Overwatch 2',
        preferredRoles: ['Support'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'kite',
    username: 'demo_kite',
    displayName: 'Kite',
    bio: 'Dota draft enthusiast. Supports who buy smoke.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Hard Support'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'f1',
    username: 'demo_f1',
    displayName: 'Iris',
    bio: 'Entry fragger in training.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Entry'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'f2',
    username: 'demo_f2',
    displayName: 'Kai',
    bio: 'Lurker. I show up in the weirdest places.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Lurker'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'f3',
    username: 'demo_f3',
    displayName: 'Juno',
    bio: 'AWPer with a scrim schedule and too much coffee.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['AWPer'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'f4',
    username: 'demo_f4',
    displayName: 'Lux',
    bio: 'Valorant duelist. First in, sometimes first out.',
    profiles: [
      {
        game: 'Valorant',
        preferredRoles: ['Duelist'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'f5',
    username: 'demo_f5',
    displayName: 'Pax',
    bio: 'Sentinel main. I hold the site so you can rotate.',
    profiles: [
      {
        game: 'Valorant',
        preferredRoles: ['Sentinel'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'f6',
    username: 'demo_f6',
    displayName: 'Rook',
    bio: 'Overwatch damage player. Flex when needed.',
    profiles: [
      {
        game: 'Overwatch 2',
        preferredRoles: ['Damage'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'f7',
    username: 'demo_f7',
    displayName: 'Sable',
    bio: 'Dota carry. Give me space and a stacked creep wave.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Carry'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'f8',
    username: 'demo_f8',
    displayName: 'Onyx',
    bio: 'Mid player who actually buys wards.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Mid'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'f9',
    username: 'demo_f9',
    displayName: 'Wren',
    bio: 'Offlane enjoyer. Initiates first, asks later.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Offlane'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'f10',
    username: 'demo_f10',
    displayName: 'Vale',
    bio: 'CS2 IGL. I bring the plan and the mid-round reset.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['IGL'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'l1',
    username: 'demo_l1',
    displayName: 'Yuna',
    bio: 'League mid laner. I roam after pushing, not before.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['Mid', 'Top'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'l2',
    username: 'demo_l2',
    displayName: 'Cato',
    bio: 'Jungle main. I path toward the lane that actually has priority.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['Jungle'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'l3',
    username: 'demo_l3',
    displayName: 'Nia',
    bio: 'League support. Wards are a lifestyle, not a suggestion.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['Support', 'ADC'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'l4',
    username: 'demo_l4',
    displayName: 'Mika',
    bio: 'League top laner. I like long trades and short comms.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['Top'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'l5',
    username: 'demo_l5',
    displayName: 'Ren',
    bio: 'League jungler. I path for the lane that wants to play.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['Jungle'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'l6',
    username: 'demo_l6',
    displayName: 'Pia',
    bio: 'League support. I keep the vision line moving.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['Support'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'd1',
    username: 'demo_d1',
    displayName: 'Rhea',
    bio: 'Dota hard support. Smoke, wards, and a calm voice.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Hard Support'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'd2',
    username: 'demo_d2',
    displayName: 'Oren',
    bio: 'Dota mid. I play the map before the map plays me.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Mid'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'd3',
    username: 'demo_d3',
    displayName: 'Tala',
    bio: 'Dota offlane. I start fights and apologize later.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Offlane'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'd4',
    username: 'demo_d4',
    displayName: 'Soren',
    bio: 'Dota soft support. I trade first and buy the first smoke.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Soft Support'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'd5',
    username: 'demo_d5',
    displayName: 'Ivo',
    bio: 'Dota carry. Give me a lane and a timing to hit.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Carry'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'd6',
    username: 'demo_d6',
    displayName: 'Nell',
    bio: 'Dota mid. I like rune timings and awkward rotations.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Mid'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'd7',
    username: 'demo_d7',
    displayName: 'Cyrus',
    bio: 'Dota offlane. I build auras and stand in front.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Offlane'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'd8',
    username: 'demo_d8',
    displayName: 'June',
    bio: 'Dota hard support. I track cooldowns so you do not have to.',
    profiles: [
      {
        game: 'Dota 2',
        preferredRoles: ['Hard Support'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'sky',
    username: 'demo_sky',
    displayName: 'Sky',
    bio: 'CS2 beginner. Learning callouts and trying not to peek first.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Support'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'ash',
    username: 'demo_ash',
    displayName: 'Ash',
    bio: 'CS2 entry player. I trade, I flash, I go first.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Entry'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'blaze',
    username: 'demo_blaze',
    displayName: 'Blaze',
    bio: 'CS2 IGL for a Premier five-stack. Defaults and mid-round calls.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['IGL'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'theo',
    username: 'demo_theo',
    displayName: 'Theo',
    bio: 'CS2 lurker. I find the timing nobody expects.',
    profiles: [
      {
        game: 'CS2',
        preferredRoles: ['Lurker'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'vera',
    username: 'demo_vera',
    displayName: 'Vera',
    bio: 'Valorant duelist. First in, comms up.',
    profiles: [
      {
        game: 'Valorant',
        preferredRoles: ['Duelist'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'cipher',
    username: 'demo_cipher',
    displayName: 'Cipher',
    bio: 'Valorant sentinel. I lock the site and watch the flank.',
    profiles: [
      {
        game: 'Valorant',
        preferredRoles: ['Sentinel'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'nyx',
    username: 'demo_nyx',
    displayName: 'Nyx',
    bio: 'Valorant initiator. I flash for the duelist, not for the highlight.',
    profiles: [
      {
        game: 'Valorant',
        preferredRoles: ['Initiator'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'emi',
    username: 'demo_emi',
    displayName: 'Emi',
    bio: 'League ADC. I farm safely and show up to the fight on time.',
    profiles: [
      {
        game: 'League of Legends',
        preferredRoles: ['ADC'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'sol',
    username: 'demo_sol',
    displayName: 'Sol',
    bio: 'OW2 support. Chill flex queue, no ego.',
    profiles: [
      {
        game: 'Overwatch 2',
        preferredRoles: ['Support'],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'brin',
    username: 'demo_brin',
    displayName: 'Brin',
    bio: 'OW2 tank. I call the engage and track ult economy.',
    profiles: [
      {
        game: 'Overwatch 2',
        preferredRoles: ['Tank'],
        experienceLevel: 'Advanced',
      },
    ],
  },
  {
    key: 'tove',
    username: 'demo_tove',
    displayName: 'Tove',
    bio: 'OW2 damage. I play the off-angle and peel for support.',
    profiles: [
      {
        game: 'Overwatch 2',
        preferredRoles: ['Damage'],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'ace',
    username: 'demo_ace',
    displayName: 'Ace',
    bio: "Rocket League doubles. I rotate back post and don't double commit.",
    profiles: [
      {
        game: 'Rocket League',
        preferredRoles: [],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'rio',
    username: 'demo_rio',
    displayName: 'Rio',
    bio: 'Rocket League 3v3. Casual queue, clean kickoffs.',
    profiles: [
      {
        game: 'Rocket League',
        preferredRoles: [],
        experienceLevel: 'Beginner',
      },
    ],
  },
  {
    key: 'kit',
    username: 'demo_kit',
    displayName: 'Kit',
    bio: 'Rocket League aerial practice. Workshop maps and free play.',
    profiles: [
      {
        game: 'Rocket League',
        preferredRoles: [],
        experienceLevel: 'Intermediate',
      },
    ],
  },
  {
    key: 'mae',
    username: 'demo_mae',
    displayName: 'Mae',
    bio: 'It Takes Two co-op. Looking for a patient second player.',
    profiles: [
      {
        game: 'It Takes Two',
        preferredRoles: [],
        experienceLevel: 'Beginner',
      },
    ],
  },
]

const demoLobbies = [
  {
    key: 'cs2-late-night',
    host: 'nova',
    name: 'Late Night CS2 Queue',
    subtitle: 'Support wanted for a five-stack',
    details:
      'Two more for Premier. Calm comms, default setups, no tilt after a bad half.',
    tags: ['LFG'],
    game: 'CS2',
    skillLevel: 'Intermediate',
    neededRoles: ['Support', 'Entry'],
    participantLimit: 5,
    ageMinutes: 30,
    members: ['f1', 'f2', 'f10'],
    messages: [
      {
        key: 'm1',
        sender: 'nova',
        minutesAgo: 12,
        content:
          "Two more for Premier. We're running default setups, calm comms.",
      },
      {
        key: 'm2',
        sender: 'f10',
        minutesAgo: 9,
        content: 'I can call mid-round if nobody else wants it.',
      },
      {
        key: 'm3',
        sender: 'f1',
        minutesAgo: 6,
        content: "I'll entry after the flash, just tell me when.",
      },
    ],
  },
  {
    key: 'cs2-scrims',
    host: 'riven',
    name: 'Purdue CS2 Scrims',
    subtitle: 'Advanced scrim block, Tuesday nights',
    details:
      'Looking for a support player who can trade and call utility. We review one demo after each block.',
    tags: ['Strategy', 'Tournaments'],
    game: 'CS2',
    skillLevel: 'Advanced',
    neededRoles: ['IGL', 'AWPer'],
    participantLimit: 5,
    ageMinutes: 180,
    members: ['f3'],
    messages: [
      {
        key: 'm1',
        sender: 'riven',
        minutesAgo: 14,
        content:
          'Scrim block at 8. Looking for a support who can trade and call utility.',
      },
      {
        key: 'm2',
        sender: 'f3',
        minutesAgo: 8,
        content: 'I can bring the demo review after.',
      },
    ],
  },
  {
    key: 'cs2-first-win',
    host: 'ember',
    name: 'First Win of the Day',
    subtitle: 'Low-pressure CS2 ranked',
    details:
      'Newer players welcome. We warm up together and stop after two losses. Mic optional.',
    tags: ['LFG'],
    game: 'CS2',
    skillLevel: 'Intermediate',
    neededRoles: ['IGL', 'AWPer'],
    participantLimit: 5,
    ageMinutes: 1440,
    members: ['sky', 'ash'],
    messages: [
      {
        key: 'm1',
        sender: 'ember',
        minutesAgo: 11,
        content:
          'Low-pressure ranked. We warm up, play two, and stop if it gets tilty.',
      },
      {
        key: 'm2',
        sender: 'sky',
        minutesAgo: 7,
        content: 'First week of ranked, happy to learn.',
      },
      {
        key: 'm3',
        sender: 'ash',
        minutesAgo: 4,
        content: "I'll take the entry if someone calls the flash.",
      },
    ],
  },
  {
    key: 'cs2-premier',
    host: 'blaze',
    name: 'Premier Five Stack',
    subtitle: 'Lurker and IGL wanted for Premier',
    details:
      'We run default setups, one mid-round reset, and a short review after the match. Bring a microphone.',
    tags: ['Strategy', 'LFG'],
    game: 'CS2',
    skillLevel: 'Beginner',
    neededRoles: ['Lurker', 'IGL'],
    participantLimit: 5,
    ageMinutes: 2400,
    members: ['theo'],
    messages: [
      {
        key: 'm1',
        sender: 'blaze',
        minutesAgo: 13,
        content: 'Premier five-stack. We need a lurker and an IGL.',
      },
      {
        key: 'm2',
        sender: 'theo',
        minutesAgo: 5,
        content: 'I lurk. I show up in the weirdest places.',
      },
    ],
  },
  {
    key: 'val-ranked',
    host: 'atlas',
    name: 'Ranked Five Grind',
    subtitle: 'Controller main looking for a duelist',
    details:
      'Gold/Plat Valorant. We queue together, review one round, and requeue.',
    tags: ['LFG', 'Meta Analysis'],
    game: 'Valorant',
    skillLevel: 'Intermediate',
    neededRoles: ['Controller', 'Duelist'],
    participantLimit: 5,
    ageMinutes: 30,
    members: ['f4', 'vera'],
    messages: [
      {
        key: 'm1',
        sender: 'atlas',
        minutesAgo: 10,
        content: "Ranked grind. I'll smoke, you take the first duel.",
      },
      {
        key: 'm2',
        sender: 'f4',
        minutesAgo: 7,
        content: "Duelist ready. Let's queue after warmup.",
      },
      {
        key: 'm3',
        sender: 'vera',
        minutesAgo: 3,
        content: 'I can fill duelist if we need one more.',
      },
    ],
  },
  {
    key: 'val-site-lock',
    host: 'cipher',
    name: 'Sentinel Site Lock',
    subtitle: 'Structured site holds and rotations',
    details:
      'We hold, rotate together, and do not overextend for a highlight. Sentinel and duelist especially welcome.',
    tags: ['Strategy'],
    game: 'Valorant',
    skillLevel: 'Intermediate',
    neededRoles: ['Sentinel', 'Duelist'],
    participantLimit: 5,
    ageMinutes: 1200,
    members: ['f5', 'd5'],
    messages: [
      {
        key: 'm1',
        sender: 'cipher',
        minutesAgo: 12,
        content:
          "Site lock setup. We hold, rotate together, and don't overextend.",
      },
      {
        key: 'm2',
        sender: 'f5',
        minutesAgo: 8,
        content: "Sentinel main. I'll watch the flank.",
      },
      {
        key: 'm3',
        sender: 'd5',
        minutesAgo: 5,
        content: 'Trying Valorant this week. Point me at the site.',
      },
    ],
  },
  {
    key: 'val-aim-lab',
    host: 'd6',
    name: 'Aim Lab Warmup',
    subtitle: 'Warmup then one unrated',
    details:
      'Aim lab for ten minutes, one unrated, and a short debrief. No pressure and no rank talk.',
    tags: ['LFG'],
    game: 'Valorant',
    skillLevel: 'Beginner',
    neededRoles: ['Sentinel', 'Duelist'],
    participantLimit: 5,
    ageMinutes: 2400,
    members: ['nyx'],
    messages: [
      {
        key: 'm1',
        sender: 'd6',
        minutesAgo: 11,
        content: 'Aim lab warmup then one unrated. No pressure.',
      },
      {
        key: 'm2',
        sender: 'nyx',
        minutesAgo: 6,
        content: "I'll bring the flashes.",
      },
    ],
  },
  {
    key: 'val-unrated',
    host: 'd7',
    name: 'Unrated Chill Queue',
    subtitle: 'Comfort picks, no rank pressure',
    details:
      'Unrated only. We play comfort picks, call it a night after two games, and keep comms kind.',
    tags: ['LFG'],
    game: 'Valorant',
    skillLevel: 'Advanced',
    neededRoles: ['Sentinel', 'Duelist'],
    participantLimit: 5,
    ageMinutes: 1800,
    members: ['d8'],
    messages: [
      {
        key: 'm1',
        sender: 'd7',
        minutesAgo: 9,
        content:
          'Unrated chill queue. We play comfort picks and call it a night.',
      },
      {
        key: 'm2',
        sender: 'd8',
        minutesAgo: 4,
        content: "I'll fill sentinel.",
      },
    ],
  },
  {
    key: 'lol-flex',
    host: 'l1',
    name: 'League Flex Five',
    subtitle: 'Jungle and support for a full queue',
    details:
      'Purdue flex queue. We draft around comfort picks, call one objective at a time, and stop after two losses.',
    tags: ['LFG', 'Strategy'],
    game: 'League of Legends',
    skillLevel: 'Intermediate',
    neededRoles: ['Mid', 'Support'],
    participantLimit: 5,
    ageMinutes: 30,
    members: ['l6', 'emi'],
    messages: [
      {
        key: 'm1',
        sender: 'l1',
        minutesAgo: 12,
        content:
          'Flex five. We draft around comfort picks and call one objective at a time.',
      },
      {
        key: 'm2',
        sender: 'l6',
        minutesAgo: 8,
        content: "Support ready. I'll keep vision moving.",
      },
      {
        key: 'm3',
        sender: 'emi',
        minutesAgo: 4,
        content: 'ADC here. I can play safe or scale.',
      },
    ],
  },
  {
    key: 'lol-clash',
    host: 'l2',
    name: 'Clash Practice Block',
    subtitle: 'Top and ADC wanted for Tuesday Clash',
    details:
      'Advanced lobby. We run one draft, one game, and a short review. Bring a champion pool you can blind pick.',
    tags: ['Strategy', 'Tournaments'],
    game: 'League of Legends',
    skillLevel: 'Advanced',
    neededRoles: ['Top', 'ADC'],
    participantLimit: 5,
    ageMinutes: 1200,
    members: ['l4'],
    messages: [
      {
        key: 'm1',
        sender: 'l2',
        minutesAgo: 13,
        content:
          'Clash practice block. We run one draft, one game, and a short review.',
      },
      {
        key: 'm2',
        sender: 'l4',
        minutesAgo: 7,
        content: 'Top laner. I can blind pick if needed.',
      },
    ],
  },
  {
    key: 'lol-academy',
    host: 'l3',
    name: 'Mid Lane Academy',
    subtitle: 'Mid and jungle wanted for a learning stack',
    details:
      'Purdue learning queue. We review one lane matchup, play a flex game, and keep comms kind.',
    tags: ['LFG', 'Strategy'],
    game: 'League of Legends',
    skillLevel: 'Beginner',
    neededRoles: ['Support', 'ADC'],
    participantLimit: 5,
    ageMinutes: 2400,
    members: ['l5'],
    messages: [
      {
        key: 'm1',
        sender: 'l3',
        minutesAgo: 10,
        content:
          'Learning stack. We review one lane matchup and keep comms kind.',
      },
      {
        key: 'm2',
        sender: 'l5',
        minutesAgo: 5,
        content:
          "Jungle main. I'll path toward the lane that wants to play.",
      },
    ],
  },
  {
    key: 'dota-draft',
    host: 'kite',
    name: 'Dota Draft Lab',
    subtitle: 'Theorycrafting plus a real match',
    details:
      'We draft on paper, argue for ten minutes, then queue. Hard support especially welcome.',
    tags: ['Strategy', 'Meta Analysis'],
    game: 'Dota 2',
    skillLevel: 'Advanced',
    neededRoles: ['Hard Support'],
    participantLimit: 5,
    ageMinutes: 120,
    members: ['d1', 'd2'],
    messages: [
      {
        key: 'm1',
        sender: 'kite',
        minutesAgo: 12,
        content:
          'Draft Lab. We draft on paper, argue for ten minutes, then queue.',
      },
      {
        key: 'm2',
        sender: 'd1',
        minutesAgo: 7,
        content: "Hard support. I'll buy the first smoke.",
      },
      {
        key: 'm3',
        sender: 'd2',
        minutesAgo: 3,
        content: "Mid. I'll take the rune timings.",
      },
    ],
  },
  {
    key: 'dota-farm',
    host: 'd3',
    name: 'Carry Farm Off',
    subtitle: 'Carry practice, five slots',
    details:
      'Carry-focused practice lobby. We run farm drills and one match, then compare replay timings.',
    tags: ['LFG', 'Meta Analysis'],
    game: 'Dota 2',
    skillLevel: 'Intermediate',
    neededRoles: ['Carry', 'Mid', 'Offlane'],
    participantLimit: 5,
    ageMinutes: 1800,
    members: ['d4'],
    messages: [
      {
        key: 'm1',
        sender: 'd3',
        minutesAgo: 11,
        content:
          'Carry practice. We run farm drills and one match, then compare timings.',
      },
      {
        key: 'm2',
        sender: 'd4',
        minutesAgo: 6,
        content: "Soft support. I'll trade first and buy the first smoke.",
      },
    ],
  },
  {
    key: 'ow2-chill',
    host: 'sol',
    name: 'Flex Queue Chill',
    subtitle: 'Overwatch 2, no ego',
    details:
      'Beginner-friendly flex queue. Play your comfort pick, learn one new hero, call it a night.',
    tags: ['LFG'],
    game: 'Overwatch 2',
    skillLevel: 'Beginner',
    neededRoles: ['Support'],
    participantLimit: 5,
    ageMinutes: 60,
    members: ['moss'],
    messages: [
      {
        key: 'm1',
        sender: 'sol',
        minutesAgo: 10,
        content:
          'Chill flex queue. Play your comfort pick, learn one new hero, call it a night.',
      },
      {
        key: 'm2',
        sender: 'moss',
        minutesAgo: 5,
        content: 'Support flex. No ego here.',
      },
    ],
  },
  {
    key: 'ow2-ranked',
    host: 'brin',
    name: 'OW2 Ranked Push',
    subtitle: 'Tank and damage wanted for a ranked push',
    details:
      'Five-player ranked push. We call one target, play around ult economy, and review the first fight.',
    tags: ['LFG', 'Strategy'],
    game: 'Overwatch 2',
    skillLevel: 'Advanced',
    neededRoles: ['Tank', 'Damage'],
    participantLimit: 5,
    ageMinutes: 2400,
    members: ['f6', 'tove'],
    messages: [
      {
        key: 'm1',
        sender: 'brin',
        minutesAgo: 12,
        content:
          'Ranked push. We call one target and play around ult economy.',
      },
      {
        key: 'm2',
        sender: 'f6',
        minutesAgo: 8,
        content: "Damage ready. I'll peel for support.",
      },
      {
        key: 'm3',
        sender: 'tove',
        minutesAgo: 4,
        content: 'I can flex damage or support.',
      },
    ],
  },
  {
    key: 'rl-doubles',
    host: 'ace',
    name: 'Rocket League Doubles',
    subtitle: 'Back-post rotation partner wanted',
    details:
      'Doubles ranked. We warm up in free play, rotate back post, and review one replay.',
    tags: ['LFG'],
    game: 'Rocket League',
    skillLevel: 'Intermediate',
    neededRoles: [],
    participantLimit: 2,
    ageMinutes: 60,
    members: [],
    messages: [
      {
        key: 'm1',
        sender: 'ace',
        minutesAgo: 10,
        content:
          'Doubles ranked. Looking for a back-post rotation partner.',
      },
      {
        key: 'm2',
        sender: 'ace',
        minutesAgo: 5,
        content: "I'll warm up in free play while I wait.",
      },
    ],
  },
  {
    key: 'rl-3v3',
    host: 'rio',
    name: 'Rocket League 3v3',
    subtitle: 'Casual 3v3, clean kickoffs',
    details:
      'Casual 3v3. Clean kickoffs, no double commits, and one workshop recommendation after.',
    tags: ['LFG'],
    game: 'Rocket League',
    skillLevel: 'Beginner',
    neededRoles: [],
    participantLimit: 3,
    ageMinutes: 1200,
    members: ['kit'],
    messages: [
      {
        key: 'm1',
        sender: 'rio',
        minutesAgo: 9,
        content: '3v3 casual. Clean kickoffs, no double commits.',
      },
      {
        key: 'm2',
        sender: 'kit',
        minutesAgo: 4,
        content: "I'll take the aerial follow-up.",
      },
    ],
  },
  {
    key: 'itt-coop',
    host: 'mae',
    name: 'It Takes Two Co-op',
    subtitle: 'Patient co-op partner wanted',
    details:
      'One chapter at a time, no rushing, mic preferred. We can start from the beginning or continue.',
    tags: ['LFG'],
    game: 'It Takes Two',
    skillLevel: 'Beginner',
    neededRoles: [],
    participantLimit: 2,
    ageMinutes: 180,
    members: [],
    messages: [
      {
        key: 'm1',
        sender: 'mae',
        minutesAgo: 10,
        content: 'Co-op night. Looking for a patient second player.',
      },
      {
        key: 'm2',
        sender: 'mae',
        minutesAgo: 5,
        content: 'I have the first chapter ready whenever.',
      },
    ],
  },
]

const demoForumPosts = [
  {
    key: 'cs2-utility',
    author: 'nova',
    game: 'CS2',
    title: "What's your go-to utility lineup on Mirage?",
    content:
      "I've been running a default A execute with two smokes and a flash. Curious what other people use for mid control.",
    ageMinutes: 180,
    likedBy: ['riven', 'f1', 'f2', 'f10'],
    followedBy: ['f1', 'f2'],
    comments: [
      {
        key: 'c1',
        author: 'riven',
        content:
          'Two smokes for A, one for mid, and a flash for the entry. The mid smoke timing is the hard part.',
        ageMinutes: 150,
        likedBy: ['nova', 'f10'],
      },
      {
        key: 'c2',
        author: 'f10',
        content:
          'I like a one-way for connector instead of the second A smoke. It buys the entry a free duel.',
        ageMinutes: 120,
        likedBy: ['nova'],
      },
      {
        key: 'c3',
        author: 'f1',
        content:
          'Can someone post the actual lineups? I keep missing the window on the mid smoke.',
        ageMinutes: 90,
        likedBy: ['f2'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'cs2-premier',
    author: 'riven',
    game: 'CS2',
    title: 'Looking for a fifth for Premier this weekend',
    content:
      'We have four, need a support who can trade and call utility. Scrim block Thursday, Premier Saturday.',
    ageMinutes: 240,
    likedBy: ['nova', 'f3', 'f10'],
    followedBy: ['f3'],
    comments: [
      {
        key: 'c1',
        author: 'f3',
        content:
          'I can support if you still need one. I can trade and I actually buy utility.',
        ageMinutes: 200,
        likedBy: ['riven'],
      },
      {
        key: 'c2',
        author: 'nova',
        content:
          'If f3 takes it, I can fill entry. Just send the scrim time.',
        ageMinutes: 160,
        likedBy: ['riven', 'f3'],
      },
      {
        key: 'c3',
        author: 'f2',
        content:
          'What map pool are you practicing? I can lurk if you need a backup.',
        ageMinutes: 120,
        likedBy: [],
      },
    ],
  },
  {
    key: 'cs2-strafe',
    author: 'f1',
    game: 'CS2',
    title: 'How do you practice counter-strafing?',
    content:
      "I've been doing 10 minutes of DM before queue. Any drills that actually helped?",
    ageMinutes: 300,
    likedBy: ['nova', 'f2', 'riven'],
    followedBy: ['nova'],
    comments: [
      {
        key: 'c1',
        author: 'nova',
        content:
          'DM is fine, but aim_botz with strafe-stop shooting helped me more. Ten minutes, no spraying.',
        ageMinutes: 260,
        likedBy: ['f1'],
      },
      {
        key: 'c2',
        author: 'f2',
        content:
          'Record one clip where you die while moving. It is humbling and useful.',
        ageMinutes: 220,
        likedBy: ['f1', 'nova'],
      },
      {
        key: 'c3',
        author: 'riven',
        content:
          'Practice the first shot, not the spray. Most duels are decided before the third bullet.',
        ageMinutes: 180,
        likedBy: ['nova'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'cs2-scrim-results',
    author: 'f3',
    game: 'CS2',
    title: 'Purdue CS2 scrim results thread',
    content:
      'Post your recent scrim results and one thing you learned. Keep it useful, not just scores.',
    ageMinutes: 420,
    likedBy: ['riven', 'nova', 'f10'],
    followedBy: ['riven', 'f10'],
    comments: [
      {
        key: 'c1',
        author: 'riven',
        content:
          'We went 1-1. Learned that our mid-round default is too slow on T side.',
        ageMinutes: 380,
        likedBy: ['f3'],
      },
      {
        key: 'c2',
        author: 'f10',
        content:
          'We lost both but fixed our retake spacing. Worth more than the score.',
        ageMinutes: 340,
        likedBy: ['f3', 'riven'],
      },
      {
        key: 'c3',
        author: 'nova',
        content:
          'Our utility usage improved. Still need to call the flash before the entry, not after.',
        ageMinutes: 300,
        likedBy: ['riven'],
      },
    ],
  },
  {
    key: 'val-ascent',
    author: 'atlas',
    game: 'Valorant',
    title: 'Controller setups that actually work on Ascent',
    content:
      "I've been experimenting with early mid smokes. What's your default setup?",
    ageMinutes: 200,
    likedBy: ['f4', 'cipher', 'f5'],
    followedBy: ['f4'],
    comments: [
      {
        key: 'c1',
        author: 'f4',
        content:
          'Early mid smoke then a duelist takes tree. If we get mid, the round opens up.',
        ageMinutes: 170,
        likedBy: ['atlas'],
      },
      {
        key: 'c2',
        author: 'cipher',
        content:
          'I prefer a default with one smoke for mid and one for the site. Retakes are easier.',
        ageMinutes: 140,
        likedBy: ['atlas', 'f5'],
      },
      {
        key: 'c3',
        author: 'f5',
        content:
          'As a sentinel, I just want the mid smoke to land before I rotate. Please call it.',
        ageMinutes: 100,
        likedBy: ['f4'],
      },
    ],
  },
  {
    key: 'val-warmup',
    author: 'f4',
    game: 'Valorant',
    title: 'Duelist warmup routine?',
    content:
      "I do aim lab for 10 minutes then one DM. Looking for a routine that doesn't burn me out.",
    ageMinutes: 260,
    likedBy: ['vera', 'atlas'],
    followedBy: ['vera'],
    comments: [
      {
        key: 'c1',
        author: 'vera',
        content:
          'Ten minutes of aim lab, one DM, and then queue. Stop while you still feel good.',
        ageMinutes: 220,
        likedBy: ['f4'],
      },
      {
        key: 'c2',
        author: 'atlas',
        content:
          'I do five minutes of strafe shooting and one deathmatch. Anything longer and I overthink.',
        ageMinutes: 180,
        likedBy: ['f4', 'vera'],
      },
    ],
  },
  {
    key: 'val-bind',
    author: 'f5',
    game: 'Valorant',
    title: 'Sentinel mains, how do you hold B on Bind?',
    content:
      'I keep getting rotated on. Do you play retake or hold the site?',
    ageMinutes: 340,
    likedBy: ['cipher', 'atlas', 'f4'],
    followedBy: ['cipher'],
    comments: [
      {
        key: 'c1',
        author: 'cipher',
        content:
          'I hold with one trap and play retake from hookah. Holding alone is how you get rotated on.',
        ageMinutes: 300,
        likedBy: ['f5'],
      },
      {
        key: 'c2',
        author: 'atlas',
        content:
          'If you have a controller, ask for a smoke on the default plant. It makes the retake much easier.',
        ageMinutes: 260,
        likedBy: ['f5', 'cipher'],
      },
      {
        key: 'c3',
        author: 'f4',
        content:
          'I will trade you if you call the contact. Just do not solo peek the long angle.',
        ageMinutes: 220,
        likedBy: [],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'val-duo',
    author: 'vera',
    game: 'Valorant',
    title: 'Ranked duo partners for Gold/Plat',
    content:
      "I'm a duelist looking for a controller or sentinel to queue with. Chill comms, review one round after.",
    ageMinutes: 380,
    likedBy: ['atlas', 'f4'],
    followedBy: ['atlas'],
    comments: [
      {
        key: 'c1',
        author: 'atlas',
        content:
          'I can queue as controller. I usually play after 8 and I do not tilt.',
        ageMinutes: 340,
        likedBy: ['vera'],
      },
      {
        key: 'c2',
        author: 'f4',
        content:
          'If you need a second duelist, I can fill. Otherwise good luck finding a sentinel.',
        ageMinutes: 300,
        likedBy: [],
      },
    ],
  },
  {
    key: 'lol-flex',
    author: 'l1',
    game: 'League of Legends',
    title: 'Flex queue champion pool check',
    content:
      "What's your comfort pool for flex? I'm trying to keep mine to three picks per role.",
    ageMinutes: 220,
    likedBy: ['l6', 'l2', 'emi'],
    followedBy: ['l6'],
    comments: [
      {
        key: 'c1',
        author: 'l6',
        content:
          'Three picks is right. I keep one engage support, one enchanter, and one flex pick.',
        ageMinutes: 180,
        likedBy: ['l1'],
      },
      {
        key: 'c2',
        author: 'l2',
        content:
          'I keep two junglers and one comfort pick. If the draft is weird, I pick the comfort.',
        ageMinutes: 150,
        likedBy: ['l1', 'emi'],
      },
      {
        key: 'c3',
        author: 'emi',
        content:
          'ADC pool is three: one safe scaler, one lane bully, one utility pick.',
        ageMinutes: 120,
        likedBy: ['l1'],
      },
    ],
  },
  {
    key: 'lol-clash',
    author: 'l2',
    game: 'League of Legends',
    title: 'Clash team looking for a top laner',
    content:
      'We have jungle, mid, ADC, and support. Need a top laner who can blind pick and play weakside.',
    ageMinutes: 280,
    likedBy: ['l4', 'l1'],
    followedBy: ['l4'],
    comments: [
      {
        key: 'c1',
        author: 'l4',
        content:
          'I can blind pick and play weakside. I am free Tuesday after 7.',
        ageMinutes: 240,
        likedBy: ['l2'],
      },
      {
        key: 'c2',
        author: 'l1',
        content:
          'If l4 takes it, we have a full Clash roster. Let us run one draft this week.',
        ageMinutes: 200,
        likedBy: ['l2', 'l4'],
      },
    ],
  },
  {
    key: 'lol-review',
    author: 'l3',
    game: 'League of Legends',
    title: 'How to review your own lane phase',
    content:
      "I've started rewatching the first 10 minutes at 2x. What do you look for?",
    ageMinutes: 360,
    likedBy: ['l5', 'l1', 'l4'],
    followedBy: ['l5'],
    comments: [
      {
        key: 'c1',
        author: 'l5',
        content:
          'I look at the first three waves and whether I matched the jungle path. That usually explains the lane.',
        ageMinutes: 320,
        likedBy: ['l3'],
      },
      {
        key: 'c2',
        author: 'l1',
        content:
          'Check your recall timing. A bad recall loses more CS than a missed trade.',
        ageMinutes: 280,
        likedBy: ['l3', 'l5'],
      },
      {
        key: 'c3',
        author: 'l4',
        content:
          'Pause at every death and ask what information you had. Do not just watch the fight.',
        ageMinutes: 240,
        likedBy: ['l3'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'dota-medusa',
    author: 'kite',
    game: 'Dota',
    title: 'Draft Lab: what do you pick into Medusa?',
    content:
      "We spent ten minutes on this last night and still argued. What's your answer?",
    ageMinutes: 240,
    likedBy: ['d1', 'd2', 'f7'],
    followedBy: ['d1', 'd2'],
    comments: [
      {
        key: 'c1',
        author: 'd1',
        content:
          'I like an early tempo draft with a support who can kite her first timing. Do not let it go late.',
        ageMinutes: 200,
        likedBy: ['kite'],
      },
      {
        key: 'c2',
        author: 'd2',
        content:
          'Pick a mid who can push the wave and rotate. Medusa hates playing from behind.',
        ageMinutes: 160,
        likedBy: ['kite', 'd1'],
      },
      {
        key: 'c3',
        author: 'f7',
        content:
          'As a carry, I want a support with a save. Otherwise she just runs at me.',
        ageMinutes: 120,
        likedBy: ['kite'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'dota-support-items',
    author: 'd1',
    game: 'Dota',
    title: 'Support item timings this patch',
    content:
      'When are you buying shard vs glimmer? I feel like my timings drift every game.',
    ageMinutes: 300,
    likedBy: ['kite', 'd4'],
    followedBy: ['kite'],
    comments: [
      {
        key: 'c1',
        author: 'kite',
        content:
          'I buy glimmer first if we need a save, shard first if we need to break a channel. Do not default to one.',
        ageMinutes: 260,
        likedBy: ['d1'],
      },
      {
        key: 'c2',
        author: 'd4',
        content:
          'I look at the enemy draft at minute zero and write down my first two items. It keeps me honest.',
        ageMinutes: 220,
        likedBy: ['d1', 'kite'],
      },
    ],
  },
  {
    key: 'dota-farm',
    author: 'f7',
    game: 'Dota',
    title: 'Carry farm patterns after the 10-minute mark',
    content:
      'I keep falling off after the laning stage. How do you keep your GPM up without stealing safe farm?',
    ageMinutes: 360,
    likedBy: ['d2', 'd3', 'd5'],
    followedBy: ['d2'],
    comments: [
      {
        key: 'c1',
        author: 'd2',
        content:
          'Push the wave before you rotate. If you leave a wave, you are donating gold to the enemy.',
        ageMinutes: 320,
        likedBy: ['f7'],
      },
      {
        key: 'c2',
        author: 'd3',
        content:
          'Take the dangerous farm when you have a timing. Your support should not be the only one showing.',
        ageMinutes: 280,
        likedBy: ['f7', 'd2'],
      },
      {
        key: 'c3',
        author: 'd5',
        content:
          'Watch the enemy support rotations. If they leave, that is your window to take the jungle.',
        ageMinutes: 240,
        likedBy: ['f7'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'ow2-hero-pool',
    author: 'moss',
    game: 'OW2',
    title: 'Flex queue hero pool for beginners',
    content:
      "I'm trying to keep one main and one flex per role. What's a good starting pool?",
    ageMinutes: 260,
    likedBy: ['f6', 'sol'],
    followedBy: ['f6'],
    comments: [
      {
        key: 'c1',
        author: 'f6',
        content:
          'Pick one comfort hero and one that covers a weakness. Do not learn five at once.',
        ageMinutes: 220,
        likedBy: ['moss'],
      },
      {
        key: 'c2',
        author: 'sol',
        content:
          'For support, I would start with one main healer and one utility pick. It keeps flex queue simple.',
        ageMinutes: 180,
        likedBy: ['moss', 'f6'],
      },
    ],
  },
  {
    key: 'ow2-support-duo',
    author: 'sol',
    game: 'OW2',
    title: 'Support duo synergy tier list',
    content:
      "Which support pairs feel best in ranked right now? I've been enjoying the aggressive ones.",
    ageMinutes: 340,
    likedBy: ['moss', 'tove'],
    followedBy: ['moss'],
    comments: [
      {
        key: 'c1',
        author: 'moss',
        content:
          'I like one aggressive and one steady support. Two aggressive supports can work, but comms have to be clean.',
        ageMinutes: 300,
        likedBy: ['sol'],
      },
      {
        key: 'c2',
        author: 'tove',
        content:
          'As damage, I love a support duo that calls the engage. It makes my target choice easy.',
        ageMinutes: 260,
        likedBy: ['sol', 'moss'],
      },
    ],
  },
  {
    key: 'ow2-dive-calls',
    author: 'f6',
    game: 'OW2',
    title: 'How do you call dives without tilting?',
    content:
      'I want to call engages without turning the comms into an argument. Any phrases that work?',
    ageMinutes: 420,
    likedBy: ['brin', 'moss', 'sol'],
    followedBy: ['brin'],
    comments: [
      {
        key: 'c1',
        author: 'brin',
        content:
          'Call the target and the countdown. "Three, two, one, dive the support" is better than "go".',
        ageMinutes: 380,
        likedBy: ['f6'],
      },
      {
        key: 'c2',
        author: 'moss',
        content:
          'If it fails, call the reset. "Back off, regroup" prevents more tilt than a post-fight lecture.',
        ageMinutes: 340,
        likedBy: ['f6', 'brin'],
      },
      {
        key: 'c3',
        author: 'sol',
        content:
          'Use the same call every time. Consistency matters more than the perfect phrase.',
        ageMinutes: 300,
        likedBy: ['f6'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'rl-rotation',
    author: 'ace',
    game: 'Rocket League',
    title: 'Doubles rotation basics',
    content:
      "Back post, front post, and when to challenge. What's the rule you actually use?",
    ageMinutes: 280,
    likedBy: ['rio', 'kit'],
    followedBy: ['kit'],
    comments: [
      {
        key: 'c1',
        author: 'rio',
        content:
          'If my teammate is on the ball, I go back post. If I am on the ball, I trust them to rotate.',
        ageMinutes: 240,
        likedBy: ['ace'],
      },
      {
        key: 'c2',
        author: 'kit',
        content:
          'Do not challenge as the last man unless you can win it cleanly. A bad challenge is a free goal.',
        ageMinutes: 200,
        likedBy: ['ace', 'rio'],
      },
    ],
  },
  {
    key: 'rl-kickoff',
    author: 'rio',
    game: 'Rocket League',
    title: '3v3 kickoff setups',
    content:
      "We keep losing the first touch. What's your kickoff assignment?",
    ageMinutes: 360,
    likedBy: ['kit', 'ace'],
    followedBy: ['kit'],
    comments: [
      {
        key: 'c1',
        author: 'kit',
        content:
          'One goes for the ball, one cheats, one stays back. Decide before the countdown, not during it.',
        ageMinutes: 320,
        likedBy: ['rio'],
      },
      {
        key: 'c2',
        author: 'ace',
        content:
          'If the cheat player is not ready, the back player should not commit. Reset and defend.',
        ageMinutes: 280,
        likedBy: ['rio', 'kit'],
      },
    ],
  },
  {
    key: 'rl-workshop',
    author: 'kit',
    game: 'Rocket League',
    title: 'Best workshop maps for aerial control',
    content:
      'I have 20 minutes a day. Which maps actually translate to ranked?',
    ageMinutes: 420,
    likedBy: ['ace', 'rio'],
    followedBy: ['ace'],
    comments: [
      {
        key: 'c1',
        author: 'ace',
        content:
          'Any rings map for ten minutes, then one aerial training pack. Keep it short and repeatable.',
        ageMinutes: 380,
        likedBy: ['kit'],
      },
      {
        key: 'c2',
        author: 'rio',
        content:
          'I like the dribble maps more than the flashy aerial ones. They help every rank.',
        ageMinutes: 340,
        likedBy: ['kit', 'ace'],
      },
    ],
  },
  {
    key: 'itt-partner',
    author: 'mae',
    game: 'It Takes Two',
    title: 'Co-op partner check-in',
    content:
      'Looking for someone who wants to play one chapter at a time and not rush. Mic preferred.',
    ageMinutes: 300,
    likedBy: ['f1', 'l3'],
    followedBy: ['f1'],
    comments: [
      {
        key: 'c1',
        author: 'f1',
        content:
          'I have been meaning to try it. I can play after 8 and I do not mind going slow.',
        ageMinutes: 260,
        likedBy: ['mae'],
      },
      {
        key: 'c2',
        author: 'l3',
        content:
          'Same here. The game is better when you actually talk through the puzzles.',
        ageMinutes: 220,
        likedBy: ['mae', 'f1'],
      },
    ],
  },
  {
    key: 'itt-chapter',
    author: 'f1',
    game: 'It Takes Two',
    title: 'Favorite chapter so far?',
    content:
      "No spoilers, but the toolbox chapter is unreal. What's yours?",
    ageMinutes: 420,
    likedBy: ['mae', 'f2'],
    followedBy: ['mae'],
    comments: [
      {
        key: 'c1',
        author: 'mae',
        content:
          'The one with the magnets. The puzzles are simple but the teamwork is so satisfying.',
        ageMinutes: 380,
        likedBy: ['f1'],
      },
      {
        key: 'c2',
        author: 'f2',
        content:
          'I have only seen the first hour, but the couch co-op energy is already great.',
        ageMinutes: 340,
        likedBy: ['mae'],
      },
    ],
  },
  {
    key: 'mc-server',
    author: 'f2',
    game: 'Minecraft',
    title: 'Campus survival server interest check',
    content:
      'Would anyone play on a small survival server this semester? Thinking vanilla, no griefing.',
    ageMinutes: 320,
    likedBy: ['emi', 'l5', 'f8'],
    followedBy: ['emi'],
    comments: [
      {
        key: 'c1',
        author: 'emi',
        content:
          'I would play. A small server with a shared base sounds better than a huge public one.',
        ageMinutes: 280,
        likedBy: ['f2'],
      },
      {
        key: 'c2',
        author: 'l5',
        content:
          'I can help with the redstone and the spawn build. I am not good at combat though.',
        ageMinutes: 240,
        likedBy: ['f2', 'emi'],
      },
      {
        key: 'c3',
        author: 'f8',
        content:
          'Vanilla survival is the right call. Mods always turn into a second job.',
        ageMinutes: 200,
        likedBy: ['f2'],
        parent: 'c1',
      },
    ],
  },
  {
    key: 'mc-spawn',
    author: 'l5',
    game: 'Minecraft',
    title: 'Building a Purdue-inspired spawn',
    content:
      'I want to build a spawn that feels like campus. Which building should be the centerpiece?',
    ageMinutes: 440,
    likedBy: ['f2', 'emi'],
    followedBy: ['f2'],
    comments: [
      {
        key: 'c1',
        author: 'f2',
        content:
          'The clock tower. It is recognizable and it gives the spawn a natural center.',
        ageMinutes: 400,
        likedBy: ['l5'],
      },
      {
        key: 'c2',
        author: 'emi',
        content:
          'A small quad around the tower would look great. Add benches and a few trees.',
        ageMinutes: 360,
        likedBy: ['l5', 'f2'],
      },
    ],
  },
]

const demoViewer = {
  posts: [
    {
      key: 'viewer-cs2-mirage',
      game: 'CS2',
      title: 'Mirage utility sheet for new players',
      content:
        'I put together a one-page smoke and flash sheet for Mirage. Happy to share if anyone wants it.',
      ageMinutes: 150,
      likedBy: ['nova', 'f1', 'riven'],
      followedBy: ['nova'],
      comments: [
        {
          key: 'c1',
          author: 'nova',
          content:
            'Please share it. The mid smoke timing is the part everyone gets wrong.',
          ageMinutes: 120,
          likedBy: ['viewer'],
        },
        {
          key: 'c2',
          author: 'f1',
          content:
            'I would use this. I keep wasting my flash before the entry is ready.',
          ageMinutes: 90,
          likedBy: ['viewer', 'nova'],
        },
      ],
    },
    {
      key: 'viewer-lol-flex',
      game: 'League of Legends',
      title: 'Looking for a flex group this week',
      content:
        "I can play mid or top and I'm free after 8 most nights. Looking for a chill flex group.",
      ageMinutes: 300,
      likedBy: ['l1', 'l6', 'l4'],
      followedBy: ['l1'],
      comments: [
        {
          key: 'c1',
          author: 'l1',
          content:
            'We need a mid for flex this week. You can take mid and I will fill top.',
          ageMinutes: 260,
          likedBy: ['viewer'],
        },
        {
          key: 'c2',
          author: 'l6',
          content:
            'We keep comms kind and stop after two losses. You would fit right in.',
          ageMinutes: 220,
          likedBy: ['viewer', 'l1'],
        },
      ],
    },
  ],
  comments: [
    {
      key: 'viewer-cs2-utility-comment',
      post: 'cs2-utility',
      content:
        "I've been running the same default. The mid smoke timing is the hard part.",
      ageMinutes: 60,
      likedBy: ['nova'],
    },
    {
      key: 'viewer-val-ascent-comment',
      post: 'val-ascent',
      content:
        'Early mid smoke is so strong if the duelist actually follows it.',
      ageMinutes: 80,
      likedBy: ['atlas'],
    },
    {
      key: 'viewer-dota-medusa-comment',
      post: 'dota-medusa',
      content:
        "I'd pick the support that can kite her first timing. Do not let it go late.",
      ageMinutes: 100,
      likedBy: ['kite'],
    },
  ],
  friends: ['nova', 'atlas', 'l1', 'kite', 'ace'],
  incomingRequests: ['f4', 'd3', 'sol'],
  outgoingRequests: ['f3', 'l4'],
  dmThreads: [
    {
      key: 'viewer-nova',
      with: 'nova',
      messages: [
        {
          from: 'nova',
          minutesAgo: 55,
          content: 'We need one more for Premier tonight. You in?',
        },
        {
          from: 'viewer',
          minutesAgo: 50,
          content: 'Maybe after 8. What roles are open?',
        },
        {
          from: 'nova',
          minutesAgo: 45,
          content: 'Support or entry. We have four already.',
        },
        {
          from: 'viewer',
          minutesAgo: 40,
          content: "I'll bring support.",
        },
      ],
    },
    {
      key: 'viewer-atlas',
      with: 'atlas',
      messages: [
        {
          from: 'atlas',
          minutesAgo: 70,
          content: 'Queued yet?',
        },
        {
          from: 'viewer',
          minutesAgo: 65,
          content: 'Warming up. Controller?',
        },
        {
          from: 'atlas',
          minutesAgo: 60,
          content: "I'll smoke, you duel.",
        },
        {
          from: 'viewer',
          minutesAgo: 55,
          content: 'Deal.',
        },
      ],
    },
    {
      key: 'viewer-yuna',
      with: 'l1',
      messages: [
        {
          from: 'l1',
          minutesAgo: 90,
          content: 'Flex five at 9?',
        },
        {
          from: 'viewer',
          minutesAgo: 85,
          content: 'I can mid or top.',
        },
        {
          from: 'l1',
          minutesAgo: 80,
          content: "Take mid, I'll fill top.",
        },
        {
          from: 'viewer',
          minutesAgo: 75,
          content: 'Works for me.',
        },
      ],
    },
    {
      key: 'viewer-kite',
      with: 'kite',
      messages: [
        {
          from: 'kite',
          minutesAgo: 110,
          content: "Draft Lab tonight. We're arguing Medusa.",
        },
        {
          from: 'viewer',
          minutesAgo: 105,
          content: "I'll bring the support pick.",
        },
        {
          from: 'kite',
          minutesAgo: 100,
          content: 'Good. We need a hard support.',
          unread: true,
        },
        {
          from: 'viewer',
          minutesAgo: 95,
          content: "I'll buy the first smoke.",
        },
      ],
    },
    {
      key: 'viewer-ace',
      with: 'ace',
      messages: [
        {
          from: 'ace',
          minutesAgo: 130,
          content: 'Doubles later?',
        },
        {
          from: 'viewer',
          minutesAgo: 125,
          content: "I'm free after 7.",
        },
        {
          from: 'ace',
          minutesAgo: 120,
          content: "I'll warm up in free play.",
        },
        {
          from: 'ace',
          minutesAgo: 115,
          content: 'Do not double commit.',
          unread: true,
        },
      ],
    },
  ],
  invitation: {
    key: 'viewer-invite',
    sender: 'nova',
    lobby: 'cs2-late-night',
    minutesAgo: 15,
    content:
      'We need one more for Premier tonight. Join Late Night CS2 Queue — there is one slot left.',
  },
  channelFollows: ['counter-strike-2', 'league-of-legends', 'rocket-league'],
  postFollows: ['cs2-utility', 'lol-flex'],
  postLikes: [
    'cs2-premier',
    'val-ascent',
    'dota-medusa',
    'rl-rotation',
    'itt-partner',
  ],
  commentLikes: [
    { post: 'cs2-utility', comment: 'c1' },
    { post: 'dota-medusa', comment: 'c2' },
  ],
}

const viewerGameProfiles = [
  {
    game: 'CS2',
    preferredRoles: ['Support', 'Entry'],
    experienceLevel: 'Intermediate',
  },
  {
    game: 'Valorant',
    preferredRoles: ['Controller'],
    experienceLevel: 'Intermediate',
  },
  {
    game: 'League of Legends',
    preferredRoles: ['Mid', 'Top', 'Jungle'],
    experienceLevel: 'Intermediate',
  },
  {
    game: 'Dota 2',
    preferredRoles: ['Hard Support', 'Soft Support', 'Offlane'],
    experienceLevel: 'Advanced',
  },
  {
    game: 'Overwatch 2',
    preferredRoles: ['Support'],
    experienceLevel: 'Intermediate',
  },
  {
    game: 'Rocket League',
    preferredRoles: [],
    experienceLevel: 'Intermediate',
  },
  {
    game: 'It Takes Two',
    preferredRoles: [],
    experienceLevel: 'Beginner',
  },
]

const expectedLobbyDistribution = {
  CS2: 4,
  Valorant: 4,
  'League of Legends': 3,
  'Dota 2': 2,
  'Overwatch 2': 2,
  'Rocket League': 2,
  'It Takes Two': 1,
}

module.exports = {
  canonicalGames,
  canonicalRoles,
  gameAliases,
  forumChannels,
  forumChannelByGame,
  demoUsers,
  demoLobbies,
  demoForumPosts,
  demoViewer,
  viewerGameProfiles,
  expectedLobbyDistribution,
}
