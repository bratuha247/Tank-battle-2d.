import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, MISSION_TYPES, calculateStarRating, getMissionById } from '../../www/missions.js';
import {
  TANKS,
  SKINS,
  WEAPON_UPGRADES,
  ARMOR_UPGRADES,
  POWER_UPS,
  getTankEffectiveStats,
  purchaseShopItem,
} from '../../www/shop.js';
import {
  ACHIEVEMENTS,
  getAchievementProgress,
  claimAchievement,
} from '../../www/achievements.js';
import { createDefaultSave, normalizeSave } from '../../www/save.js';
import { generateArenaForMission } from '../../www/game.js';
import {
  ADMOB_CONFIG,
  APP_OPEN_MAX_AGE_MS,
  APP_OPEN_MIN_INTERVAL_MS,
  shouldShowBannerOnScreen,
  isAppOpenAdFresh,
  canShowAppOpenAd,
  createRewardedSessionTracker,
  ads,
} from '../../www/ads.js';

test('campaign contains exactly 100 valid missions with bosses every 10th level', () => {
  assert.equal(MISSIONS.length, 100);
  const typesSeen = new Set<string>();
  for (let i = 1; i <= 100; i++) {
    const m = getMissionById(i);
    assert.equal(m.id, i);
    assert.ok(m.name.length > 0);
    assert.ok(m.objectiveText.length > 0);
    assert.ok(m.rewards.coins > 0);
    assert.ok(m.rewards.gems >= 1);
    typesSeen.add(m.type);
    if (i % 10 === 0) {
      assert.equal(m.type, MISSION_TYPES.BOSS);
      assert.ok(m.boss && m.boss.hp > 0);
    }
  }
  assert.equal(typesSeen.size, 8);
});

test('star rating awards 1 to 3 stars based on par time, damage ratio, and revive state', () => {
  const m1 = getMissionById(1);
  assert.equal(calculateStarRating(m1, { won: false }), 0);
  assert.equal(
    calculateStarRating(m1, { won: true, timeElapsed: 30, damageTakenRatio: 0.1, revived: false }),
    3
  );
  assert.equal(
    calculateStarRating(m1, { won: true, timeElapsed: 30, damageTakenRatio: 0.1, revived: true }),
    1
  );
  assert.equal(
    calculateStarRating(m1, { won: true, timeElapsed: 999, damageTakenRatio: 0.1, revived: false }),
    2
  );
});

test('shop catalog has >= 8 tanks, 5 weapon tracks, 3 armor tracks, >= 5 skins, 5 powerups, and purchases deduct currency', () => {
  assert.ok(TANKS.length >= 8);
  assert.equal(WEAPON_UPGRADES.length, 5);
  assert.equal(ARMOR_UPGRADES.length, 3);
  assert.ok(SKINS.length >= 5);
  assert.equal(POWER_UPS.length, 5);

  const save = createDefaultSave();
  save.coins = 2000;
  const buyTank = purchaseShopItem(save, 'tanks', 'desert_fox');
  assert.equal(buyTank.ok, true);
  assert.equal(buyTank.saveData.coins, 1550);
  assert.equal(buyTank.saveData.equippedTank, 'desert_fox');

  const stats = getTankEffectiveStats(buyTank.saveData);
  assert.equal(stats.speed, 270);
});

test('achievements catalog has >= 30 achievements and rewards can be claimed once', () => {
  assert.ok(ACHIEVEMENTS.length >= 30);
  const save = createDefaultSave();
  save.stats.totalKills = 1;
  const firstBlood = ACHIEVEMENTS.find((a) => a.id === 'first_blood')!;
  const prog = getAchievementProgress(firstBlood, save);
  assert.equal(prog.completed, true);
  assert.equal(prog.claimed, false);

  const claimRes = claimAchievement(save, 'first_blood');
  assert.equal(claimRes.ok, true);
  assert.equal(claimRes.saveData.coins, save.coins + firstBlood.reward.coins);
  const duplicateClaim = claimAchievement(claimRes.saveData, 'first_blood');
  assert.equal(duplicateClaim.ok, false);
});

test('arena generator spawns player in open non-colliding corridor across all mission types', () => {
  for (const id of [1, 3, 4, 5, 6, 7, 10, 50, 100]) {
    const m = getMissionById(id);
    const { world, playerSpawn } = generateArenaForMission(m);
    assert.equal(Boolean(world.collidesWithAny(playerSpawn.x, playerSpawn.y, 24)), false);
  }
});

test('normalizeSave safely clamps corrupted fields and preserves defaults', () => {
  const s = normalizeSave({ coins: -50, unlockedMission: 999, ownedTanks: [] });
  assert.equal(s.coins, 0);
  assert.equal(s.unlockedMission, 100);
  assert.deepEqual(s.ownedTanks, ['olive_striker']);
});

test('AdMob config enforces production real IDs and disables test mode', () => {
  assert.equal(ADMOB_CONFIG.APP_ID, 'ca-app-pub-9868489587964333~4609229072');
  assert.equal(ADMOB_CONFIG.REWARDED_ID, 'ca-app-pub-9868489587964333/9561852055');
  assert.equal(ADMOB_CONFIG.BANNER_ID, 'ca-app-pub-9868489587964333/6528494602');
  assert.equal(ADMOB_CONFIG.APP_OPEN_ID, 'ca-app-pub-9868489587964333/9885606480');
  assert.equal(ADMOB_CONFIG.IS_TESTING, false);
  for (const val of Object.values(ADMOB_CONFIG)) {
    assert.equal(String(val).includes('3940256099942544'), false);
  }
});

test('Banner policy allows menus only and blocks loading and active gameplay', () => {
  for (const menuScreen of ['intro', 'menu', 'missionMap', 'shop', 'achievements', 'settings']) {
    assert.equal(shouldShowBannerOnScreen(menuScreen), true);
  }
  assert.equal(shouldShowBannerOnScreen('loading'), false);
  assert.equal(shouldShowBannerOnScreen('gameplay'), false);
});

test('Rewarded tracker grants reward strictly once on earn and never on early close', async () => {
  const skipped = createRewardedSessionTracker();
  skipped.markClosed();
  assert.equal(skipped.consumeReward().rewarded, false);

  const earned = createRewardedSessionTracker();
  assert.equal(earned.markEarned({ type: 'coins', amount: 500 }), true);
  const first = earned.consumeReward();
  const second = earned.consumeReward();
  assert.equal(first.rewarded, true);
  assert.equal(second.rewarded, false);

  const res = await ads.showRewardedAd('coins');
  assert.equal(res.rewarded, false);
});

test('App Open policy enforces 4h freshness, cooldowns, and blocks tutorial/gameplay/consecutive ads', () => {
  const now = 1_700_000_000_000;
  assert.equal(isAppOpenAdFresh(now - 1000, now), true);
  assert.equal(isAppOpenAdFresh(now - APP_OPEN_MAX_AGE_MS - 1, now), false);

  const validBase = {
    hasNativeSdk: true,
    initialized: true,
    isOnline: true,
    screen: 'intro',
    isGameplayActive: false,
    isFirstTimeTutorial: false,
    isModalBlocking: false,
    isAnyFullscreenAdShowing: false,
    isRewardedInFlight: false,
    isLoaded: true,
    loadedAtMs: now - 5000,
    lastAppOpenShownAt: 0,
    lastFullscreenAdClosedAt: 0,
    nowMs: now,
  };

  assert.equal(canShowAppOpenAd(validBase), true);
  assert.equal(canShowAppOpenAd({ ...validBase, screen: 'gameplay' }), false);
  assert.equal(canShowAppOpenAd({ ...validBase, isGameplayActive: true }), false);
  assert.equal(canShowAppOpenAd({ ...validBase, isFirstTimeTutorial: true }), false);
  assert.equal(canShowAppOpenAd({ ...validBase, isOnline: false }), false);
  assert.equal(canShowAppOpenAd({ ...validBase, loadedAtMs: now - APP_OPEN_MAX_AGE_MS }), false);
  assert.equal(
    canShowAppOpenAd({ ...validBase, lastAppOpenShownAt: now - (APP_OPEN_MIN_INTERVAL_MS - 1000) }),
    false
  );
  assert.equal(canShowAppOpenAd({ ...validBase, lastFullscreenAdClosedAt: now - 5000 }), false);
});
