/**
 * ads.js — Official Google AdMob SDK Integration (@capacitor-community/admob).
 *
 * Implements:
 * 1. UMP Consent Check (requestConsentInfo / showConsentForm / Privacy Options)
 * 2. Banner Ads (bottom of menus, verified size & auto-retry, hidden during gameplay)
 * 3. Rewarded Video Ads (Shop rewards + Mission Failed Revive, strict SDK earn verification)
 * 4. App Open Ads (on launch / foreground return, respecting 4h freshness & frequency rules)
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

/** Pure helper: Formats Google AdMob / Capacitor plugin errors into user-actionable diagnostics. */
export function formatAdError(err, fallback = 'Ad unavailable right now.') {
  if (!err) {
    return { code: null, message: fallback, userMessage: fallback };
  }
  const rawCode = err.code !== undefined && err.code !== null ? Number(err.code) : null;
  const code = Number.isFinite(rawCode) ? rawCode : null;
  const message = String(err.message || err.errorMessage || err.toString() || fallback).trim();

  let hint = '';
  if (code === 0) {
    hint = 'Internal AdMob error — verify Play Services & internet connection.';
  } else if (code === 1) {
    hint = 'Invalid ad request or Ad Unit configuration.';
  } else if (code === 2) {
    hint = 'Network error — check internet or disable Private DNS / ad-blocker.';
  } else if (code === 3) {
    hint = 'No ad fill right now (normal for new AdMob units or limited inventory).';
  } else if (code === 8) {
    hint = 'Invalid AdMob App ID configuration.';
  }

  const codePrefix = code !== null ? `Code ${code}` : '';
  const userMessage = hint
    ? `${codePrefix ? `${codePrefix}: ` : ''}${hint}`
    : codePrefix
      ? `${codePrefix}: ${message || fallback}`
      : message || fallback;

  return {
    code,
    message: message || fallback,
    userMessage,
  };
}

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

function withTimeout(promise, ms, label = 'Operation timed out') {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

class AdManager {
  constructor() {
    this.initialized = false;
    this.initializePromise = null;
    this.nativeAvailable = false;
    this.listenersAttached = false;
    this.onlineListenersAttached = false;

    // Consent (Google UMP)
    this.consentChecked = false;
    this.consentStatus = 'UNKNOWN';
    this.canRequestAds = true;
    this.privacyOptionsRequired = false;

    // Diagnostics
    this.lastInitError = null;
    this.lastConsentError = null;
    this.lastBannerError = null;
    this.lastRewardedError = null;
    this.lastAppOpenError = null;

    // Banner state
    this.currentScreen = 'loading';
    this.bannerCreated = false;
    this.bannerVisible = false;
    this.bannerLoading = false;
    this.bannerHeightPx = 0;
    this.bannerRetryCount = 0;
    this.bannerRetryTimer = null;
    this.bannerWatchdogTimer = null;
    this.bannerUseStandardFallback = false;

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
    this.appOpenRetryCount = 0;
    this.appOpenRetryTimer = null;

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

  isNativeEnvironment() {
    if (typeof window === 'undefined') return false;
    return Boolean(this.getPlugin() || window.Capacitor?.isNativePlatform?.());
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

  canShowPrivacyOptions() {
    return Boolean(this.getPlugin() && this.privacyOptionsRequired);
  }

  getStatusSnapshot() {
    return {
      nativeEnvironment: this.isNativeEnvironment(),
      initialized: this.initialized,
      nativeAvailable: this.nativeAvailable,
      online: this.isOnline(),
      consentStatus: this.consentStatus,
      canRequestAds: this.canRequestAds,
      privacyOptionsRequired: this.privacyOptionsRequired,
      bannerCreated: this.bannerCreated,
      bannerVisible: this.bannerVisible,
      bannerLoading: this.bannerLoading,
      bannerHeightPx: this.bannerHeightPx,
      rewardedState: this.rewardedState,
      rewardedLoaded: this.rewardedLoaded,
      rewardedLoading: this.rewardedLoading,
      rewardedInFlight: this.rewardedInFlight,
      appOpenLoaded: this.appOpenLoaded,
      appOpenLoading: this.appOpenLoading,
      appOpenShowing: this.appOpenShowing,
      lastInitError: this.lastInitError,
      lastConsentError: this.lastConsentError,
      lastBannerError: this.lastBannerError,
      lastRewardedError: this.lastRewardedError,
      lastAppOpenError: this.lastAppOpenError,
    };
  }

  getDiagnosticSummary() {
    if (!this.isNativeEnvironment()) {
      return {
        environment: 'Browser Preview',
        sdk: 'Not in Android APK',
        consent: 'N/A',
        banner: 'Requires Android APK',
        rewarded: 'Requires Android APK',
        appOpen: 'Requires Android APK',
      };
    }
    if (!this.isOnline()) {
      return {
        environment: 'Android APK (Offline)',
        sdk: this.nativeAvailable ? 'Initialized' : 'Waiting for internet',
        consent: this.consentStatus,
        banner: 'Offline',
        rewarded: 'Offline',
        appOpen: this.appOpenLoaded ? 'Cached' : 'Offline',
      };
    }

    const sdk = this.nativeAvailable
      ? 'Initialized'
      : this.lastInitError
        ? `Failed (${this.lastInitError.userMessage})`
        : 'Initializing...';

    const banner = this.bannerVisible
      ? `Visible (${this.bannerHeightPx}px)`
      : this.bannerLoading
        ? 'Loading...'
        : this.lastBannerError
          ? this.lastBannerError.userMessage
          : shouldShowBannerOnScreen(this.currentScreen)
            ? 'Pending'
            : 'Hidden in battle';

    const rewarded = this.rewardedLoaded
      ? 'Ready'
      : this.rewardedLoading
        ? 'Loading...'
        : this.lastRewardedError
          ? this.lastRewardedError.userMessage
          : 'Not loaded yet';

    const appOpen = this.appOpenShowing
      ? 'Showing'
      : this.appOpenLoaded
        ? 'Ready'
        : this.appOpenLoading
          ? 'Loading...'
          : this.lastAppOpenError
            ? this.lastAppOpenError.userMessage
            : 'Not loaded yet';

    return {
      environment: 'Android APK',
      sdk,
      consent: `${this.consentStatus} (${this.canRequestAds ? 'Ads allowed' : 'Restricted'})`,
      banner,
      rewarded,
      appOpen,
    };
  }

  attachConnectivityListeners() {
    if (this.onlineListenersAttached || typeof window === 'undefined') return;
    this.onlineListenersAttached = true;

    window.addEventListener('online', () => {
      this.bannerRetryCount = 0;
      this.appOpenRetryCount = 0;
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
      clearTimeout(this.bannerRetryTimer);
      clearTimeout(this.appOpenRetryTimer);
      this.bannerVisible = false;
      this.setBannerHeight(0);
      if (this.bannerCreated) {
        const plugin = this.getPlugin();
        plugin?.hideBanner?.().catch(() => {});
      }
      this.notifyStateChange();
    });
  }

  async ensureConsent(plugin) {
    if (!plugin || typeof plugin.requestConsentInfo !== 'function') {
      this.consentChecked = true;
      this.canRequestAds = true;
      return true;
    }

    if (this.consentChecked && this.canRequestAds) {
      return true;
    }

    if (!this.isOnline()) {
      return this.canRequestAds;
    }

    try {
      this.lastConsentError = null;
      const info = await withTimeout(
        plugin.requestConsentInfo({ tagForUnderAgeOfConsent: false }),
        4500,
        'Consent check timed out'
      );

      this.consentChecked = true;
      this.consentStatus = info?.status || 'UNKNOWN';
      this.canRequestAds = info?.canRequestAds !== false;
      this.privacyOptionsRequired = info?.privacyOptionsRequirementStatus === 'REQUIRED';

      if (
        info?.isConsentFormAvailable &&
        info?.status === 'REQUIRED' &&
        typeof plugin.showConsentForm === 'function'
      ) {
        const formRes = await plugin.showConsentForm();
        this.consentStatus = formRes?.status || this.consentStatus;
        this.canRequestAds = formRes?.canRequestAds !== false;
        this.privacyOptionsRequired = formRes?.privacyOptionsRequirementStatus === 'REQUIRED';
      }
      return this.canRequestAds;
    } catch (err) {
      // Non-fatal: e.g. if publisher has not published a UMP GDPR form yet or request timed out.
      // AdMob SDK itself will still apply regional defaults instead of blocking initialization.
      this.consentChecked = true;
      this.lastConsentError = formatAdError(err, 'Consent info unavailable.');
      this.canRequestAds = true;
      return true;
    }
  }

  async showPrivacyOptionsForm() {
    const plugin = this.getPlugin();
    if (!plugin || typeof plugin.showPrivacyOptionsForm !== 'function') {
      return { ok: false, reason: 'Privacy options form is only available in the Android APK.' };
    }
    try {
      await plugin.showPrivacyOptionsForm();
      if (typeof plugin.requestConsentInfo === 'function') {
        this.consentChecked = false;
        await this.ensureConsent(plugin);
      }
      this.notifyStateChange();
      return { ok: true };
    } catch (err) {
      const formatted = formatAdError(err, 'Could not open privacy options.');
      this.lastConsentError = formatted;
      this.notifyStateChange();
      return { ok: false, reason: formatted.userMessage };
    }
  }

  async ensureInitialized() {
    if (this.initialized && this.nativeAvailable) return true;
    if (this.initialized && !this.getPlugin()) return false;
    return this.initialize();
  }

  async initialize() {
    this.attachConnectivityListeners();
    if (this.initialized && this.nativeAvailable) return true;
    if (this.initialized && !this.getPlugin()) return false;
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
        this.lastInitError = null;
        this.attachListeners(plugin);

        // Run UMP consent check before initializing MobileAds / requesting ads
        await this.ensureConsent(plugin);

        await plugin.initialize({
          requestTrackingAuthorization: false,
          testingDevices: [],
          initializeForTesting: ADMOB_CONFIG.IS_TESTING,
        });

        this.nativeAvailable = true;
        this.initialized = true;
        this.notifyStateChange();

        if (this.isOnline() && this.canRequestAds) {
          this.preloadRewarded().catch(() => {});
          this.loadAppOpen().catch(() => {});
          if (shouldShowBannerOnScreen(this.currentScreen)) {
            this.syncBannerForScreen(this.currentScreen).catch(() => {});
          }
        }
        return true;
      } catch (err) {
        this.initialized = false;
        this.nativeAvailable = false;
        this.rewardedLoaded = false;
        this.rewardedState = 'unavailable';
        this.lastInitError = formatAdError(err, 'AdMob SDK failed to initialize.');
        this.notifyStateChange();
        return false;
      } finally {
        this.initializePromise = null;
      }
    })();

    return this.initializePromise;
  }

  async retryAllAds() {
    this.bannerRetryCount = 0;
    this.appOpenRetryCount = 0;
    this.lastInitError = null;
    this.lastBannerError = null;
    this.lastRewardedError = null;
    this.lastAppOpenError = null;

    if (!this.nativeAvailable) {
      this.initialized = false;
    }
    const ok = await this.ensureInitialized();
    if (!ok) return false;

    const tasks = [
      this.preloadRewarded().catch(() => false),
      this.loadAppOpen().catch(() => false),
    ];
    if (shouldShowBannerOnScreen(this.currentScreen)) {
      tasks.push(this.syncBannerForScreen(this.currentScreen).catch(() => {}));
    }
    await Promise.all(tasks);
    this.notifyStateChange();
    return true;
  }

  attachListeners(plugin) {
    if (this.listenersAttached || typeof plugin.addListener !== 'function') return;
    this.listenersAttached = true;

    // ---- Banner Events ----
    plugin.addListener('bannerAdLoaded', () => {
      clearTimeout(this.bannerWatchdogTimer);
      clearTimeout(this.bannerRetryTimer);
      this.bannerLoading = false;
      this.bannerCreated = true;
      this.bannerRetryCount = 0;
      this.lastBannerError = null;
      if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
        this.hideBanner().catch(() => {});
      } else {
        this.bannerVisible = true;
      }
      this.notifyStateChange();
    });

    plugin.addListener('bannerAdFailedToLoad', (err) => {
      clearTimeout(this.bannerWatchdogTimer);
      this.bannerLoading = false;
      this.bannerCreated = false;
      this.bannerVisible = false;
      this.setBannerHeight(0);
      this.lastBannerError = formatAdError(err, 'Banner ad failed to load.');
      if (this.lastBannerError.code === 1) {
        this.bannerUseStandardFallback = true;
      }
      this.notifyStateChange();
      this.scheduleBannerRetry();
    });

    plugin.addListener('bannerAdSizeChanged', (size) => {
      const h = Math.max(0, Math.round(Number(size?.height) || 0));
      if (
        h > 0 &&
        shouldShowBannerOnScreen(this.currentScreen) &&
        !this.isAnyFullscreenAdShowing()
      ) {
        clearTimeout(this.bannerWatchdogTimer);
        this.bannerLoading = false;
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
      this.lastRewardedError = null;
      if (!this.rewardedInFlight) this.rewardedState = 'ready';
      this.notifyStateChange();
    });

    plugin.addListener('onRewardedVideoAdFailedToLoad', (err) => {
      this.rewardedLoading = false;
      this.rewardedLoaded = false;
      this.lastRewardedError = formatAdError(err, 'Rewarded ad failed to load.');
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
      const formatted = formatAdError(err, 'Failed to show rewarded ad.');
      this.lastRewardedError = formatted;
      if (this.activeRewardSession) {
        this.activeRewardSession.onFailedToShow(formatted.userMessage);
      }
    });

    // ---- App Open Events ----
    plugin.addListener('appOpenAdLoaded', () => {
      clearTimeout(this.appOpenRetryTimer);
      this.appOpenLoading = false;
      this.appOpenLoaded = true;
      this.appOpenLoadedAt = Date.now();
      this.appOpenRetryCount = 0;
      this.lastAppOpenError = null;
      this.notifyStateChange();
    });

    plugin.addListener('appOpenAdFailedToLoad', (err) => {
      this.appOpenLoading = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.lastAppOpenError = formatAdError(err, 'App Open ad failed to load.');
      this.notifyStateChange();
      this.scheduleAppOpenRetry();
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

    plugin.addListener('appOpenAdFailedToShow', (err) => {
      this.appOpenShowing = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.lastAppOpenError = formatAdError(err, 'App Open ad failed to show.');
      this.lifecycleHooks.onAdResumeAudio?.();
      this.syncBannerForScreen(this.currentScreen).catch(() => {});
      this.notifyStateChange();
    });
  }

  /* ==================== BANNER ADS ==================== */

  scheduleBannerRetry() {
    clearTimeout(this.bannerRetryTimer);
    if (!this.isOnline() || !this.getPlugin() || !this.canRequestAds) return;
    if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) return;
    if (this.bannerRetryCount >= 3) return;

    this.bannerRetryCount += 1;
    const delayMs = 10000 * this.bannerRetryCount;
    this.bannerRetryTimer = setTimeout(() => {
      if (
        this.isOnline() &&
        shouldShowBannerOnScreen(this.currentScreen) &&
        !this.isAnyFullscreenAdShowing() &&
        !this.bannerCreated &&
        !this.bannerLoading
      ) {
        this.syncBannerForScreen(this.currentScreen).catch(() => {});
      }
    }, delayMs);
  }

  setBannerHeight(px) {
    const height = Math.max(0, Math.ceil(Number(px) || 0));
    this.bannerHeightPx = height;
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--tb-banner-height', `${height}px`);
      document.body.classList.toggle('tb-banner-visible', height > 0);
    }
  }

  async syncBannerForScreen(screenName) {
    const prevScreen = this.currentScreen;
    this.currentScreen = screenName || 'intro';
    if (prevScreen !== this.currentScreen && shouldShowBannerOnScreen(this.currentScreen)) {
      this.bannerRetryCount = 0;
    }

    if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
      clearTimeout(this.bannerRetryTimer);
      await this.hideBanner();
      return;
    }

    const plugin = this.getPlugin();
    if (!plugin || !this.isOnline()) {
      this.setBannerHeight(0);
      return;
    }

    const ready = await this.ensureInitialized();
    if (
      !ready ||
      !this.canRequestAds ||
      !shouldShowBannerOnScreen(this.currentScreen) ||
      this.isAnyFullscreenAdShowing()
    ) {
      await this.hideBanner();
      return;
    }

    try {
      if (this.bannerCreated) {
        if (!this.bannerVisible) {
          await plugin.resumeBanner();
          if (typeof plugin.getBannerSize === 'function') {
            const size = await plugin.getBannerSize().catch(() => null);
            const h = Math.max(0, Math.round(Number(size?.height) || 0));
            if (h > 0) {
              this.bannerVisible = true;
              this.setBannerHeight(h);
              this.notifyStateChange();
              return;
            }
            // Native banner view was destroyed or failed while hidden; recreate cleanly
            this.bannerCreated = false;
            this.bannerVisible = false;
            this.setBannerHeight(0);
          } else {
            this.bannerVisible = true;
            this.notifyStateChange();
            return;
          }
        } else {
          return;
        }
      }

      if (this.bannerLoading) return;
      this.bannerLoading = true;
      this.lastBannerError = null;
      clearTimeout(this.bannerWatchdogTimer);
      this.bannerWatchdogTimer = setTimeout(() => {
        if (this.bannerLoading) {
          this.bannerLoading = false;
          this.notifyStateChange();
        }
      }, 20000);

      await plugin.showBanner({
        adId: ADMOB_CONFIG.BANNER_ID,
        adSize: this.bannerUseStandardFallback ? 'BANNER' : 'ADAPTIVE_BANNER',
        position: 'BOTTOM_CENTER',
        margin: 0,
        isTesting: ADMOB_CONFIG.IS_TESTING,
        npa: false,
      });

      if (!shouldShowBannerOnScreen(this.currentScreen) || this.isAnyFullscreenAdShowing()) {
        await this.hideBanner();
      }
    } catch (err) {
      clearTimeout(this.bannerWatchdogTimer);
      this.bannerLoading = false;
      this.bannerCreated = false;
      this.bannerVisible = false;
      this.setBannerHeight(0);
      this.lastBannerError = formatAdError(err, 'Banner ad failed to display.');
      this.notifyStateChange();
      this.scheduleBannerRetry();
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

    if (!this.canRequestAds) {
      this.rewardedLoaded = false;
      this.rewardedLoading = false;
      this.rewardedState = 'unavailable';
      this.lastRewardedError = {
        code: null,
        message: 'Ad consent required.',
        userMessage: 'Please review Ad Privacy Options in Settings before viewing ads.',
      };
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
    this.lastRewardedError = null;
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
        this.lastRewardedError = null;
        if (!this.rewardedInFlight) this.rewardedState = 'ready';
        this.notifyStateChange();
        return true;
      } catch (err) {
        this.rewardedLoaded = false;
        this.rewardedLoading = false;
        this.lastRewardedError = formatAdError(err, 'Rewarded ad failed to load.');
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
          reason: this.lastInitError?.userMessage || 'AdMob SDK could not be initialized.',
        };
      }

      if (!this.canRequestAds) {
        this.rewardedState = 'unavailable';
        return {
          rewarded: false,
          reason: 'Ad consent required. Open Settings -> Ad Privacy Options.',
        };
      }

      if (!this.rewardedLoaded) {
        const loaded = await this.preloadRewarded();
        if (!loaded) {
          this.rewardedState = 'unavailable';
          return {
            rewarded: false,
            reason:
              this.lastRewardedError?.userMessage ||
              'Rewarded ad failed to load. Please try again later.',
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
                    ? formatAdError(err, 'Rewarded ad failed to show.').userMessage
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
      if (this.isOnline() && this.canRequestAds) {
        this.preloadRewarded().catch(() => {});
      }
    }
  }

  /* ==================== APP OPEN ADS ==================== */

  scheduleAppOpenRetry() {
    clearTimeout(this.appOpenRetryTimer);
    if (!this.isOnline() || !this.getPlugin() || !this.canRequestAds) return;
    if (this.appOpenRetryCount >= 2) return;

    this.appOpenRetryCount += 1;
    this.appOpenRetryTimer = setTimeout(() => {
      if (this.isOnline() && !this.appOpenLoaded && !this.appOpenLoading && !this.appOpenShowing) {
        this.loadAppOpen().catch(() => {});
      }
    }, 20000);
  }

  async loadAppOpen() {
    if (!this.isOnline()) {
      this.appOpenLoading = false;
      return false;
    }

    const plugin = this.getPlugin();
    if (!plugin) return false;

    const ready = await this.ensureInitialized();
    if (!ready || !this.canRequestAds) return false;

    if (this.appOpenLoaded && isAppOpenAdFresh(this.appOpenLoadedAt)) {
      return true;
    }
    if (this.appOpenLoadPromise) {
      return this.appOpenLoadPromise;
    }
    if (this.appOpenShowing || this.appOpenLoading) {
      return false;
    }

    this.appOpenLoading = true;
    this.lastAppOpenError = null;
    this.notifyStateChange();

    this.appOpenLoadPromise = (async () => {
      try {
        await plugin.loadAppOpen({
          adId: ADMOB_CONFIG.APP_OPEN_ID,
        });
        this.appOpenLoaded = true;
        this.appOpenLoadedAt = Date.now();
        this.appOpenLoading = false;
        this.appOpenRetryCount = 0;
        this.lastAppOpenError = null;
        this.notifyStateChange();
        return true;
      } catch (err) {
        this.appOpenLoaded = false;
        this.appOpenLoadedAt = 0;
        this.appOpenLoading = false;
        this.lastAppOpenError = formatAdError(err, 'App Open ad failed to load.');
        this.notifyStateChange();
        this.scheduleAppOpenRetry();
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
      if (this.isOnline() && this.canRequestAds) {
        this.loadAppOpen().catch(() => {});
      }
      return false;
    }

    const allowed = canShowAppOpenAd({
      hasNativeSdk: this.hasNativeSdk() && this.canRequestAds,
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
      if (
        this.hasNativeSdk() &&
        this.canRequestAds &&
        this.isOnline() &&
        !this.appOpenLoaded &&
        !this.appOpenLoading
      ) {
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
    } catch (err) {
      this.appOpenShowing = false;
      this.appOpenLoaded = false;
      this.appOpenLoadedAt = 0;
      this.lastAppOpenError = formatAdError(err, 'App Open ad failed to show.');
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
