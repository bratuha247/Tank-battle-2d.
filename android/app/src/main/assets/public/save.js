/**
 * save.js — Offline LocalStorage + Capacitor Preferences save/load manager.
 * Works 100% offline with zero network dependency.
 */

export const SAVE_STORAGE_KEY = 'tank_battle_2d_save_v1';

export function createDefaultSave() {
  return {
    version: 1,
    coins: 600,
    gems: 15,
    unlockedMission: 1,
    stars: {}, // { [missionId: number]: 1 | 2 | 3 }
    ownedTanks: ['olive_striker'],
    equippedTank: 'olive_striker',
    ownedSkins: ['olive'],
    equippedSkin: 'olive',
    weaponUpgrades: {
      cannon: 0,
      machineGun: 0,
      rockets: 0,
      mines: 0,
      emp: 0,
    },
    armorUpgrades: {
      hull: 0,
      shield: 0,
      autoRepair: 0,
    },
    powerUps: {
      repairKit: 2,
      shieldBoost: 1,
      damageBoost: 1,
      speedBoost: 1,
      extraLife: 0,
    },
    stats: {
      totalKills: 0,
      totalBossKills: 0,
      totalMissionsWon: 0,
      winStreakNoDeath: 0,
      bestWinStreakNoDeath: 0,
      totalCoinsEarned: 600,
      totalGemsEarned: 15,
      totalDamageDealt: 0,
      totalShotsFired: 0,
      totalCratesDestroyed: 0,
      totalBarrelsExploded: 0,
      totalPowerUpsUsed: 0,
      totalRevivesUsed: 0,
      fastestWinSeconds: 9999,
      untouchableWins: 0,
      fullHpWins: 0,
      firstLaunchCompleted: false,
    },
    achievements: {
      claimed: [],
    },
    settings: {
      sound: true,
      music: true,
      vibration: true,
      joystickMode: 'floating',
    },
    cooldowns: {
      dailyRewardAt: 0,
      adCoinsAt: 0,
      adRepairAt: 0,
      adShieldAt: 0,
    },
  };
}

function mergeDeep(base, incoming) {
  if (!incoming || typeof incoming !== 'object') return base;
  const result = Array.isArray(base) ? [...base] : { ...base };
  for (const key of Object.keys(base)) {
    const baseVal = base[key];
    const incVal = incoming[key];
    if (incVal === undefined || incVal === null) continue;
    if (
      typeof baseVal === 'object' &&
      !Array.isArray(baseVal) &&
      typeof incVal === 'object' &&
      !Array.isArray(incVal)
    ) {
      result[key] = mergeDeep(baseVal, incVal);
    } else if (Array.isArray(baseVal) && Array.isArray(incVal)) {
      result[key] = [...incVal];
    } else {
      result[key] = incVal;
    }
  }
  return result;
}

export function normalizeSave(raw) {
  const defaults = createDefaultSave();
  if (!raw || typeof raw !== 'object') return defaults;
  const merged = mergeDeep(defaults, raw);
  // Preserve dynamic maps (stars)
  if (raw.stars && typeof raw.stars === 'object') {
    merged.stars = { ...raw.stars };
  }
  merged.unlockedMission = Math.max(1, Math.min(100, Number(merged.unlockedMission) || 1));
  merged.coins = Math.max(0, Math.floor(Number(merged.coins) || 0));
  merged.gems = Math.max(0, Math.floor(Number(merged.gems) || 0));
  if (!Array.isArray(merged.ownedTanks) || merged.ownedTanks.length === 0) {
    merged.ownedTanks = ['olive_striker'];
  }
  if (!merged.ownedTanks.includes(merged.equippedTank)) {
    merged.equippedTank = merged.ownedTanks[0];
  }
  if (!Array.isArray(merged.ownedSkins) || merged.ownedSkins.length === 0) {
    merged.ownedSkins = ['olive'];
  }
  if (!merged.ownedSkins.includes(merged.equippedSkin)) {
    merged.equippedSkin = merged.ownedSkins[0];
  }
  return merged;
}

export function loadSaveData() {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return createDefaultSave();
  }
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    return normalizeSave(JSON.parse(raw));
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(saveData) {
  const normalized = normalizeSave(saveData);
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const serialized = JSON.stringify(normalized);
      window.localStorage.setItem(SAVE_STORAGE_KEY, serialized);
      // Mirror to Capacitor Preferences plugin if running inside native APK
      const prefs = window.Capacitor?.Plugins?.Preferences;
      if (prefs && typeof prefs.set === 'function') {
        prefs.set({ key: SAVE_STORAGE_KEY, value: serialized }).catch(() => {});
      }
    } catch {
      // Ignore quota errors gracefully
    }
  }
  return normalized;
}

export async function hydrateSaveFromCapacitor() {
  if (typeof window === 'undefined') return loadSaveData();
  try {
    const prefs = window.Capacitor?.Plugins?.Preferences;
    if (prefs && typeof prefs.get === 'function') {
      const res = await prefs.get({ key: SAVE_STORAGE_KEY });
      if (res && res.value) {
        const parsed = normalizeSave(JSON.parse(res.value));
        window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(parsed));
        return parsed;
      }
    }
  } catch {
    // Fallback to localStorage
  }
  return loadSaveData();
}

export function resetAllSaveData() {
  const fresh = createDefaultSave();
  persistSaveData(fresh);
  return fresh;
}

export function getTotalStarsEarned(saveData) {
  if (!saveData || !saveData.stars) return 0;
  let total = 0;
  for (const key of Object.keys(saveData.stars)) {
    total += Math.min(3, Math.max(0, Number(saveData.stars[key]) || 0));
  }
  return total;
}

export function getCompletedMissionCount(saveData) {
  if (!saveData || !saveData.stars) return 0;
  return Object.values(saveData.stars).filter((s) => Number(s) > 0).length;
}
