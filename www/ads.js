/**
 * ads.js — Official Google AdMob SDK Integration (@capacitor-community/admob).
 *
 * Implements:
 * 1. Banner Ads (bottom of menus, automatically hidden during active gameplay)
 * 2. Rewarded Video Ads (Shop rewards + Mission Failed Revive, strict SDK earn verification)
 * 3. App Open Ads (on launch / foreground return, respecting 4h freshness & frequency rules)
 *
 * OFFLINE & POLICY SAFE:
 * - Zero test IDs in configuration (IS_TESTING: false).
 * - Zero simulated ads or fake reward fallbacks.
 * - Rewards granted ONLY after SDK confirms reward earned; duplicates prevented.
 * - 100% non-blocking when offline or outside native Android APK.
 */

export const ADMOB_CONFIG = {
  APP_ID: 'ca-app-pub-9868489587964333~4609229072',
  BANNER_ID: 'ca-app-pub-9868489587964333/6528494602',
  REWARDED_ID: 'ca-app-pub-9868489587964333/9561852055',
  APP_OPEN_ID: 'ca-app-pub-9868489587964333/9885606480',
  IS_TESTING: false,
};

export const AD_COOLDOWNS_MS = {
  BONUS_COINS: 12 * 60 * 60 * 1000, // 12 hours
  FREE_REPAIR: 4 * 60 * 60 * 1000, // 4 hours
  FREE_SHIELD: 4 * 60 * 60 * 1000, // 4 hours
};

export const APP_OPEN_MAX_AGE_MS = 4 * 60 * 60 * 1000; // AdMob 4-hour freshness window
export const APP_OPEN_MIN_INTERVAL_MS = 120 * 1000; // 2 min cooldown between App Open displays
export const POST_FULLSCREEN_AD_GAP_MS = 45 * 1000; // Never show App Open right after Rewarded/App Open

export const MENU_BANNER_SCREENS = new Set([
  'intro',
  'menu',
  'missionMap',
  'shop',
  'achievements',
  'settings',
]);

/** Pure helper: Banner is permitted only on menu screens, never during loading or gameplay. */
export function shouldShowBannerOnScreen(screenName) {
  return MENU_BANNER_SCREENS.has(screenName);
}

/** Pure helper: AdMob App Open ads expire 4 hours after load. */
export function isAppOpenAdFresh(loadedAtMs, nowMs = Date.now()) {
  if (!loadedAtMs || loadedAtMs <= 0) return false;
  const age = nowMs - loadedAtMs;
  return age >= 0 && age < APP_OPEN_MAX_AGE_MS;
}

/** Pure policy gate for App Open Ads. */
export function canShowAppOpenAd(ctx) {
  const {
    hasNativeSdk = false,
    initialized = false,
    isOnline = false,
    screen = 'loading',
    isGameplayActive = false,
    isFirstTimeTutorial = false,
    isModalBlocking = false,
    isAnyFullscreenAdShowing = false,
    isRewardedInFlight = false,
    isLoaded = false,
    loadedAtMs = 0,
    lastAppOpenShownAt = 0,
    lastFullscreenAdClosedAt = 0,
    nowMs = Date.now(),
  } = ctx || {};

  if (!hasNativeSdk || !initialized || !isOnline) return false;
  if (screen === 'loading' || screen === 'gameplay' || isGameplayActive) return false;
  if (isFirstTimeTutorial || isModalBlocking) return false;
  if (isAnyFullscreenAdShowing || isRewardedInFlight) return false;
  if (!isLoaded || !isAppOpenAdFresh(loadedAtMs, nowMs)) return false;
  if (lastAppOpenShownAt > 0 && nowMs - lastAppOpenShownAt < APP_OPEN_MIN_INTERVAL_MS) {
    return false;
  }
  if (
    lastFullscreenAdClosedAt > 0 &&
    nowMs - lastFullscreenAdClosedAt < POST_FULLSCREEN_AD_GAP_MS
  ) {
    return false;
  }
  return true;
}

/** Pure single-show tracker preventing duplicate or unearned rewarded grants. */
export function createRewardedSessionTracker() {
  let rewardEarned = false;
  let rewardConsumed = false;
  let rewardPayload = null;
  let closed = false;

  return {
    /** @param {{ type?: string; amount?: number } | null | undefined} [rewardItem] */
    markEarned(rewardItem) {
      if (closed || rewardConsumed) return false;
      rewardEarned = true;
      rewardPayload = rewardItem ?? { type: 'coins', amount: 1 };
      return true;
    },
    markClosed() {
      closed = true;
    },
    consumeReward() {
      if (!rewardEarned || rewardConsumed) {
        return { rewarded: false, reward: null };
      }
      rewardConsumed = true;
      return { rewarded: true, reward: rewardPayload };
    },
    hasEarned() {
      return rewardEarned;
    },
    isConsumed() {
      return rewardConsumed;
    },
  };
}

class AdManager {
  constructor() {
    this.initialized = false;
    this.initializePromise = null;
    this.nativeAvailable = false;
    this.listenersAttached = false;
    this.onlineListenersAttached = false;

    this.currentScreen = 'loading';
    this.bannerCreated = false;
    this.bannerVisible = false;
    this.bannerLoading = false;
    this.bannerHeightPx = 0;

    // Rewarded state
    this.rewardedLoaded = false;
    this.rewardedLoading = false;
    this.rewardedInFlight = false;
    this.rewardedState = 'idle'; // idle | loading | ready | showing | unavailable
    this.rewardedPreparePromise = null;
    this.activeRewardSession = null;

    // App Open state
    this.appOpenLoaded = false;
    this.appOpenLoading = false;
    this.appOpenShowing = false;
    this.appOpenLoadedAt = 0;
    this.lastAppOpenShownAt = 0;
    this.lastFullscreenAdClosedAt = 0;
    this.appOpenLoadPromise = null;

    // Subscribers & audio/lifecycle hooks
    this.subscribers = new Set();
    this.lifecycleHooks = {
      onAdPauseAudio: null,
      onAdResumeAudio: null,
    };
  }

  setLifecycleHooks(hooks) {
    this.lifecycleHooks = { ...this.lifecycleHooks, ...(hooks || {}) };
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  notifyStateChange() {
    const snapshot = this.getStatusSnapshot();
    for (const fn of this.subscribers) {
      try {
        fn(snapshot);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  getPlugin() {
    if (typeof window === 'undefined') return null;
    return window.Capacitor?.Plugins?.AdMob || null;
  }

  hasNativeSdk() {
    return Boolean(this.getPlugin() && this.nativeAvailable);
  }

  isOnline() {
    if (typeof navigator === 'undefined') return false;
    return navigator.onLine !== false;
  }

  getRewardedStatus() {
    if (!this.isOnline()) return 'offline';
    if (!this.getPlugin()) return 'no-sdk';
    if (this.rewardedInFlight && this.rewardedState === 'showing') return 'showing';
    if (this.rewardedLoading || this.rewardedState === 'loading') return 'loading';
    if (this.rewardedLoaded) return 'ready';
    if (!this.initialized) return 'initializing';
    return this.rewardedState;
  }

  isRewardedAvailable() {
    if (!this.isOnline()) return false;
    return this.hasNativeSdk();
  }

  isRewardedLoading() {
    return this.rewardedLoading || this.rewardedState === 'loading';
  }

  isAnyFullscreenAdShowing() {
    return (
      this.appOpenShowing ||
      (this.rewardedInFlight && this.rewardedState === 'showing')
    );
  }

  getStatusSnapshot() {
    return {
      initialized: this.initialized,
      nativeAvailable: this.nativeAvailable,
      online: this.isOnline(),
      bannerVisible: this.bannerVisible,
      bannerHeightPx: this.bannerHeightPx,
      rewardedState: this.rewardedState,
      rewardedLoaded: this.rewardedLoaded,
      rewardedLoading: this.rewardedLoading,
      rewardedInFlight: this.rewardedInFlight,
      appOpenLoaded: this.appOpenLoaded,
      appOpenLoading: this.appOpenLoading,
      appOpenShowing: this.appOpenShowing,
    };
  }

  attachConnectivityListeners() {
    if (this.onlineListenersAttached || typeof window === 'undefined') return;
    this.onlineListenersAttached = true;

    window.addEventListener('online', () => {
      this.notifyStateChange();
      this.ensureInitialized().then((ok) => {
        if (!ok) return;
        this.syncBannerForScreen(this.currentScreen);
        if (!this.rewardedLoaded && !this.rewardedLoading) {
          this.preloadRewarded().catch(() => {});
        }
        if (!this.appOpenLoaded && !this.appOpenLoading) {
          this.loadAppOpen().catch(() => {});
        }
      });
    });

    window.addEventListener('offline', () => {
      this.bannerVisible = false;
      this.setBannerHeight(0);
      if (this.bannerCreated) {
        const plugin = this.getPlugin();
        plugin?.hideBanner?.().catch(() => {});
      }
      this.notifyStateChange();
    });
  }

  async ensureInitialized() {
    if (this.initialized) return this.nativeAvailable;
    return this.initialize();
  }

  async initialize() {
    this.attachConnectivityListeners();
    if (this.initialized) return this.nativeAvailable;
    if (this.initializePromise) return this.initializePromise;

    const plugin = this.getPlugin();
    if (!plugin) {
      this.initialized = true;
      this.nativeAvailable = false;
      this.rewardedState = 'unavailable';
      this.notifyStateChange();
      return false;
    }

    this.initializePromise = (async () => {
      try {
        await plugin.initialize({
          requestTrackingAuthorization: false,
          testingDevices: [],
          initializeForTesting: ADMOB_CONFIG.IS_TESTING,
        });
        this.nativeAvailable = true;
        this.initialized = true;
        this.attachListeners(plugin);
        this.notifyStateChange();

        if (this.isOnline()) {
          this.preloadRewarded().catch(() => {});
          this.loadAppOpen().catch(() => {});
          if (shouldShowBannerOnScreen(this.currentScreen)) {
            this.syncBannerForScreen(this.currentScreen).catch(() => {});
          }
        }
        return true;
      } catch {
        this.initialized = false;
        this.nativeAvailable = false;
        this.rewardedLoaded = false;
        this.rewardedState = 'unavailable';
        this.notifyStateChange();
        return false;
      } finally {
        this.initializePromise = null;
      }
    })();

    return this.initializePromise;
  }

  attachListeners(plugin) {
    if (this.listenersAttached || typeof plugin.addListener !== 'function') return;
    this.listenersAttached = true;

    // ---- Banner Events ----
    plugin.addListener('bannerAdLoaded', () => {
      this.bannerLoading = false;
      this.bannerCreated = true;
      if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
        this.hideBanner().catch(() => {});
      } else {
        this.bannerVisible = true;
      }
      this.notifyStateChange();
    });

    plugin.addListener('bannerAdFailedToLoad', () => {
      this.bannerLoading = false;
      this.bannerCreated = false;
      this.bannerVisible = false;
      this.setBannerHeight(0);
      this.notifyStateChange();
    });

    plugin.addListener('bannerAdSizeChanged', (size) => {
      const h = Math.max(0, Math.round(Number(size?.height) || 0));
      if (
        h > 0 &&
        shouldShowBannerOnScreen(this.currentScreen) &&
        !this.isAnyFullscreenAdShowing()
      ) {
        this.bannerCreated = true;
        this.bannerVisible = true;
        this.setBannerHeight(h);
      } else {
        if (h > 0 && !shouldShowBannerOnScreen(this.currentScreen)) {
          this.hideBanner().catch(() => {});
        }
        this.bannerVisible = false;
        this.setBannerHeight(0);
      }
      this.notifyStateChange();
    });

    // ---- Rewarded Video Events ----
    plugin.addListener('onRewardedVideoAdLoaded', () => {
      this.rewardedLoading = false;
      this.rewardedLoaded = true;
      if (!this.rewardedInFlight) this.rewardedState = 'ready';
      this.notifyStateChange();
    });

    plugin.addListener('onRewardedVideoAdFailedToLoad', () => {
      this.rewardedLoading = false;
      this.rewardedLoaded = false;
      if (!this.rewardedInFlight) this.rewardedState = 'unavailable';
      this.notifyStateChange();
    });

    plugin.addListener('onRewardedVideoAdShowed', () => {
      this.rewardedState = 'showing';
      this.notifyStateChange();
    });

    plugin.addListener('onRewardedVideoAdReward', (rewardItem) => {
      if (this.activeRewardSession) {
        this.activeRewardSession.tracker.markEarned(rewardItem);
      }
    });

    plugin.addListener('onRewardedVideoAdDismissed', () => {
      this.rewardedLoaded = false;
      this.lastFullscreenAdClosedAt = Date.now();
      if (this.activeRewardSession) {
        this.activeRewardSession.onDismissed();
      }
    });

    plugin.addListener('onRewardedVideoAdFailedToShow', (err) => {
      this.rewardedLoaded = false;
      this.lastFullscreenAdClosedAt = Date.now();
      if (this.activeRewardSession) {
        this.activeRewardSession.onFailedToShow(err?.message || 'Failed to show rewarded ad.');
      }
    });

    // ---- App Open Events ----
    plugin.addListener('appOpenAdLoaded', () => {
      this.appOpenLoading = false;
      this.appOpenLoaded = true;
      this.appOpenLoadedAt = Date.now();
      this.notifyStateChange();
    });

    plugin.addListener('appOpenAdFailedToLoad', () => {
      this.appOpenLoading = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.notifyStateChange();
    });

    plugin.addListener('appOpenAdOpened', () => {
      this.appOpenShowing = true;
      this.hideBanner().catch(() => {});
      this.lifecycleHooks.onAdPauseAudio?.();
      this.notifyStateChange();
    });

    plugin.addListener('appOpenAdClosed', () => {
      this.appOpenShowing = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.lastAppOpenShownAt = Date.now();
      this.lastFullscreenAdClosedAt = this.lastAppOpenShownAt;
      this.lifecycleHooks.onAdResumeAudio?.();
      this.syncBannerForScreen(this.currentScreen).catch(() => {});
      this.notifyStateChange();
      if (this.isOnline()) {
        this.loadAppOpen().catch(() => {});
      }
    });

    plugin.addListener('appOpenAdFailedToShow', () => {
      this.appOpenShowing = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.lifecycleHooks.onAdResumeAudio?.();
      this.syncBannerForScreen(this.currentScreen).catch(() => {});
      this.notifyStateChange();
    });
  }

  /* ==================== BANNER ADS ==================== */

  setBannerHeight(px) {
    const height = Math.max(0, Math.ceil(Number(px) || 0));
    this.bannerHeightPx = height;
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--tb-banner-height', `${height}px`);
      document.body.classList.toggle('tb-banner-visible', height > 0);
    }
  }

  async syncBannerForScreen(screenName) {
    this.currentScreen = screenName || 'intro';
    if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
      await this.hideBanner();
      return;
    }

    const plugin = this.getPlugin();
    if (!plugin || !this.isOnline()) {
      this.setBannerHeight(0);
      return;
    }

    const ready = await this.ensureInitialized();
    if (!ready || !shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
      await this.hideBanner();
      return;
    }

    try {
      if (this.bannerCreated) {
        if (!this.bannerVisible) {
          await plugin.resumeBanner();
          this.bannerVisible = true;
          this.notifyStateChange();
        }
        return;
      }

      if (this.bannerLoading) return;
      this.bannerLoading = true;
      await plugin.showBanner({
        adId: ADMOB_CONFIG.BANNER_ID,
        adSize: 'ADAPTIVE_BANNER',
        position: 'BOTTOM_CENTER',
        margin: 0,
        isTesting: ADMOB_CONFIG.IS_TESTING,
        npa: false,
      });
      this.bannerCreated = true;
      if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
        await this.hideBanner();
      }
    } catch {
      this.bannerLoading = false;
      this.bannerVisible = false;
      this.setBannerHeight(0);
      this.notifyStateChange();
    }
  }

  async hideBanner() {
    this.bannerVisible = false;
    this.setBannerHeight(0);
    const plugin = this.getPlugin();
    if (!plugin || !this.bannerCreated) return;
    try {
      await plugin.hideBanner();
    } catch {
      this.bannerCreated = false;
    }
    this.notifyStateChange();
  }

  /* ==================== REWARDED ADS ==================== */

  async preloadRewarded() {
    if (!this.isOnline()) {
      this.rewardedLoaded = false;
      this.rewardedLoading = false;
      this.rewardedState = 'unavailable';
      this.notifyStateChange();
      return false;
    }

    const plugin = this.getPlugin();
    if (!plugin) {
      this.rewardedLoaded = false;
      this.rewardedState = 'unavailable';
      this.notifyStateChange();
      return false;
    }

    const ready = await this.ensureInitialized();
    if (!ready) {
      this.rewardedLoaded = false;
      this.rewardedState = 'unavailable';
      this.notifyStateChange();
      return false;
    }

    if (this.rewardedLoaded) {
      this.rewardedState = 'ready';
      return true;
    }

    if (this.rewardedPreparePromise) {
      return this.rewardedPreparePromise;
    }

    this.rewardedLoading = true;
    this.rewardedState = 'loading';
    this.notifyStateChange();

    this.rewardedPreparePromise = (async () => {
      try {
        await plugin.prepareRewardVideoAd({
          adId: ADMOB_CONFIG.REWARDED_ID,
          isTesting: ADMOB_CONFIG.IS_TESTING,
          npa: false,
        });
        this.rewardedLoaded = true;
        this.rewardedLoading = false;
        if (!this.rewardedInFlight) this.rewardedState = 'ready';
        this.notifyStateChange();
        return true;
      } catch {
        this.rewardedLoaded = false;
        this.rewardedLoading = false;
        if (!this.rewardedInFlight) this.rewardedState = 'unavailable';
        this.notifyStateChange();
        return false;
      } finally {
        this.rewardedPreparePromise = null;
      }
    })();

    return this.rewardedPreparePromise;
  }

  async showRewardedAd(placement) {
    if (!this.isOnline()) {
      return {
        rewarded: false,
        reason: 'No internet connection. Connect to the internet to watch a rewarded ad.',
      };
    }

    const plugin = this.getPlugin();
    if (!plugin) {
      return {
        rewarded: false,
        reason: 'Real AdMob rewarded ads require the Android APK build.',
      };
    }

    if (this.rewardedInFlight) {
      return {
        rewarded: false,
        reason: 'Rewarded ad is already loading or playing.',
      };
    }

    this.rewardedInFlight = true;
    this.notifyStateChange();

    try {
      const okInit = await this.ensureInitialized();
      if (!okInit || !this.nativeAvailable) {
        this.rewardedState = 'unavailable';
        return {
          rewarded: false,
          reason: 'AdMob SDK could not be initialized.',
        };
      }

      if (!this.rewardedLoaded) {
        const loaded = await this.preloadRewarded();
        if (!loaded) {
          this.rewardedState = 'unavailable';
          return {
            rewarded: false,
            reason: 'Rewarded ad failed to load. Please try again later.',
          };
        }
      }

      this.rewardedLoaded = false;
      this.rewardedState = 'showing';
      this.lifecycleHooks.onAdPauseAudio?.();
      await this.hideBanner();
      this.notifyStateChange();

      const tracker = createRewardedSessionTracker();

      const outcome = await new Promise((resolve) => {
        let settled = false;
        let safetyTimer = null;
        let dismissFallbackTimer = null;

        const finalize = (result) => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          clearTimeout(dismissFallbackTimer);
          tracker.markClosed();
          this.activeRewardSession = null;
          resolve(result);
        };

        this.activeRewardSession = {
          tracker,
          onDismissed: () => {
            const rewardResult = tracker.consumeReward();
            if (rewardResult.rewarded) {
              finalize({
                rewarded: true,
                placement,
                reward: rewardResult.reward,
              });
            } else {
              finalize({
                rewarded: false,
                reason: 'Ad closed before reward was earned.',
              });
            }
          },
          onFailedToShow: (msg) => {
            finalize({
              rewarded: false,
              reason: msg || 'Rewarded ad failed to display.',
            });
          },
        };

        safetyTimer = setTimeout(() => {
          const rewardResult = tracker.consumeReward();
          if (rewardResult.rewarded) {
            finalize({
              rewarded: true,
              placement,
              reward: rewardResult.reward,
            });
          } else {
            finalize({
              rewarded: false,
              reason: 'Rewarded ad timed out before completion.',
            });
          }
        }, 120000);

        plugin
          .showRewardVideoAd({ adId: ADMOB_CONFIG.REWARDED_ID })
          .then((rewardItem) => {
            if (rewardItem && (rewardItem.type || rewardItem.amount !== undefined)) {
              tracker.markEarned(rewardItem);
            }
            dismissFallbackTimer = setTimeout(() => {
              const rewardResult = tracker.consumeReward();
              if (rewardResult.rewarded) {
                finalize({
                  rewarded: true,
                  placement,
                  reward: rewardResult.reward,
                });
              }
            }, 3500);
          })
          .catch((err) => {
            setTimeout(() => {
              if (!settled) {
                const msg =
                  err?.message && !String(err.message).includes('REWARDED_AD_CANCELLED')
                    ? err.message
                    : 'Ad dismissed before reward was earned.';
                finalize({ rewarded: false, reason: msg });
              }
            }, 250);
          });
      });

      return outcome;
    } finally {
      this.rewardedInFlight = false;
      this.lastFullscreenAdClosedAt = Date.now();
      this.rewardedState = this.isOnline() ? 'idle' : 'unavailable';
      this.lifecycleHooks.onAdResumeAudio?.();
      this.syncBannerForScreen(this.currentScreen).catch(() => {});
      this.notifyStateChange();
      if (this.isOnline()) {
        this.preloadRewarded().catch(() => {});
      }
    }
  }

  /* ==================== APP OPEN ADS ==================== */

  async loadAppOpen() {
    if (!this.isOnline()) {
      this.appOpenLoading = false;
      return false;
    }

    const plugin = this.getPlugin();
    if (!plugin) return false;

    const ready = await this.ensureInitialized();
    if (!ready) return false;

    if (this.appOpenLoaded && isAppOpenAdFresh(this.appOpenLoadedAt)) {
      return true;
    }
    if (this.appOpenShowing || this.appOpenLoading) {
      return false;
    }
    if (this.appOpenLoadPromise) {
      return this.appOpenLoadPromise;
    }

    this.appOpenLoading = true;
    this.notifyStateChange();

    this.appOpenLoadPromise = (async () => {
      try {
        await plugin.loadAppOpen({
          adId: ADMOB_CONFIG.APP_OPEN_ID,
        });
        this.appOpenLoaded = true;
        this.appOpenLoadedAt = Date.now();
        this.appOpenLoading = false;
        this.notifyStateChange();
        return true;
      } catch {
        this.appOpenLoaded = false;
        this.appOpenLoadedAt = 0;
        this.appOpenLoading = false;
        this.notifyStateChange();
        return false;
      } finally {
        this.appOpenLoadPromise = null;
      }
    })();

    return this.appOpenLoadPromise;
  }

  async maybeShowAppOpen({
    screen = this.currentScreen,
    isGameplayActive = false,
    isFirstTimeTutorial = false,
    isModalBlocking = false,
  } = {}) {
    const now = Date.now();

    if (this.appOpenLoaded && !isAppOpenAdFresh(this.appOpenLoadedAt, now)) {
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      if (this.isOnline()) {
        this.loadAppOpen().catch(() => {});
      }
      return false;
    }

    const allowed = canShowAppOpenAd({
      hasNativeSdk: this.hasNativeSdk(),
      initialized: this.initialized,
      isOnline: this.isOnline(),
      screen,
      isGameplayActive,
      isFirstTimeTutorial,
      isModalBlocking,
      isAnyFullscreenAdShowing: this.isAnyFullscreenAdShowing(),
      isRewardedInFlight: this.rewardedInFlight,
      isLoaded: this.appOpenLoaded,
      loadedAtMs: this.appOpenLoadedAt,
      lastAppOpenShownAt: this.lastAppOpenShownAt,
      lastFullscreenAdClosedAt: this.lastFullscreenAdClosedAt,
      nowMs: now,
    });

    if (!allowed) {
      if (this.hasNativeSdk() && this.isOnline() && !this.appOpenLoaded && !this.appOpenLoading) {
        this.loadAppOpen().catch(() => {});
      }
      return false;
    }

    const plugin = this.getPlugin();
    if (!plugin) return false;

    try {
      const check = await plugin.isAppOpenLoaded({ adId: ADMOB_CONFIG.APP_OPEN_ID });
      if (!check?.value) {
        this.appOpenLoaded = false;
        this.appOpenLoadedAt = 0;
        this.loadAppOpen().catch(() => {});
        return false;
      }

      this.appOpenShowing = true;
      this.lifecycleHooks.onAdPauseAudio?.();
      await this.hideBanner();
      this.notifyStateChange();

      await plugin.showAppOpen({ adId: ADMOB_CONFIG.APP_OPEN_ID });
      return true;
    } catch {
      this.appOpenShowing = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.lifecycleHooks.onAdResumeAudio?.();
      this.syncBannerForScreen(this.currentScreen).catch(() => {});
      this.notifyStateChange();
      return false;
    }
  }

  /* ==================== COOLDOWN HELPERS ==================== */

  getRemainingCooldownMs(lastTimestamp, cooldownMs) {
    if (!lastTimestamp) return 0;
    const elapsed = Date.now() - lastTimestamp;
    return Math.max(0, cooldownMs - elapsed);
  }

  formatCooldown(ms) {
    if (ms <= 0) return 'Ready';
    const totalSec = Math.ceil(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }
}

export const ads = new AdManager();
