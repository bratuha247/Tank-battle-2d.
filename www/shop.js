/**
 * shop.js — Complete Shop system: 8 Tanks, Weapons, Armor, Skins, Power-Ups.
 * Includes stat calculation, purchase validation, and equip logic.
 */

export const TANKS = [
  {
    id: 'olive_striker',
    name: 'M4 Striker',
    role: 'Balanced Assault',
    description: 'Reliable frontline battle tank with steady speed, balanced armor, and crisp cannon handling.',
    price: { coins: 0, gems: 0 },
    stats: { speed: 215, maxHp: 130, damage: 34, fireRate: 2.1, armor: 0.05 },
    ability: 'Standard Tactical Loadout',
    color: '#5a7d3a',
    turretColor: '#6f9649',
    accent: '#a3e635',
    barrels: 1,
  },
  {
    id: 'desert_fox',
    name: 'Dune Runner',
    role: 'High-Speed Recon',
    description: 'Lightweight desert flanker built to outrun sniper locks and dodge heavy mortar volleys.',
    price: { coins: 450, gems: 0 },
    stats: { speed: 270, maxHp: 115, damage: 32, fireRate: 2.55, armor: 0.04 },
    ability: '+25% Top Speed & Rapid Turret Traverse',
    color: '#b58942',
    turretColor: '#cfa052',
    accent: '#fbbf24',
    barrels: 1,
  },
  {
    id: 'iron_bastion',
    name: 'Bastion MK-II',
    role: 'Heavy Armor',
    description: 'Reinforced sloped steel hull that shrugs off light rounds and packs heavy cannon punch.',
    price: { coins: 1100, gems: 0 },
    stats: { speed: 185, maxHp: 210, damage: 46, fireRate: 1.75, armor: 0.18 },
    ability: '18% Reactive Armor Damage Reduction',
    color: '#4b5563',
    turretColor: '#64748b',
    accent: '#38bdf8',
    barrels: 1,
  },
  {
    id: 'viper_sniper',
    name: 'Viper Rail',
    role: 'Long-Range Precision',
    description: 'High-velocity rail barrel punches through heavy armor with supersonic shell travel.',
    price: { coins: 2200, gems: 4 },
    stats: { speed: 225, maxHp: 155, damage: 64, fireRate: 1.65, armor: 0.1 },
    ability: '+40% Shell Velocity & Piercing AP Rounds',
    color: '#3f5e4d',
    turretColor: '#527963',
    accent: '#34d399',
    barrels: 1,
  },
  {
    id: 'storm_twin',
    name: 'Twin-Barrel Fury',
    role: 'Dual Cannon Brawler',
    description: 'Synchronized twin cannons unleash relentless alternating salvos at medium range.',
    price: { coins: 3800, gems: 8 },
    stats: { speed: 220, maxHp: 195, damage: 42, fireRate: 3.3, armor: 0.14 },
    ability: 'Twin Alternating Barrels (+55% Fire Rate)',
    color: '#334155',
    turretColor: '#475569',
    accent: '#60a5fa',
    barrels: 2,
  },
  {
    id: 'frost_warden',
    name: 'Arctic Aegis',
    role: 'Shielded Defender',
    description: 'Equipped with a reinforced cryo-capacitor shell that amplifies energy shields and splash stun.',
    price: { coins: 5800, gems: 14 },
    stats: { speed: 215, maxHp: 245, damage: 56, fireRate: 2.25, armor: 0.22 },
    ability: '+35 Bonus Energy Shield Capacity',
    color: '#1e5b75',
    turretColor: '#287799',
    accent: '#67e8f9',
    barrels: 1,
  },
  {
    id: 'blaze_mortar',
    name: 'Hellfire Siege',
    role: 'Explosive Splash',
    description: 'High-explosive ordnance detonates on impact, scorching clustered enemy tanks and crates.',
    price: { coins: 8500, gems: 22 },
    stats: { speed: 205, maxHp: 270, damage: 78, fireRate: 1.9, armor: 0.24 },
    ability: 'Explosive Splash Radius on Every Shell',
    color: '#7c2d12',
    turretColor: '#9a3412',
    accent: '#fb923c',
    barrels: 1,
  },
  {
    id: 'apex_titan',
    name: 'Apex Obsidian',
    role: 'Supreme Dreadnought',
    description: 'Experimental twin-cannon siege prototype combining high mobility, heavy plating, and plasma shells.',
    price: { coins: 14000, gems: 40 },
    stats: { speed: 248, maxHp: 340, damage: 88, fireRate: 3.1, armor: 0.3 },
    ability: 'Twin Plasma Cannons + 30% Armor + Splash',
    color: '#1f2937',
    turretColor: '#111827',
    accent: '#f43f5e',
    barrels: 2,
  },
];

export const WEAPON_UPGRADES = [
  {
    id: 'cannon',
    name: 'Heavy Cannon Bore',
    description: 'Increases primary cannon shell damage by +18% per level.',
    maxLevel: 5,
    baseCost: { coins: 220, gems: 0 },
    costStep: 1.75,
    icon: 'cannon',
  },
  {
    id: 'machineGun',
    name: 'Coaxial Machine Gun',
    description: 'Unlocks & upgrades rapid-fire coaxial MG for shredding light tanks and barrels.',
    maxLevel: 5,
    baseCost: { coins: 260, gems: 0 },
    costStep: 1.7,
    icon: 'mg',
  },
  {
    id: 'rockets',
    name: 'Homing Rocket Pod',
    description: 'Unlocks high-damage guided missiles (Lv1+) and reduces reload cooldown.',
    maxLevel: 3,
    baseCost: { coins: 600, gems: 2 },
    costStep: 1.9,
    icon: 'rocket',
  },
  {
    id: 'mines',
    name: 'Proximity Landmines',
    description: 'Deploy explosive mines behind your tank to trap chasing bombers and heavies.',
    maxLevel: 3,
    baseCost: { coins: 500, gems: 1 },
    costStep: 1.85,
    icon: 'mine',
  },
  {
    id: 'emp',
    name: 'EMP Shockwave',
    description: 'Emits an electromagnetic pulse that stuns nearby enemies and clears incoming projectiles.',
    maxLevel: 3,
    baseCost: { coins: 750, gems: 3 },
    costStep: 2.0,
    icon: 'emp',
  },
];

export const ARMOR_UPGRADES = [
  {
    id: 'hull',
    name: 'Composite Hull Plating',
    description: 'Reinforces tank chassis, adding +25 Max HP per level.',
    maxLevel: 5,
    baseCost: { coins: 200, gems: 0 },
    costStep: 1.7,
    icon: 'hull',
  },
  {
    id: 'shield',
    name: 'Reactive Energy Shield',
    description: 'Generates a regenerating energy shield barrier (+35 Shield per level).',
    maxLevel: 3,
    baseCost: { coins: 550, gems: 2 },
    costStep: 1.95,
    icon: 'shield',
  },
  {
    id: 'autoRepair',
    name: 'Nanite Auto-Repair',
    description: 'Continuously repairs hull HP out of danger (+2.5 HP/sec per level).',
    maxLevel: 3,
    baseCost: { coins: 650, gems: 3 },
    costStep: 2.0,
    icon: 'repair',
  },
];

export const SKINS = [
  {
    id: 'olive',
    name: 'Olive Drab',
    description: 'Classic armored division matte olive paint.',
    price: { coins: 0, gems: 0 },
    hull: null,
    turret: null,
    stripe: '#a3e635',
  },
  {
    id: 'desert',
    name: 'Desert Storm',
    description: 'Sun-baked sand tan camo for arid dune fronts.',
    price: { coins: 350, gems: 0 },
    hull: '#c29b59',
    turret: '#d8b272',
    stripe: '#fef08a',
  },
  {
    id: 'forest',
    name: 'Woodland Camo',
    description: 'Deep forest emerald and moss tactical finish.',
    price: { coins: 650, gems: 0 },
    hull: '#2d5a34',
    turret: '#3c7544',
    stripe: '#86efac',
  },
  {
    id: 'urban',
    name: 'Urban Digital',
    description: 'Stealth slate-grey city warfare coating.',
    price: { coins: 900, gems: 2 },
    hull: '#475569',
    turret: '#64748b',
    stripe: '#38bdf8',
  },
  {
    id: 'arctic',
    name: 'Arctic Frost',
    description: 'Glacier white & ice-blue polar expedition armor.',
    price: { coins: 1200, gems: 4 },
    hull: '#cbd5e1',
    turret: '#e2e8f0',
    stripe: '#06b6d4',
  },
  {
    id: 'gold',
    name: 'Royal Gold',
    description: 'Prestigious gilded commander finish.',
    price: { coins: 2500, gems: 12 },
    hull: '#ca8a04',
    turret: '#eab308',
    stripe: '#fef9c3',
  },
];

export const POWER_UPS = [
  {
    id: 'repairKit',
    name: 'Field Repair Kit',
    description: 'Instantly restores 55% of your Max HP during battle.',
    price: { coins: 140, gems: 0 },
    hotkey: '1',
    color: '#ef4444',
  },
  {
    id: 'shieldBoost',
    name: 'Aegis Shield Cell',
    description: 'Grants +60 Shield and 3.5s of full invulnerability.',
    price: { coins: 190, gems: 0 },
    hotkey: '2',
    color: '#38bdf8',
  },
  {
    id: 'damageBoost',
    name: 'Overcharge Shells',
    description: 'Doubles cannon, MG, and rocket damage for 12 seconds.',
    price: { coins: 220, gems: 0 },
    hotkey: '3',
    color: '#f59e0b',
  },
  {
    id: 'speedBoost',
    name: 'Turbo Overdrive',
    description: 'Boosts movement speed by +40% and fire rate by +35% for 12s.',
    price: { coins: 170, gems: 0 },
    hotkey: '4',
    color: '#22c55e',
  },
  {
    id: 'extraLife',
    name: 'Emergency Phoenix Core',
    description: 'Automatically revives you once with 75% HP if destroyed (consumed on trigger).',
    price: { coins: 400, gems: 2 },
    hotkey: 'Auto',
    color: '#a855f7',
  },
];

export function getTankById(id) {
  return TANKS.find((t) => t.id === id) || TANKS[0];
}

export function getSkinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

export function getUpgradePrice(upgradeDef, currentLevel) {
  const lvl = Math.max(0, Number(currentLevel) || 0);
  if (lvl >= upgradeDef.maxLevel) return null;
  const mult = Math.pow(upgradeDef.costStep, lvl);
  return {
    coins: Math.round((upgradeDef.baseCost.coins * mult) / 10) * 10,
    gems: upgradeDef.baseCost.gems > 0 ? Math.round(upgradeDef.baseCost.gems + lvl) : 0,
  };
}

export function canAfford(saveData, price) {
  if (!price) return false;
  return (saveData.coins || 0) >= (price.coins || 0) && (saveData.gems || 0) >= (price.gems || 0);
}

export function getTankEffectiveStats(saveData) {
  const tank = getTankById(saveData?.equippedTank);
  const w = saveData?.weaponUpgrades || {};
  const a = saveData?.armorUpgrades || {};

  const cannonMult = 1 + (w.cannon || 0) * 0.18;
  const maxHp = tank.stats.maxHp + (a.hull || 0) * 25;
  const shieldBonus = tank.id === 'frost_warden' ? 35 : 0;
  const maxShield = (a.shield || 0) * 35 + shieldBonus;
  const autoRepairPerSec = (a.autoRepair || 0) * 2.5;

  return {
    tank,
    speed: tank.stats.speed,
    maxHp,
    maxShield,
    autoRepairPerSec,
    damage: Math.round(tank.stats.damage * cannonMult),
    fireRate: tank.stats.fireRate,
    armor: tank.stats.armor,
    barrels: tank.barrels,
    splashRadius:
      tank.id === 'blaze_mortar' ? 68 : tank.id === 'apex_titan' ? 52 : 0,
    bulletSpeed: tank.id === 'viper_sniper' ? 920 : 680,
    mgLevel: w.machineGun || 0,
    rocketLevel: w.rockets || 0,
    mineLevel: w.mines || 0,
    empLevel: w.emp || 0,
  };
}

export function purchaseShopItem(saveData, category, itemId) {
  const next = JSON.parse(JSON.stringify(saveData));

  if (category === 'tanks') {
    const tank = TANKS.find((t) => t.id === itemId);
    if (!tank) return { ok: false, reason: 'Tank not found' };
    if (next.ownedTanks.includes(itemId)) {
      next.equippedTank = itemId;
      return { ok: true, action: 'equipped', saveData: next };
    }
    if (!canAfford(next, tank.price)) return { ok: false, reason: 'Not enough currency' };
    next.coins -= tank.price.coins;
    next.gems -= tank.price.gems;
    next.ownedTanks.push(itemId);
    next.equippedTank = itemId;
    return { ok: true, action: 'purchased', saveData: next };
  }

  if (category === 'skins') {
    const skin = SKINS.find((s) => s.id === itemId);
    if (!skin) return { ok: false, reason: 'Skin not found' };
    if (next.ownedSkins.includes(itemId)) {
      next.equippedSkin = itemId;
      return { ok: true, action: 'equipped', saveData: next };
    }
    if (!canAfford(next, skin.price)) return { ok: false, reason: 'Not enough currency' };
    next.coins -= skin.price.coins;
    next.gems -= skin.price.gems;
    next.ownedSkins.push(itemId);
    next.equippedSkin = itemId;
    return { ok: true, action: 'purchased', saveData: next };
  }

  if (category === 'weapons') {
    const upg = WEAPON_UPGRADES.find((u) => u.id === itemId);
    if (!upg) return { ok: false, reason: 'Upgrade not found' };
    const lvl = next.weaponUpgrades[itemId] || 0;
    if (lvl >= upg.maxLevel) return { ok: false, reason: 'Already at max level' };
    const price = getUpgradePrice(upg, lvl);
    if (!canAfford(next, price)) return { ok: false, reason: 'Not enough currency' };
    next.coins -= price.coins;
    next.gems -= price.gems;
    next.weaponUpgrades[itemId] = lvl + 1;
    return { ok: true, action: 'upgraded', saveData: next };
  }

  if (category === 'armor') {
    const upg = ARMOR_UPGRADES.find((u) => u.id === itemId);
    if (!upg) return { ok: false, reason: 'Armor upgrade not found' };
    const lvl = next.armorUpgrades[itemId] || 0;
    if (lvl >= upg.maxLevel) return { ok: false, reason: 'Already at max level' };
    const price = getUpgradePrice(upg, lvl);
    if (!canAfford(next, price)) return { ok: false, reason: 'Not enough currency' };
    next.coins -= price.coins;
    next.gems -= price.gems;
    next.armorUpgrades[itemId] = lvl + 1;
    return { ok: true, action: 'upgraded', saveData: next };
  }

  if (category === 'powerups') {
    const pu = POWER_UPS.find((p) => p.id === itemId);
    if (!pu) return { ok: false, reason: 'Power-up not found' };
    if (!canAfford(next, pu.price)) return { ok: false, reason: 'Not enough currency' };
    next.coins -= pu.price.coins;
    next.gems -= pu.price.gems;
    next.powerUps[itemId] = (next.powerUps[itemId] || 0) + 1;
    return { ok: true, action: 'purchased', saveData: next };
  }

  return { ok: false, reason: 'Unknown category' };
}
