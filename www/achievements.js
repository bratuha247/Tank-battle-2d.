/**
 * achievements.js — 32 Campaign & Combat Achievements with live progress and rewards.
 */

import { getTotalStarsEarned } from './save.js';

export const ACHIEVEMENTS = [
  {
    id: 'first_blood',
    name: 'First Blood',
    description: 'Destroy your first enemy tank.',
    icon: 'crosshair',
    target: 1,
    getValue: (s) => s.stats.totalKills,
    reward: { coins: 100, gems: 1 },
  },
  {
    id: 'tank_hunter',
    name: 'Tank Hunter',
    description: 'Destroy 25 enemy tanks.',
    icon: 'target',
    target: 25,
    getValue: (s) => s.stats.totalKills,
    reward: { coins: 250, gems: 2 },
  },
  {
    id: 'destroyer',
    name: 'Destroyer',
    description: 'Destroy 100 enemy tanks.',
    icon: 'flame',
    target: 100,
    getValue: (s) => s.stats.totalKills,
    reward: { coins: 600, gems: 4 },
  },
  {
    id: 'war_machine',
    name: 'War Machine',
    description: 'Destroy 350 enemy tanks.',
    icon: 'sword',
    target: 350,
    getValue: (s) => s.stats.totalKills,
    reward: { coins: 1400, gems: 8 },
  },
  {
    id: 'annihilator',
    name: 'Annihilator',
    description: 'Destroy 1,000 enemy tanks.',
    icon: 'skull',
    target: 1000,
    getValue: (s) => s.stats.totalKills,
    reward: { coins: 3500, gems: 20 },
  },
  {
    id: 'rookie_commander',
    name: 'Rookie Commander',
    description: 'Complete Mission 1.',
    icon: 'flag',
    target: 1,
    getValue: (s) => s.stats.totalMissionsWon,
    reward: { coins: 120, gems: 1 },
  },
  {
    id: 'veteran_officer',
    name: 'Veteran Officer',
    description: 'Complete 15 missions.',
    icon: 'medal',
    target: 15,
    getValue: (s) => s.stats.totalMissionsWon,
    reward: { coins: 500, gems: 3 },
  },
  {
    id: 'frontline_general',
    name: 'Frontline General',
    description: 'Complete 50 missions.',
    icon: 'medal',
    target: 50,
    getValue: (s) => s.stats.totalMissionsWon,
    reward: { coins: 1800, gems: 10 },
  },
  {
    id: 'supreme_marshal',
    name: 'Supreme Marshal',
    description: 'Complete all 100 campaign missions.',
    icon: 'crown',
    target: 100,
    getValue: (s) => Math.max(s.unlockedMission - 1, Object.keys(s.stars || {}).length),
    reward: { coins: 8000, gems: 50 },
  },
  {
    id: 'survivor',
    name: 'Survivor',
    description: 'Complete 10 missions in a row without dying.',
    icon: 'shield',
    target: 10,
    getValue: (s) => s.stats.bestWinStreakNoDeath,
    reward: { coins: 800, gems: 5 },
  },
  {
    id: 'iron_streak',
    name: 'Unbreakable Streak',
    description: 'Complete 25 missions in a row without dying.',
    icon: 'shield',
    target: 25,
    getValue: (s) => s.stats.bestWinStreakNoDeath,
    reward: { coins: 2000, gems: 12 },
  },
  {
    id: 'iron_wall',
    name: 'Iron Wall',
    description: 'Finish a mission with 100% full HP.',
    icon: 'heart',
    target: 1,
    getValue: (s) => s.stats.fullHpWins,
    reward: { coins: 300, gems: 2 },
  },
  {
    id: 'untouchable',
    name: 'Untouchable',
    description: 'Complete a mission without taking any hull damage.',
    icon: 'spark',
    target: 1,
    getValue: (s) => s.stats.untouchableWins,
    reward: { coins: 450, gems: 4 },
  },
  {
    id: 'ghost_armor',
    name: 'Ghost Division',
    description: 'Complete 5 missions without taking hull damage.',
    icon: 'spark',
    target: 5,
    getValue: (s) => s.stats.untouchableWins,
    reward: { coins: 1200, gems: 8 },
  },
  {
    id: 'speedrun',
    name: 'Speedrun Blitz',
    description: 'Complete any mission in under 60 seconds.',
    icon: 'bolt',
    target: 1,
    getValue: (s) => (s.stats.fastestWinSeconds <= 60 ? 1 : 0),
    reward: { coins: 350, gems: 3 },
  },
  {
    id: 'lightning_strike',
    name: 'Lightning Strike',
    description: 'Complete any mission in under 35 seconds.',
    icon: 'bolt',
    target: 1,
    getValue: (s) => (s.stats.fastestWinSeconds <= 35 ? 1 : 0),
    reward: { coins: 700, gems: 5 },
  },
  {
    id: 'rich',
    name: 'War Chest',
    description: 'Collect 10,000 total coins.',
    icon: 'coin',
    target: 10000,
    getValue: (s) => s.stats.totalCoinsEarned,
    reward: { coins: 1000, gems: 6 },
  },
  {
    id: 'tycoon',
    name: 'Armored Tycoon',
    description: 'Collect 50,000 total coins.',
    icon: 'coin',
    target: 50000,
    getValue: (s) => s.stats.totalCoinsEarned,
    reward: { coins: 3000, gems: 18 },
  },
  {
    id: 'collector',
    name: 'Garage Collector',
    description: 'Own 5 different tanks.',
    icon: 'tank',
    target: 5,
    getValue: (s) => (s.ownedTanks || []).length,
    reward: { coins: 900, gems: 6 },
  },
  {
    id: 'full_arsenal',
    name: 'Full Arsenal',
    description: 'Own all 8 tanks in the shop.',
    icon: 'tank',
    target: 8,
    getValue: (s) => (s.ownedTanks || []).length,
    reward: { coins: 3500, gems: 25 },
  },
  {
    id: 'camo_artist',
    name: 'Camouflage Specialist',
    description: 'Own 4 different tank skins.',
    icon: 'palette',
    target: 4,
    getValue: (s) => (s.ownedSkins || []).length,
    reward: { coins: 500, gems: 4 },
  },
  {
    id: 'star_seeker',
    name: 'Star Seeker',
    description: 'Earn 30 total campaign stars.',
    icon: 'star',
    target: 30,
    getValue: (s) => getTotalStarsEarned(s),
    reward: { coins: 600, gems: 5 },
  },
  {
    id: 'perfectionist',
    name: 'Perfectionist',
    description: 'Earn 3 stars on at least 20 missions.',
    icon: 'star',
    target: 20,
    getValue: (s) => Object.values(s.stars || {}).filter((v) => v === 3).length,
    reward: { coins: 1800, gems: 12 },
  },
  {
    id: 'three_star_legend',
    name: 'Three-Star Legend',
    description: 'Earn 150 total campaign stars.',
    icon: 'star',
    target: 150,
    getValue: (s) => getTotalStarsEarned(s),
    reward: { coins: 4000, gems: 25 },
  },
  {
    id: 'boss_hunter',
    name: 'Giant Killer',
    description: 'Defeat your first Boss Tank.',
    icon: 'boss',
    target: 1,
    getValue: (s) => s.stats.totalBossKills,
    reward: { coins: 500, gems: 5 },
  },
  {
    id: 'boss_slayer',
    name: 'Boss Slayer',
    description: 'Defeat 10 Boss Tanks.',
    icon: 'boss',
    target: 10,
    getValue: (s) => s.stats.totalBossKills,
    reward: { coins: 3000, gems: 20 },
  },
  {
    id: 'crate_smasher',
    name: 'Supply Raider',
    description: 'Destroy 40 supply crates on the battlefield.',
    icon: 'crate',
    target: 40,
    getValue: (s) => s.stats.totalCratesDestroyed,
    reward: { coins: 350, gems: 2 },
  },
  {
    id: 'pyromaniac',
    name: 'Chain Reaction',
    description: 'Detonate 30 explosive fuel barrels.',
    icon: 'barrel',
    target: 30,
    getValue: (s) => s.stats.totalBarrelsExploded,
    reward: { coins: 400, gems: 3 },
  },
  {
    id: 'heavy_ordnance',
    name: 'Heavy Ordnance',
    description: 'Deal 50,000 total damage to enemies.',
    icon: 'explosion',
    target: 50000,
    getValue: (s) => Math.floor(s.stats.totalDamageDealt),
    reward: { coins: 1200, gems: 7 },
  },
  {
    id: 'tactical_support',
    name: 'Tactical Support',
    description: 'Use 10 combat power-ups in battle.',
    icon: 'bolt',
    target: 10,
    getValue: (s) => s.stats.totalPowerUpsUsed,
    reward: { coins: 450, gems: 3 },
  },
  {
    id: 'gunner_elite',
    name: 'Master Gunner',
    description: 'Upgrade any weapon track to Level 3 or higher.',
    icon: 'cannon',
    target: 3,
    getValue: (s) => Math.max(0, ...Object.values(s.weaponUpgrades || {})),
    reward: { coins: 700, gems: 5 },
  },
  {
    id: 'fortress_engineer',
    name: 'Fortress Engineer',
    description: 'Upgrade any armor track to Level 3 or higher.',
    icon: 'shield',
    target: 3,
    getValue: (s) => Math.max(0, ...Object.values(s.armorUpgrades || {})),
    reward: { coins: 700, gems: 5 },
  },
];

export function getAchievementProgress(ach, saveData) {
  const current = Math.min(ach.target, Math.max(0, Math.floor(ach.getValue(saveData) || 0)));
  const completed = current >= ach.target;
  const claimed = Boolean(saveData?.achievements?.claimed?.includes(ach.id));
  return {
    current,
    target: ach.target,
    percent: Math.min(100, Math.round((current / ach.target) * 100)),
    completed,
    claimed,
  };
}

export function getUnclaimedAchievementCount(saveData) {
  let count = 0;
  for (const ach of ACHIEVEMENTS) {
    const p = getAchievementProgress(ach, saveData);
    if (p.completed && !p.claimed) count += 1;
  }
  return count;
}

export function claimAchievement(saveData, achId) {
  const ach = ACHIEVEMENTS.find((a) => a.id === achId);
  if (!ach) return { ok: false, reason: 'Achievement not found' };
  const progress = getAchievementProgress(ach, saveData);
  if (!progress.completed) return { ok: false, reason: 'Not completed yet' };
  if (progress.claimed) return { ok: false, reason: 'Already claimed' };

  const next = JSON.parse(JSON.stringify(saveData));
  next.achievements.claimed.push(achId);
  next.coins += ach.reward.coins || 0;
  next.gems += ach.reward.gems || 0;
  next.stats.totalCoinsEarned += ach.reward.coins || 0;
  next.stats.totalGemsEarned += ach.reward.gems || 0;
  return { ok: true, reward: ach.reward, saveData: next };
}
