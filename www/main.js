/**
 * main.js — Application entry point, screen lifecycle, keyboard/multitouch input hub,
 * Capacitor Android back-button & orientation integration, and 60 FPS requestAnimationFrame loop.
 */

import { getMissionById } from './missions.js';
import {
  loadSaveData,
  hydrateSaveFromCapacitor,
  persistSaveData,
} from './save.js';
import { audio } from './audio.js';
import { ads } from './ads.js';
import { TankGameEngine } from './game.js';
import { GameUI } from './ui.js';

export function bootTankBattleGame(rootElement) {
  if (!rootElement) return null;

  let saveData = loadSaveData();
  audio.applySettings(saveData.settings);

  // Initialize UI & Engine
  let engine = null;
  let ui = null;

  const handleSaveUpdated = (nextSave) => {
    saveData = persistSaveData(nextSave);
    if (ui) {
      ui.saveData = saveData;
      ui.refreshCurrencyBadges();
    }
  };

  const launchMission = (missionId) => {
    const mission = getMissionById(missionId);
    ui.selectedMissionId = mission.id;
    ui.hideCombatModals();
    ui.showScreen('gameplay');
    engine.resize(window.innerWidth, window.innerHeight);
    engine.startMission(mission, saveData);
    audio.ensureContext();
    if (saveData.settings.music) {
      audio.stopMusic();
      audio.startMusic('combat');
    }
    // Blur focused buttons so Spacebar/Enter don't re-click UI
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    engine.canvas.focus?.();
  };

  const togglePause = () => {
    if (!engine.running || engine.ended) return;
    const nextPaused = !engine.paused;
    engine.setPaused(nextPaused);
    ui.showPauseModal(nextPaused);
  };

  const onMissionEnd = (result) => {
    if (result.won) {
      const m = result.mission;
      const prevStars = saveData.stars[m.id] || 0;
      const firstClear = prevStars === 0;
      const rewardCoins = (firstClear ? m.rewards.coins : Math.round(m.rewards.coins * 0.45)) + (result.coinsCollected || 0);
      const rewardGems = firstClear ? m.rewards.gems : result.stars > prevStars ? 1 : 0;

      saveData.coins += rewardCoins;
      saveData.gems += rewardGems;
      saveData.stars[m.id] = Math.max(prevStars, result.stars);
      if (m.id >= saveData.unlockedMission && m.id < 100) {
        saveData.unlockedMission = m.id + 1;
      }

      saveData.stats.totalKills += result.kills;
      saveData.stats.totalBossKills += result.bossKills || 0;
      saveData.stats.totalMissionsWon += 1;
      saveData.stats.totalCoinsEarned += rewardCoins;
      saveData.stats.totalGemsEarned += rewardGems;
      saveData.stats.totalDamageDealt += result.damageDealt || 0;
      saveData.stats.totalShotsFired += result.shotsFired || 0;
      saveData.stats.totalCratesDestroyed += result.cratesDestroyed || 0;
      saveData.stats.totalBarrelsExploded += result.barrelsExploded || 0;
      saveData.stats.totalPowerUpsUsed += result.powerUpsUsed || 0;
      if (result.timeElapsed < saveData.stats.fastestWinSeconds) {
        saveData.stats.fastestWinSeconds = result.timeElapsed;
      }
      if (result.untouchable) saveData.stats.untouchableWins += 1;
      if (result.fullHp) saveData.stats.fullHpWins += 1;
      if (!result.revived) {
        saveData.stats.winStreakNoDeath += 1;
        saveData.stats.bestWinStreakNoDeath = Math.max(
          saveData.stats.bestWinStreakNoDeath,
          saveData.stats.winStreakNoDeath
        );
      }

      saveData = persistSaveData(saveData);
      ui.saveData = saveData;
      ui.refreshCurrencyBadges();
      ui.showMissionVictory(result, rewardCoins, rewardGems);
    } else {
      saveData.stats.totalKills += result.kills || 0;
      saveData.stats.totalDamageDealt += result.damageDealt || 0;
      saveData.stats.winStreakNoDeath = 0;
      saveData = persistSaveData(saveData);
      ui.saveData = saveData;
      ui.showMissionFailed(result);
    }
  };

  // Construct UI shell first so canvas exists in DOM
  ui = new GameUI(rootElement, saveData, null, audio, {
    onLaunchMission: launchMission,
    onTogglePause: togglePause,
    onResume: () => {
      engine.setPaused(false);
      ui.showPauseModal(false);
    },
    onSaveUpdated: handleSaveUpdated,
  });

  const canvas = rootElement.querySelector('#game-canvas');
  engine = new TankGameEngine(canvas, audio, {
    onHudUpdate: (hud) => ui.updateGameplayHud(hud),
    onMissionEnd,
    onPowerUpUsed: handleSaveUpdated,
  });
  ui.engine = engine;

  // Hydrate Capacitor Preferences asynchronously without blocking offline startup
  hydrateSaveFromCapacitor().then((hydrated) => {
    saveData = hydrated;
    ui.saveData = saveData;
    audio.applySettings(saveData.settings);
    ui.refreshCurrencyBadges();
  });

  // Lock landscape on Android WebView / ScreenOrientation if permitted
  try {
    window.screen?.orientation?.lock?.('landscape').catch?.(() => {});
  } catch {
    // Ignore unsupported browser lock
  }

  // Android Hardware Back Button handling (Capacitor App plugin)
  const capApp = window.Capacitor?.Plugins?.App;
  if (capApp && typeof capApp.addListener === 'function') {
    capApp.addListener('backButton', () => {
      if (ui.currentScreen === 'gameplay') {
        if (!engine.ended) togglePause();
        else {
          engine.stop();
          ui.hideCombatModals();
          ui.showScreen('missionMap');
        }
      } else if (ui.currentScreen !== 'intro' && ui.currentScreen !== 'menu') {
        ui.showScreen('intro');
      } else {
        capApp.exitApp?.();
      }
    });
  }

  /* ---- INPUT HUB: KEYBOARD + MOUSE + MULTITOUCH JOYSTICK & FIRE ---- */
  const keysHeld = new Set();

  const syncKeyboardAxes = () => {
    let x = 0;
    let y = 0;
    if (keysHeld.has('KeyA') || keysHeld.has('ArrowLeft')) x -= 1;
    if (keysHeld.has('KeyD') || keysHeld.has('ArrowRight')) x += 1;
    if (keysHeld.has('KeyW') || keysHeld.has('ArrowUp')) y -= 1;
    if (keysHeld.has('KeyS') || keysHeld.has('ArrowDown')) y += 1;
    engine.input.moveX = x;
    engine.input.moveY = y;
    engine.input.firePrimary = keysHeld.has('Space') || mouseButtons.left;
    engine.input.fireMg = keysHeld.has('ShiftLeft') || keysHeld.has('ShiftRight') || mouseButtons.right;
  };

  const mouseButtons = { left: false, right: false };

  const clearAllHeldInputs = () => {
    keysHeld.clear();
    mouseButtons.left = false;
    mouseButtons.right = false;
    engine.input.moveX = 0;
    engine.input.moveY = 0;
    engine.input.firePrimary = false;
    engine.input.fireMg = false;
  };

  const isFirstTimeTutorial = () =>
    !saveData.stats?.firstLaunchCompleted &&
    (saveData.stats?.totalMissionsWon || 0) === 0 &&
    (saveData.unlockedMission || 1) <= 1 &&
    Object.keys(saveData.stars || {}).length === 0;

  const isAnyModalBlocking = () => {
    const dialogModal = rootElement.querySelector('#modal-dialog');
    return Boolean(dialogModal && !dialogModal.classList.contains('hidden'));
  };

  ads.setLifecycleHooks({
    onAdPauseAudio: () => {
      clearAllHeldInputs();
      audio.stopMusic();
    },
    onAdResumeAudio: () => {
      if (saveData.settings.music && ui.currentScreen !== 'gameplay' && !audio.musicTimer) {
        audio.startMusic('menu');
      }
    },
  });
  ads.initialize().catch(() => {});

  const tryShowAppOpenAd = () => {
    ads
      .maybeShowAppOpen({
        screen: ui.currentScreen,
        isGameplayActive: ui.currentScreen === 'gameplay' || (engine.running && !engine.ended),
        isFirstTimeTutorial: isFirstTimeTutorial(),
        isModalBlocking: isAnyModalBlocking(),
      })
      .catch(() => {});
  };

  let wasBackgrounded = false;
  let lastResumeCheckAt = 0;
  const handleForegroundReturn = () => {
    const now = Date.now();
    if (now - lastResumeCheckAt < 1200) return;
    lastResumeCheckAt = now;
    tryShowAppOpenAd();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      wasBackgrounded = true;
      clearAllHeldInputs();
    } else if (wasBackgrounded) {
      wasBackgrounded = false;
      handleForegroundReturn();
    }
  };

  window.addEventListener('blur', clearAllHeldInputs);
  document.addEventListener('visibilitychange', onVisibilityChange);
  if (capApp && typeof capApp.addListener === 'function') {
    capApp.addListener('appStateChange', (state) => {
      if (state && !state.isActive) {
        wasBackgrounded = true;
        clearAllHeldInputs();
      } else if (state && state.isActive && wasBackgrounded) {
        wasBackgrounded = false;
        handleForegroundReturn();
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    // Unlock Web Audio on first gesture
    audio.ensureContext();
    if (saveData.settings.music && !audio.musicTimer) {
      audio.startMusic(ui.currentScreen === 'gameplay' ? 'combat' : 'menu');
    }

    if (ui.currentScreen === 'intro' || ui.currentScreen === 'menu') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        ui.showScreen('missionMap');
      }
      return;
    }

    if (ui.currentScreen === 'gameplay') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.code === 'KeyM') {
        saveData.settings.sound = !saveData.settings.sound;
        saveData.settings.music = saveData.settings.sound;
        audio.applySettings(saveData.settings);
        persistSaveData(saveData);
        ui.updateMuteIcon();
        return;
      }
      if (e.code === 'KeyR' && engine.paused) {
        ui.hideCombatModals();
        launchMission(ui.selectedMissionId);
        return;
      }
      if (e.code === 'KeyQ') engine.triggerOneShotAction('rocket');
      if (e.code === 'KeyE') engine.triggerOneShotAction('mine');
      if (e.code === 'KeyF') engine.triggerOneShotAction('emp');
      if (e.code === 'Digit1') engine.usePowerUp('repairKit');
      if (e.code === 'Digit2') engine.usePowerUp('shieldBoost');
      if (e.code === 'Digit3') engine.usePowerUp('damageBoost');
      if (e.code === 'Digit4') engine.usePowerUp('speedBoost');

      keysHeld.add(e.code);
      syncKeyboardAxes();
    }
  });

  window.addEventListener('keyup', (e) => {
    keysHeld.delete(e.code);
    syncKeyboardAxes();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    engine.input.hasAimTarget = true;
    engine.input.aimScreenX = e.clientX - rect.left;
    engine.input.aimScreenY = e.clientY - rect.top;
  });

  canvas.addEventListener('mousedown', (e) => {
    audio.unlockByGesture();
    const rect = canvas.getBoundingClientRect();
    engine.input.hasAimTarget = true;
    engine.input.aimScreenX = e.clientX - rect.left;
    engine.input.aimScreenY = e.clientY - rect.top;
    if (e.button === 0) mouseButtons.left = true;
    if (e.button === 2) mouseButtons.right = true;
    syncKeyboardAxes();
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseButtons.left = false;
    if (e.button === 2) mouseButtons.right = false;
    syncKeyboardAxes();
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Multitouch Virtual Joystick (Left half) + Fire Button (Right)
  const joyZone = rootElement.querySelector('#touch-joystick-zone');
  const joyKnob = rootElement.querySelector('#joystick-knob');
  const fireBtn = rootElement.querySelector('#btn-act-fire');
  let joyTouchId = null;
  let joyOrigin = { x: 0, y: 0 };
  const joyMaxRadius = 46;

  const updateJoystick = (clientX, clientY) => {
    const dx = clientX - joyOrigin.x;
    const dy = clientY - joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(joyMaxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    engine.input.moveX = dist > 6 ? kx / joyMaxRadius : 0;
    engine.input.moveY = dist > 6 ? ky / joyMaxRadius : 0;
    engine.input.hasAimTarget = false; // Use smooth auto-aim on touch!
  };

  const resetJoystick = () => {
    joyTouchId = null;
    joyKnob.style.transform = 'translate(0px, 0px)';
    engine.input.moveX = 0;
    engine.input.moveY = 0;
  };

  joyZone.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      audio.unlockByGesture();
      if (joyTouchId !== null) return;
      const touch = e.changedTouches[0];
      joyTouchId = touch.identifier;
      const rect = joyZone.getBoundingClientRect();
      joyOrigin = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
      updateJoystick(touch.clientX, touch.clientY);
    },
    { passive: false }
  );

  joyZone.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) {
        if (touch.identifier === joyTouchId) {
          updateJoystick(touch.clientX, touch.clientY);
        }
      }
    },
    { passive: false }
  );

  joyZone.addEventListener('touchend', (e) => {
    for (const touch of e.changedTouches) {
      if (touch.identifier === joyTouchId) resetJoystick();
    }
  });
  joyZone.addEventListener('touchcancel', resetJoystick);

  fireBtn.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      audio.unlockByGesture();
      engine.input.hasAimTarget = false;
      engine.input.firePrimary = true;
    },
    { passive: false }
  );
  fireBtn.addEventListener('touchend', (e) => {
    e.preventDefault();
    engine.input.firePrimary = false;
  });
  fireBtn.addEventListener('mousedown', () => {
    engine.input.hasAimTarget = false;
    engine.input.firePrimary = true;
  });
  fireBtn.addEventListener('mouseup', () => {
    engine.input.firePrimary = false;
  });

  // Resize listener
  const onResize = () => {
    engine.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  // Main 60 FPS Simulation Loop (active only during gameplay)
  let lastFrame = performance.now();
  let rafId = 0;
  const loop = (now) => {
    if (ui.currentScreen !== 'gameplay') {
      rafId = 0;
      return;
    }
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    engine.step(rawDt);
    rafId = requestAnimationFrame(loop);
  };

  const ensureGameplayLoop = () => {
    if (!rafId) {
      lastFrame = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  };

  // Hook launchMission to start the simulation RAF
  const origLaunch = launchMission;
  const launchWithLoop = (id) => {
    origLaunch(id);
    ensureGameplayLoop();
  };
  ui.callbacks.onLaunchMission = launchWithLoop;

  // Loading sequence -> Intro (or immediate ?autostart=1 straight to Mission 1)
  const params = new URLSearchParams(window.location.search);
  const autoStart = params.get('autostart') === '1';

  if (autoStart) {
    ui.setLoadingProgress(100);
    launchWithLoop(1);
  } else {
    let pct = 0;
    const loadTimer = setInterval(() => {
      pct += 25;
      ui.setLoadingProgress(pct);
      if (pct >= 100) {
        clearInterval(loadTimer);
        setTimeout(async () => {
          const skipInitialAppOpen = isFirstTimeTutorial();
          if (ads.getPlugin() && ads.isOnline() && !skipInitialAppOpen) {
            await Promise.race([
              ads.ensureInitialized().then((ok) => (ok ? ads.loadAppOpen() : false)),
              new Promise((r) => setTimeout(r, 2200)),
            ]).catch(() => {});
          }
          ui.showScreen('intro');
          if (skipInitialAppOpen) {
            saveData.stats.firstLaunchCompleted = true;
            saveData = persistSaveData(saveData);
            ui.saveData = saveData;
          } else {
            tryShowAppOpenAd();
          }
        }, 60);
      }
    }, 50);
  }

  return () => {
    cancelAnimationFrame(rafId);
    ui.stopIntroAnimation();
    audio.stopMusic();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('blur', clearAllHeldInputs);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

// Auto-boot when loaded directly by www/index.html inside Capacitor Android APK
if (typeof document !== 'undefined') {
  const standaloneMount = document.getElementById('tank-battle-standalone-root');
  if (standaloneMount) {
    bootTankBattleGame(standaloneMount);
  }
}
