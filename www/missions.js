/**
 * missions.js — Complete 100-mission single-player campaign definition.
 * Every mission 1..100 has unique name, biome, mission type, objective,
 * enemy composition, map seed, time limit, and coin/gem rewards.
 */

export const MISSION_TYPES = {
  DESTROY_ALL: 'destroy_all',
  SURVIVE: 'survive',
  PROTECT_BASE: 'protect_base',
  EXTRACT: 'extract',
  BOSS: 'boss',
  ESCORT: 'escort',
  DEFEND_WAVES: 'defend_waves',
  TIMED_ELIM: 'timed_elim',
};

export const BIOMES = [
  {
    id: 'temperate',
    name: 'Temperate Front',
    groundA: '#283625',
    groundB: '#222e1f',
    gridLine: 'rgba(255,255,255,0.035)',
    rockColor: '#4c555e',
    accent: '#6ca347',
  },
  {
    id: 'desert',
    name: 'Scorching Dunes',
    groundA: '#5f492d',
    groundB: '#523e25',
    gridLine: 'rgba(255,220,160,0.045)',
    rockColor: '#7a5c3c',
    accent: '#eab308',
  },
  {
    id: 'urban',
    name: 'Ruined Metropolis',
    groundA: '#2e333c',
    groundB: '#252932',
    gridLine: 'rgba(180,200,225,0.04)',
    rockColor: '#475569',
    accent: '#38bdf8',
  },
  {
    id: 'arctic',
    name: 'Arctic Wasteland',
    groundA: '#3d5163',
    groundB: '#334555',
    gridLine: 'rgba(220,245,255,0.055)',
    rockColor: '#647d94',
    accent: '#67e8f9',
  },
  {
    id: 'volcanic',
    name: 'Volcanic Citadel',
    groundA: '#2d2022',
    groundB: '#23181a',
    gridLine: 'rgba(255,110,60,0.05)',
    rockColor: '#4a3033',
    accent: '#f97316',
  },
];

const BOSS_ROSTER = [
  {
    name: 'IRON COLOSSUS',
    title: 'Heavy Siege Vanguard',
    pattern: 'spread',
    color: '#6b7280',
    accent: '#f59e0b',
    scale: 1.65,
    baseHp: 900,
    speed: 78,
    damage: 24,
  },
  {
    name: 'BULLDOG MK-IV',
    title: 'Armored Assault Behemoth',
    pattern: 'burst_charge',
    color: '#4d6b3c',
    accent: '#84cc16',
    scale: 1.7,
    baseHp: 1350,
    speed: 88,
    damage: 28,
  },
  {
    name: 'SAND VIPER',
    title: 'Dune Mortar Dreadnought',
    pattern: 'mortar_ring',
    color: '#b45309',
    accent: '#fbbf24',
    scale: 1.72,
    baseHp: 1850,
    speed: 92,
    damage: 32,
  },
  {
    name: 'SCORPION KING',
    title: 'Twin-Rail Desert Tyrant',
    pattern: 'laser_sweep',
    color: '#92400e',
    accent: '#f97316',
    scale: 1.75,
    baseHp: 2400,
    speed: 94,
    damage: 36,
  },
  {
    name: 'URBAN CRUSHER',
    title: 'Metro Fortress Walker',
    pattern: 'summon_shield',
    color: '#334155',
    accent: '#38bdf8',
    scale: 1.8,
    baseHp: 3000,
    speed: 85,
    damage: 40,
  },
  {
    name: 'STEEL PHANTOM',
    title: 'Shadow Artillery Carrier',
    pattern: 'spread_rail',
    color: '#1e293b',
    accent: '#a855f7',
    scale: 1.82,
    baseHp: 3650,
    speed: 98,
    damage: 44,
  },
  {
    name: 'FROST TITAN',
    title: 'Glacier Cryo Fortress',
    pattern: 'mortar_ring',
    color: '#0e7490',
    accent: '#67e8f9',
    scale: 1.85,
    baseHp: 4400,
    speed: 88,
    damage: 48,
  },
  {
    name: 'BLIZZARD REX',
    title: 'Polar Dual-Cannon Titan',
    pattern: 'burst_charge',
    color: '#1d4ed8',
    accent: '#93c5fd',
    scale: 1.88,
    baseHp: 5200,
    speed: 96,
    damage: 52,
  },
  {
    name: 'OBSIDIAN REAPER',
    title: 'Citadel Brimstone Engine',
    pattern: 'summon_shield',
    color: '#7f1d1d',
    accent: '#ef4444',
    scale: 1.92,
    baseHp: 6200,
    speed: 95,
    damage: 58,
  },
  {
    name: 'OMEGA DREADNOUGHT',
    title: 'Supreme Doomsday Fortress',
    pattern: 'omega_all',
    color: '#18181b',
    accent: '#f43f5e',
    scale: 2.05,
    baseHp: 7800,
    speed: 100,
    damage: 65,
  },
];

const SECTOR_PREFIXES = [
  'Border',
  'Timber',
  'Ridge',
  'Outpost',
  'Crossroad',
  'Canyon',
  'Mirage',
  'Oasis',
  'Convoy',
  'Dune',
  'Metro',
  'Viaduct',
  'Foundry',
  'Depot',
  'Plaza',
  'Glacier',
  'Tundra',
  'Iceberg',
  'Frost',
  'Borealis',
  'Basalt',
  'Caldera',
  'Ashfield',
  'Forge',
  'Citadel',
];

const OPERATION_NOUNS = [
  'Strike',
  'Sweep',
  'Breach',
  'Hold',
  'Hammer',
  'Spearhead',
  'Watch',
  'Thunder',
  'Vanguard',
  'Blitz',
  'Bastion',
  'Breakout',
  'Shield',
  'Rampart',
  'Fury',
  'Push',
  'Ambush',
  'Storm',
  'Gauntlet',
  'Protocol',
];

const NON_BOSS_ROTATION = [
  MISSION_TYPES.DESTROY_ALL,
  MISSION_TYPES.DESTROY_ALL,
  MISSION_TYPES.TIMED_ELIM,
  MISSION_TYPES.SURVIVE,
  MISSION_TYPES.PROTECT_BASE,
  MISSION_TYPES.EXTRACT,
  MISSION_TYPES.DEFEND_WAVES,
  MISSION_TYPES.ESCORT,
  MISSION_TYPES.DESTROY_ALL,
];

function buildMission(id) {
  const biomeIndex = Math.min(4, Math.floor((id - 1) / 20));
  const biome = BIOMES[biomeIndex];
  const isBoss = id % 10 === 0;
  const bossIdx = Math.floor(id / 10) - 1;

  let type;
  if (id === 1) {
    type = MISSION_TYPES.DESTROY_ALL;
  } else if (id === 2) {
    type = MISSION_TYPES.TIMED_ELIM;
  } else if (id === 3) {
    type = MISSION_TYPES.SURVIVE;
  } else if (id === 4) {
    type = MISSION_TYPES.PROTECT_BASE;
  } else if (id === 5) {
    type = MISSION_TYPES.EXTRACT;
  } else if (id === 6) {
    type = MISSION_TYPES.DEFEND_WAVES;
  } else if (id === 7) {
    type = MISSION_TYPES.ESCORT;
  } else if (isBoss) {
    type = MISSION_TYPES.BOSS;
  } else {
    type = NON_BOSS_ROTATION[(id - 1) % NON_BOSS_ROTATION.length];
  }

  const tier = Math.floor((id - 1) / 10) + 1; // 1..10
  const baseCount = id === 1 ? 4 : Math.min(26, 4 + Math.floor(id * 0.22));
  const enemyCount = isBoss ? Math.min(10, 2 + Math.floor(tier * 0.7)) : baseCount;

  // Unlock enemy types gradually across early missions
  let light = 0;
  let heavy = 0;
  let sniper = 0;
  let bomber = 0;

  if (id <= 2) {
    light = enemyCount;
  } else if (id <= 5) {
    heavy = Math.max(1, Math.floor(enemyCount * 0.25));
    light = enemyCount - heavy;
  } else if (id <= 9) {
    heavy = Math.max(1, Math.floor(enemyCount * 0.28));
    sniper = Math.max(1, Math.floor(enemyCount * 0.18));
    light = Math.max(1, enemyCount - heavy - sniper);
  } else {
    const heavyRatio = Math.min(0.36, 0.2 + tier * 0.015);
    const sniperRatio = Math.min(0.24, 0.12 + tier * 0.012);
    const bomberRatio = Math.min(0.22, 0.1 + tier * 0.012);
    heavy = Math.max(1, Math.round(enemyCount * heavyRatio));
    sniper = Math.max(1, Math.round(enemyCount * sniperRatio));
    bomber = Math.max(1, Math.round(enemyCount * bomberRatio));
    light = Math.max(1, enemyCount - heavy - sniper - bomber);
  }

  const prefix = SECTOR_PREFIXES[(id * 3 + biomeIndex * 5) % SECTOR_PREFIXES.length];
  const noun = OPERATION_NOUNS[(id * 7 + tier) % OPERATION_NOUNS.length];
  const bossConfig = isBoss ? { ...BOSS_ROSTER[bossIdx], hp: BOSS_ROSTER[bossIdx].baseHp } : null;

  const name = isBoss
    ? `BOSS: ${bossConfig.name}`
    : id === 1
      ? 'First Skirmish'
      : `Op ${prefix} ${noun}`;

  const surviveDuration = type === MISSION_TYPES.SURVIVE ? Math.min(90, 32 + tier * 5) : 0;
  const waveCount = type === MISSION_TYPES.DEFEND_WAVES ? Math.min(5, 3 + Math.floor(tier / 4)) : 1;
  const timeLimit =
    type === MISSION_TYPES.TIMED_ELIM
      ? Math.max(45, 75 + Math.floor(enemyCount * 3.5))
      : type === MISSION_TYPES.SURVIVE
        ? surviveDuration + 5
        : isBoss
          ? 210
          : 150 + tier * 10;

  let objectiveText = '';
  let description = '';
  switch (type) {
    case MISSION_TYPES.DESTROY_ALL:
      objectiveText = `Destroy all ${enemyCount} enemy tanks`;
      description = `Eliminate every hostile armored unit in ${biome.name}. Use destructible barrels to ambush patrols.`;
      break;
    case MISSION_TYPES.SURVIVE:
      objectiveText = `Survive the assault for ${surviveDuration}s`;
      description = `Hold out against relentless enemy reinforcements until extraction air support arrives.`;
      break;
    case MISSION_TYPES.PROTECT_BASE:
      objectiveText = `Protect Command Bunker from ${enemyCount} raiders`;
      description = `Keep the allied Command Bunker standing while eliminating all incoming attackers.`;
      break;
    case MISSION_TYPES.EXTRACT:
      objectiveText = `Break through and reach Extraction Zone`;
      description = `Push past entrenched enemy defenses across ${biome.name} and hold the green extraction beacon.`;
      break;
    case MISSION_TYPES.BOSS:
      objectiveText = `Defeat ${bossConfig.name}`;
      description = `${bossConfig.title} commands this sector. Watch for attack telegraphs and destroy its armor.`;
      break;
    case MISSION_TYPES.ESCORT:
      objectiveText = `Escort Allied Convoy to Extraction Zone`;
      description = `Clear mines, barrels, and enemy ambushers ahead of the allied armored transport.`;
      break;
    case MISSION_TYPES.DEFEND_WAVES:
      objectiveText = `Repel ${waveCount} enemy attack waves`;
      description = `Each wave brings tougher armor into ${biome.name}. Watch your flank and conserve shields.`;
      break;
    case MISSION_TYPES.TIMED_ELIM:
      objectiveText = `Eliminate ${enemyCount} targets in ${timeLimit}s`;
      description = `High-tempo blitz operation. Close distance fast and neutralize all enemy tanks before time runs out.`;
      break;
  }

  const mapWidth = type === MISSION_TYPES.EXTRACT || type === MISSION_TYPES.ESCORT ? 2200 : 1800 + Math.min(500, tier * 40);
  const mapHeight = 1400 + Math.min(400, tier * 35);

  const coinsReward = Math.round((110 + id * 16 + (isBoss ? 320 : 0)) / 5) * 5;
  const gemsReward = isBoss ? 6 + bossIdx * 2 : id % 5 === 0 ? 3 : 1;

  return {
    id,
    name,
    biome: biome.id,
    biomeName: biome.name,
    type,
    objectiveText,
    description,
    timeLimit,
    surviveDuration,
    waveCount,
    enemyCount,
    enemyTypes: { light, heavy, sniper, bomber },
    boss: bossConfig,
    difficultyScale: 1 + (id - 1) * 0.042,
    mapSeed: 104729 + id * 7919,
    mapWidth,
    mapHeight,
    rewards: {
      coins: coinsReward,
      gems: gemsReward,
    },
    starThresholds: {
      parTime: Math.round(timeLimit * 0.62),
      maxDamageRatio: 0.45,
    },
  };
}

export const MISSIONS = Array.from({ length: 100 }, (_, idx) => buildMission(idx + 1));

export function getMissionById(id) {
  const num = Math.max(1, Math.min(100, Math.floor(Number(id) || 1)));
  return MISSIONS[num - 1];
}

export function calculateStarRating(mission, result) {
  if (!result || !result.won) return 0;
  let stars = 1;
  const elapsed = Number(result.timeElapsed) || 0;
  const damageRatio = Number(result.damageTakenRatio) || 0;
  const parTime = mission?.starThresholds?.parTime ?? 90;
  const maxDmg = mission?.starThresholds?.maxDamageRatio ?? 0.45;
  const revived = Boolean(result.revived);

  if (elapsed <= parTime && !revived) stars += 1;
  if (damageRatio <= maxDmg && !revived) stars += 1;
  return Math.min(3, Math.max(1, stars));
}
