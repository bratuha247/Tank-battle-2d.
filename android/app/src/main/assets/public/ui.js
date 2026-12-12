/**
 * ui.js — Screen Manager, Animated Intro Canvas, 100-Mission Map, Shop,
 * Achievements, Settings, HUD, Multitouch Controls, and Modals.
 */

import { MISSIONS, getMissionById } from './missions.js';
import {
  TANKS,
  WEAPON_UPGRADES,
  ARMOR_UPGRADES,
  SKINS,
  POWER_UPS,
  getTankById,
  getUpgradePrice,
  canAfford,
  purchaseShopItem,
} from './shop.js';
import {
  ACHIEVEMENTS,
  getAchievementProgress,
  getUnclaimedAchievementCount,
  claimAchievement,
} from './achievements.js';
import {
  persistSaveData,
  resetAllSaveData,
  getTotalStarsEarned,
  getCompletedMissionCount,
} from './save.js';
import { ads, AD_COOLDOWNS_MS } from './ads.js';

const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function createSvgIcon(name, size = 18) {
  const paths = {
    coin: '<circle cx="12" cy="12" r="9" fill="#fbbf24" stroke="#92400e" stroke-width="2"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="900" fill="#78350f">$</text>',
    gem: '<polygon points="12,3 20,9 12,21 4,9" fill="#38bdf8" stroke="#0369a1" stroke-width="1.8"/><polyline points="4,9 20,9" stroke="#bae6fd" stroke-width="1.3" fill="none"/>',
    star: '<polygon points="12,2 15,8.5 22,9.3 17,14 18.3,21 12,17.5 5.7,21 7,14 2,9.3 9,8.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.4"/>',
    starEmpty: '<polygon points="12,2 15,8.5 22,9.3 17,14 18.3,21 12,17.5 5.7,21 7,14 2,9.3 9,8.5" fill="#334155" stroke="#475569" stroke-width="1.4"/>',
    play: '<polygon points="6,4 20,12 6,20" fill="currentColor"/>',
    shop: '<path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9.5" cy="19" r="1.6" fill="currentColor"/><circle cx="16.5" cy="19" r="1.6" fill="currentColor"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    settings: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>',
    soundOn: '<polygon points="4,9 9,9 14,5 14,19 9,15 4,15" fill="currentColor"/><path d="M17.5 8.5a5 5 0 0 1 0 7M20 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    soundOff: '<polygon points="4,9 9,9 14,5 14,19 9,15 4,15" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/>',
    gift: '<rect x="3" y="8" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v13M3 12h18M12 8c-2.5 0-4-1.5-4-3s2-2 4 1c2-3 4-2.5 4-1s-1.5 3-4 3z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    shield: '<path d="M12 3l8 3.5v5.5c0 4.5-3.4 8.3-8 9.5-4.6-1.2-8-5-8-9.5V6.5L12 3z" fill="none" stroke="currentColor" stroke-width="2"/>',
    skull: '<circle cx="12" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.5" cy="9.5" r="1" fill="currentColor"/><circle cx="14.5" cy="9.5" r="1" fill="currentColor"/><path d="M9 17v3h6v-3" fill="none" stroke="currentColor" stroke-width="2"/>',
    fire: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.star}</svg>`;
}

export class GameUI {
  constructor(rootEl, saveData, engine, audio, callbacks) {
    this.root = rootEl;
    this.saveData = saveData;
    this.engine = engine;
    this.audio = audio;
    this.callbacks = callbacks || {};

    this.currentScreen = 'loading'; // loading | intro | menu | missionMap | shop | achievements | settings | gameplay
    this.selectedMissionId = Math.min(100, saveData.unlockedMission || 1);
    this.shopTab = 'tanks';
    this.pendingPurchase = null;
    this.lastMissionResult = null;
    this.toastTimer = null;
    this.adClaimLock = false;
    this.pendingAdPlacement = null;

    this.introCanvas = null;
    this.introCtx = null;
    this.introRaf = null;
    this.introTankX = -120;
    this.introSparks = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: -0.02 - Math.random() * 0.04,
      vy: -0.01 - Math.random() * 0.03,
      size: 1.5 + Math.random() * 2.5,
      alpha: 0.3 + Math.random() * 0.7,
    }));
    this.introSmoke = [];

    this.renderShell();
    this.bindGlobalEvents();
    this.refreshCurrencyBadges();
    ads.subscribe(() => {
      if (this.currentScreen === 'shop') {
        this.renderShopAdStrip();
      }
      if (this.currentScreen === 'settings') {
        this.renderSettings();
      }
      if (
        this.currentScreen === 'gameplay' &&
        this.lastMissionResult &&
        !this.q('#modal-gameover')?.classList.contains('hidden')
      ) {
        this.refreshReviveModalState(this.lastMissionResult);
      }
    });
  }

  renderShell() {
    this.root.innerHTML = `
      <div id="tb-app" class="tb-app">
        <!-- LOADING SCREEN -->
        <section id="screen-loading" class="tb-screen tb-loading active" aria-label="Loading Game">
          <div class="tb-loading-box">
            <div class="tb-emblem-mini">
              <svg viewBox="0 0 120 56" width="120" height="56" aria-hidden="true">
                <rect x="18" y="26" width="70" height="18" rx="4" fill="#4b5563" stroke="#0f172a" stroke-width="2"/>
                <rect x="12" y="40" width="82" height="10" rx="5" fill="#1f2937" stroke="#0f172a" stroke-width="2"/>
                <circle cx="52" cy="22" r="13" fill="#6b7280" stroke="#0f172a" stroke-width="2"/>
                <rect x="62" y="18" width="44" height="7" rx="2" fill="#374151" stroke="#0f172a" stroke-width="2"/>
              </svg>
            </div>
            <h1 class="tb-loading-title">TANK BATTLE 2D</h1>
            <div class="tb-loading-bar-frame" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="loading-progressbar">
              <div id="loading-bar-fill" class="tb-loading-bar-fill"></div>
              <span id="loading-bar-text" class="tb-loading-bar-text">LOADING... 0%</span>
            </div>
            <p class="tb-loading-sub">Offline Tactical Armored Campaign</p>
          </div>
        </section>

        <!-- INTRO / MAIN MENU SCREEN -->
        <section id="screen-intro" class="tb-screen tb-intro" aria-label="Main Menu">
          <canvas id="intro-bg-canvas" class="tb-intro-canvas" aria-hidden="true"></canvas>
          <div class="tb-intro-scrim"></div>

          <div class="tb-topbar-currencies">
            <div class="tb-currency-chip" title="Coins">
              ${createSvgIcon('coin', 20)}
              <span id="hud-coins" class="tb-tabular">0</span>
            </div>
            <div class="tb-currency-chip" title="Gems">
              ${createSvgIcon('gem', 20)}
              <span id="hud-gems" class="tb-tabular">0</span>
            </div>
            <div class="tb-currency-chip" title="Total Stars">
              ${createSvgIcon('star', 20)}
              <span id="hud-stars" class="tb-tabular">0/300</span>
            </div>
          </div>

          <div class="tb-intro-layout">
            <div class="tb-title-zone">
              <svg class="tb-title-svg" viewBox="0 0 560 140" role="img" aria-label="Tank Battle 2D">
                <defs>
                  <linearGradient id="steelGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#fef08a"/>
                    <stop offset="52%" stop-color="#f59e0b"/>
                    <stop offset="100%" stop-color="#b45309"/>
                  </linearGradient>
                  <filter id="titleShadow" x="-10%" y="-10%" width="120%" height="130%">
                    <feDropShadow dx="0" dy="5" stdDeviation="3" flood-color="#000000" flood-opacity="0.85"/>
                  </filter>
                </defs>
                <g filter="url(#titleShadow)">
                  <text x="12" y="64" font-family="Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif" font-size="60" font-weight="900" letter-spacing="4" fill="url(#steelGrad)" stroke="#111827" stroke-width="5" paint-order="stroke fill">TANK BATTLE</text>
                  <text x="14" y="114" font-family="Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif" font-size="38" font-weight="900" letter-spacing="8" fill="#e2e8f0" stroke="#0f172a" stroke-width="4" paint-order="stroke fill">2D CAMPAIGN</text>
                </g>
              </svg>
              <p class="tb-intro-subline" id="intro-progress-line">Mission 1 Unlocked · 100 Offline Operations</p>
            </div>

            <nav class="tb-menu-grid" aria-label="Main Menu Actions">
              <button id="btn-menu-play" data-start="true" class="tb-btn tb-btn-play">
                <span class="tb-btn-icon">${createSvgIcon('play', 22)}</span>
                <span class="tb-btn-label">PLAY</span>
              </button>
              <button id="btn-menu-shop" class="tb-btn tb-btn-shop">
                <span class="tb-btn-icon">${createSvgIcon('shop', 22)}</span>
                <span class="tb-btn-label">SHOP</span>
              </button>
              <button id="btn-menu-achievements" class="tb-btn tb-btn-ach">
                <span class="tb-btn-icon">${createSvgIcon('trophy', 22)}</span>
                <span class="tb-btn-label">ACHIEVEMENTS</span>
                <span id="badge-ach-unclaimed" class="tb-count-tag hidden">0</span>
              </button>
              <button id="btn-menu-settings" class="tb-btn tb-btn-settings">
                <span class="tb-btn-icon">${createSvgIcon('settings', 22)}</span>
                <span class="tb-btn-label">SETTINGS</span>
              </button>
              <button id="btn-menu-daily" class="tb-btn tb-btn-daily">
                <span class="tb-btn-icon">${createSvgIcon('gift', 20)}</span>
                <span class="tb-btn-label" id="daily-reward-label">DAILY REWARD</span>
              </button>
            </nav>
          </div>

          <p class="tb-control-hint">WASD Move · Mouse / Space Fire · Q/E/F Special · Esc Pause</p>
        </section>

        <!-- MISSION MAP SCREEN (100 MISSIONS) -->
        <section id="screen-missions" class="tb-screen tb-panel-screen" aria-label="Campaign Mission Map">
          <header class="tb-screen-header">
            <button id="btn-missions-back" class="tb-icon-btn" aria-label="Back to Menu">${createSvgIcon('back', 22)}</button>
            <h2 class="tb-screen-title">CAMPAIGN MAP (100 MISSIONS)</h2>
            <div class="tb-header-stats">
              <span class="tb-stat-inline">${createSvgIcon('star', 16)} <strong id="map-stars-count" class="tb-tabular">0/300</strong></span>
              <span class="tb-stat-inline">${createSvgIcon('coin', 16)} <strong id="map-coins-count" class="tb-tabular">0</strong></span>
            </div>
          </header>

          <div class="tb-missions-body">
            <div id="mission-nodes-scroll" class="tb-mission-nodes" role="list" aria-label="100 Missions"></div>
            <aside id="mission-briefing" class="tb-mission-briefing" aria-label="Selected Mission Briefing"></aside>
          </div>
        </section>

        <!-- SHOP (MAGOZA) SCREEN -->
        <section id="screen-shop" class="tb-screen tb-panel-screen" aria-label="Armory Shop">
          <header class="tb-screen-header">
            <button id="btn-shop-back" class="tb-icon-btn" aria-label="Back to Menu">${createSvgIcon('back', 22)}</button>
            <h2 class="tb-screen-title">ARMORY SHOP</h2>
            <div class="tb-header-stats">
              <span class="tb-stat-inline">${createSvgIcon('coin', 18)} <strong id="shop-coins-count" class="tb-tabular">0</strong></span>
              <span class="tb-stat-inline">${createSvgIcon('gem', 18)} <strong id="shop-gems-count" class="tb-tabular">0</strong></span>
            </div>
          </header>

          <div class="tb-shop-tabs" role="tablist" aria-label="Shop Categories">
            <button class="tb-tab active" data-shop-tab="tanks" role="tab">TANKS</button>
            <button class="tb-tab" data-shop-tab="weapons" role="tab">WEAPONS</button>
            <button class="tb-tab" data-shop-tab="armor" role="tab">ARMOR</button>
            <button class="tb-tab" data-shop-tab="skins" role="tab">SKINS</button>
            <button class="tb-tab" data-shop-tab="powerups" role="tab">POWER-UPS</button>
          </div>

          <div id="shop-ad-strip" class="tb-ad-strip"></div>
          <div id="shop-items-grid" class="tb-shop-grid"></div>
        </section>

        <!-- ACHIEVEMENTS SCREEN -->
        <section id="screen-achievements" class="tb-screen tb-panel-screen" aria-label="Achievements">
          <header class="tb-screen-header">
            <button id="btn-ach-back" class="tb-icon-btn" aria-label="Back to Menu">${createSvgIcon('back', 22)}</button>
            <h2 class="tb-screen-title">ACHIEVEMENTS (<span id="ach-completed-count" class="tb-tabular">0/32</span>)</h2>
            <div class="tb-header-stats">
              <span class="tb-stat-inline">${createSvgIcon('coin', 16)} <strong id="ach-coins-count" class="tb-tabular">0</strong></span>
              <span class="tb-stat-inline">${createSvgIcon('gem', 16)} <strong id="ach-gems-count" class="tb-tabular">0</strong></span>
            </div>
          </header>
          <div id="achievements-list" class="tb-ach-list"></div>
        </section>

        <!-- SETTINGS SCREEN -->
        <section id="screen-settings" class="tb-screen tb-panel-screen" aria-label="Settings">
          <header class="tb-screen-header">
            <button id="btn-settings-back" class="tb-icon-btn" aria-label="Back to Menu">${createSvgIcon('back', 22)}</button>
            <h2 class="tb-screen-title">SETTINGS</h2>
            <div class="tb-header-stats"></div>
          </header>
          <div id="settings-content" class="tb-settings-body"></div>
        </section>

        <!-- GAMEPLAY SCREEN -->
        <section id="screen-gameplay" class="tb-screen tb-gameplay" aria-label="Battlefield">
          <canvas id="game-canvas" class="tb-game-canvas" data-testid="game-canvas"></canvas>

          <!-- Unobtrusive HUD Overlay (pointer-events: none wrapper) -->
          <div class="tb-hud-overlay">
            <div class="tb-hud-topleft">
              <div class="tb-hud-bar-row">
                <span class="tb-hud-kicker">HP</span>
                <div class="tb-hud-bar-track">
                  <div id="hud-hp-ghost" class="tb-hud-bar-ghost"></div>
                  <div id="hud-hp-fill" class="tb-hud-bar-fill tb-fill-hp"></div>
                  <span id="hud-hp-val" class="tb-hud-bar-num tb-tabular">100/100</span>
                </div>
              </div>
              <div id="hud-shield-row" class="tb-hud-bar-row">
                <span class="tb-hud-kicker">SHD</span>
                <div class="tb-hud-bar-track">
                  <div id="hud-shield-fill" class="tb-hud-bar-fill tb-fill-shield"></div>
                  <span id="hud-shield-val" class="tb-hud-bar-num tb-tabular">0</span>
                </div>
              </div>
              <div class="tb-hud-bar-row">
                <span class="tb-hud-kicker">LOAD</span>
                <div class="tb-hud-bar-track tb-bar-short">
                  <div id="hud-reload-fill" class="tb-hud-bar-fill tb-fill-reload"></div>
                </div>
              </div>
              <div id="hud-ally-bar-wrap" class="tb-hud-bar-row hidden">
                <span id="hud-ally-label" class="tb-hud-kicker">BASE</span>
                <div class="tb-hud-bar-track">
                  <div id="hud-ally-fill" class="tb-hud-bar-fill tb-fill-ally"></div>
                  <span id="hud-ally-val" class="tb-hud-bar-num tb-tabular">100%</span>
                </div>
              </div>
            </div>

            <div class="tb-hud-topcenter">
              <div id="hud-mission-title" class="tb-hud-objective">Destroy all enemies</div>
              <div id="hud-mission-meta" class="tb-hud-meta tb-tabular">Enemies: 0 · Time: 0s</div>
              <div id="hud-boss-bar" class="tb-boss-bar hidden">
                <div class="tb-boss-label" id="hud-boss-name">BOSS</div>
                <div class="tb-boss-track"><div id="hud-boss-fill" class="tb-boss-fill"></div></div>
              </div>
            </div>

            <div class="tb-hud-topright">
              <button id="btn-hud-mute" class="tb-hud-sq-btn" aria-label="Toggle Sound" tabindex="-1">${createSvgIcon('soundOn', 18)}</button>
              <button id="btn-hud-pause" class="tb-hud-sq-btn" aria-label="Pause Game" tabindex="-1">${createSvgIcon('pause', 18)}</button>
            </div>

            <!-- Mobile Dual-Thumb Touch Controls -->
            <div id="touch-joystick-zone" class="tb-joystick-zone" aria-label="Movement Joystick">
              <div id="joystick-base" class="tb-joystick-base">
                <div id="joystick-knob" class="tb-joystick-knob"></div>
              </div>
            </div>

            <div class="tb-combat-controls">
              <div class="tb-powerup-strip">
                <button id="btn-pu-repair" class="tb-mini-act" title="Repair Kit [1]" tabindex="-1">HP <span id="cnt-pu-repair" class="tb-tabular">0</span></button>
                <button id="btn-pu-shield" class="tb-mini-act" title="Shield Cell [2]" tabindex="-1">SHD <span id="cnt-pu-shield" class="tb-tabular">0</span></button>
                <button id="btn-pu-dmg" class="tb-mini-act" title="2x Damage [3]" tabindex="-1">2X <span id="cnt-pu-dmg" class="tb-tabular">0</span></button>
                <button id="btn-pu-spd" class="tb-mini-act" title="Speed Boost [4]" tabindex="-1">SPD <span id="cnt-pu-spd" class="tb-tabular">0</span></button>
              </div>
              <div class="tb-abilities-row">
                <button id="btn-act-rocket" class="tb-circle-act hidden" aria-label="Fire Rocket" tabindex="-1">RKT</button>
                <button id="btn-act-mine" class="tb-circle-act hidden" aria-label="Drop Mine" tabindex="-1">MINE</button>
                <button id="btn-act-emp" class="tb-circle-act hidden" aria-label="EMP Pulse" tabindex="-1">EMP</button>
                <button id="btn-act-fire" class="tb-fire-btn" aria-label="Fire Cannon" tabindex="-1">${createSvgIcon('fire', 30)}</button>
              </div>
            </div>
          </div>

          <!-- PAUSE MODAL -->
          <div id="modal-pause" class="tb-modal hidden" role="dialog" aria-modal="true" aria-label="Game Paused">
            <div class="tb-modal-card">
              <h3 class="tb-modal-title">PAUSED</h3>
              <p id="pause-mission-sub" class="tb-modal-sub">Mission 1</p>
              <div class="tb-modal-actions">
                <button id="btn-pause-resume" class="tb-btn tb-btn-play">RESUME</button>
                <button id="btn-pause-restart" class="tb-btn tb-btn-shop">RESTART</button>
                <button id="btn-pause-settings" class="tb-btn tb-btn-settings">SETTINGS</button>
                <button id="btn-pause-quit" class="tb-btn tb-btn-danger">QUIT TO MAP</button>
              </div>
            </div>
          </div>

          <!-- VICTORY MODAL -->
          <div id="modal-victory" class="tb-modal hidden" role="dialog" aria-modal="true" aria-label="Mission Victory">
            <div class="tb-modal-card">
              <h3 class="tb-modal-title tb-title-win">MISSION COMPLETE</h3>
              <div id="victory-stars" class="tb-stars-row"></div>
              <div id="victory-stats" class="tb-result-grid tb-tabular"></div>
              <div class="tb-modal-actions">
                <button id="btn-vic-next" data-start="true" class="tb-btn tb-btn-play">NEXT MISSION</button>
                <button id="btn-vic-replay" class="tb-btn tb-btn-shop">REPLAY</button>
                <button id="btn-vic-map" class="tb-btn tb-btn-settings">MISSION MAP</button>
              </div>
            </div>
          </div>

          <!-- GAMEOVER / REVIVE MODAL -->
          <div id="modal-gameover" class="tb-modal hidden" role="dialog" aria-modal="true" aria-label="Mission Failed">
            <div class="tb-modal-card">
              <h3 class="tb-modal-title tb-title-fail">MISSION FAILED</h3>
              <p id="gameover-reason" class="tb-modal-sub">Your tank was destroyed</p>
              <div id="gameover-stats" class="tb-result-grid tb-tabular"></div>
              <p id="gameover-ad-note" class="tb-ad-note"></p>
              <div class="tb-modal-actions">
                <button id="btn-go-revive" class="tb-btn tb-btn-play">WATCH AD TO REVIVE</button>
                <button id="btn-go-retry" class="tb-btn tb-btn-shop">RETRY MISSION</button>
                <button id="btn-go-map" class="tb-btn tb-btn-danger">RETURN TO MAP</button>
              </div>
            </div>
          </div>
        </section>

        <!-- GENERIC CONFIRM / AD PREVIEW / APK GUIDE DIALOG -->
        <div id="modal-dialog" class="tb-modal hidden" role="dialog" aria-modal="true">
          <div class="tb-modal-card tb-modal-wide" id="dialog-card"></div>
        </div>

        <div id="tb-toast" class="tb-toast hidden" role="status" aria-live="polite"></div>
      </div>
    `;
  }

  bindGlobalEvents() {
    this.q('#btn-menu-play').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('missionMap');
    });
    this.q('#btn-menu-shop').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('shop');
    });
    this.q('#btn-menu-achievements').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('achievements');
    });
    this.q('#btn-menu-settings').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('settings');
    });
    this.q('#btn-menu-daily').addEventListener('click', () => {
      this.claimDailyReward();
    });

    this.q('#btn-missions-back').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('intro');
    });
    this.q('#btn-shop-back').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('intro');
    });
    this.q('#btn-ach-back').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('intro');
    });
    this.q('#btn-settings-back').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen(this.engine.running ? 'gameplay' : 'intro');
    });

    this.root.querySelectorAll('[data-shop-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.audio.playUiClick();
        this.shopTab = tab.dataset.shopTab;
        this.root.querySelectorAll('[data-shop-tab]').forEach((t) => t.classList.toggle('active', t === tab));
        this.renderShop();
      });
    });

    // Gameplay HUD buttons
    this.q('#btn-hud-pause').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onTogglePause?.();
    });
    this.q('#btn-hud-mute').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.saveData.settings.sound = !this.saveData.settings.sound;
      this.saveData.settings.music = this.saveData.settings.sound;
      this.audio.applySettings(this.saveData.settings);
      persistSaveData(this.saveData);
      this.updateMuteIcon();
    });

    // Power-up quick buttons
    this.q('#btn-pu-repair').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.usePowerUp('repairKit'); });
    this.q('#btn-pu-shield').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.usePowerUp('shieldBoost'); });
    this.q('#btn-pu-dmg').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.usePowerUp('damageBoost'); });
    this.q('#btn-pu-spd').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.usePowerUp('speedBoost'); });

    this.q('#btn-act-rocket').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.triggerOneShotAction('rocket'); });
    this.q('#btn-act-mine').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.triggerOneShotAction('mine'); });
    this.q('#btn-act-emp').addEventListener('click', (e) => { e.currentTarget.blur(); this.engine.triggerOneShotAction('emp'); });

    // Pause Modal
    this.q('#btn-pause-resume').addEventListener('click', () => {
      this.audio.playUiClick();
      this.callbacks.onResume?.();
    });
    this.q('#btn-pause-restart').addEventListener('click', () => {
      this.audio.playUiClick();
      this.hideCombatModals();
      this.callbacks.onLaunchMission?.(this.selectedMissionId);
    });
    this.q('#btn-pause-settings').addEventListener('click', () => {
      this.audio.playUiClick();
      this.showScreen('settings');
    });
    this.q('#btn-pause-quit').addEventListener('click', () => {
      this.audio.playUiClick();
      this.engine.stop();
      this.hideCombatModals();
      this.showScreen('missionMap');
    });

    // Victory Modal
    this.q('#btn-vic-next').addEventListener('click', () => {
      this.audio.playUiClick();
      const nextId = Math.min(100, this.selectedMissionId + 1);
      this.selectedMissionId = nextId;
      this.hideCombatModals();
      this.callbacks.onLaunchMission?.(nextId);
    });
    this.q('#btn-vic-replay').addEventListener('click', () => {
      this.audio.playUiClick();
      this.hideCombatModals();
      this.callbacks.onLaunchMission?.(this.selectedMissionId);
    });
    this.q('#btn-vic-map').addEventListener('click', () => {
      this.audio.playUiClick();
      this.engine.stop();
      this.hideCombatModals();
      this.showScreen('missionMap');
    });

    // GameOver / Revive Modal
    this.q('#btn-go-revive').addEventListener('click', async () => {
      this.audio.playUiClick();
      await this.handleReviveAdClick();
    });
    this.q('#btn-go-retry').addEventListener('click', () => {
      this.audio.playUiClick();
      this.hideCombatModals();
      this.callbacks.onLaunchMission?.(this.selectedMissionId);
    });
    this.q('#btn-go-map').addEventListener('click', () => {
      this.audio.playUiClick();
      this.engine.stop();
      this.hideCombatModals();
      this.showScreen('missionMap');
    });
  }

  q(sel) {
    return this.root.querySelector(sel);
  }

  showToast(msg) {
    const el = this.q('#tb-toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  setLoadingProgress(pct) {
    const clamped = Math.min(100, Math.max(0, Math.round(pct)));
    this.q('#loading-bar-fill').style.width = `${clamped}%`;
    this.q('#loading-bar-text').textContent = `LOADING... ${clamped}%`;
    this.q('#loading-progressbar').setAttribute('aria-valuenow', String(clamped));
  }

  showScreen(name) {
    this.currentScreen = name;
    this.root.querySelectorAll('.tb-screen').forEach((s) => s.classList.remove('active'));
    const mapId = {
      loading: '#screen-loading',
      intro: '#screen-intro',
      menu: '#screen-intro',
      missionMap: '#screen-missions',
      shop: '#screen-shop',
      achievements: '#screen-achievements',
      settings: '#screen-settings',
      gameplay: '#screen-gameplay',
    };
    const target = this.q(mapId[name] || '#screen-intro');
    if (target) target.classList.add('active');

    // Sync body dataset state for automation and lifecycle clarity
    if (name === 'gameplay') {
      document.body.dataset.state = this.engine.paused ? 'paused' : this.engine.ended ? 'gameover' : 'playing';
      this.stopIntroAnimation();
      this.updateMuteIcon();
      this.engine.resize(window.innerWidth, window.innerHeight);
    } else {
      document.body.dataset.state = name === 'intro' || name === 'menu' ? 'title' : name;
      if (name === 'intro' || name === 'menu') {
        this.startIntroAnimation();
      } else {
        this.stopIntroAnimation();
      }
    }

    this.refreshCurrencyBadges();
    ads.syncBannerForScreen(name).catch(() => {});
    if (name === 'missionMap') this.renderMissionMap();
    if (name === 'shop') {
      if (ads.isNativeEnvironment() && ads.isOnline() && !ads.rewardedLoaded && !ads.isRewardedLoading()) {
        ads
          .ensureInitialized()
          .then((ok) => {
            if (ok && !ads.rewardedLoaded && !ads.isRewardedLoading()) {
              return ads.preloadRewarded();
            }
            return false;
          })
          .catch(() => {});
      }
      this.renderShop();
    }
    if (name === 'achievements') this.renderAchievements();
    if (name === 'settings') this.renderSettings();
  }

  refreshCurrencyBadges() {
    const coins = this.saveData.coins || 0;
    const gems = this.saveData.gems || 0;
    const stars = getTotalStarsEarned(this.saveData);
    const unclaimed = getUnclaimedAchievementCount(this.saveData);

    const setText = (sel, val) => {
      const el = this.q(sel);
      if (el) el.textContent = val;
    };
    setText('#hud-coins', String(coins));
    setText('#hud-gems', String(gems));
    setText('#hud-stars', `${stars}/300`);
    setText('#map-stars-count', `${stars}/300`);
    setText('#map-coins-count', String(coins));
    setText('#shop-coins-count', String(coins));
    setText('#shop-gems-count', String(gems));
    setText('#ach-coins-count', String(coins));
    setText('#ach-gems-count', String(gems));
    setText('#intro-progress-line', `Mission ${this.saveData.unlockedMission} Unlocked · ${getCompletedMissionCount(this.saveData)}/100 Cleared`);

    const badge = this.q('#badge-ach-unclaimed');
    if (badge) {
      badge.textContent = String(unclaimed);
      badge.classList.toggle('hidden', unclaimed === 0);
    }

    const dailyRemaining = ads.getRemainingCooldownMs(this.saveData.cooldowns.dailyRewardAt, DAILY_COOLDOWN_MS);
    const dailyBtn = this.q('#btn-menu-daily');
    const dailyLbl = this.q('#daily-reward-label');
    if (dailyBtn && dailyLbl) {
      dailyBtn.disabled = dailyRemaining > 0;
      dailyLbl.textContent = dailyRemaining > 0 ? `DAILY (${ads.formatCooldown(dailyRemaining)})` : 'DAILY REWARD';
    }
  }

  claimDailyReward() {
    const rem = ads.getRemainingCooldownMs(this.saveData.cooldowns.dailyRewardAt, DAILY_COOLDOWN_MS);
    if (rem > 0) {
      this.showToast(`Daily reward ready in ${ads.formatCooldown(rem)}`);
      return;
    }
    this.saveData.cooldowns.dailyRewardAt = Date.now();
    this.saveData.coins += 300;
    this.saveData.gems += 3;
    this.saveData.stats.totalCoinsEarned += 300;
    this.saveData.stats.totalGemsEarned += 3;
    persistSaveData(this.saveData);
    this.audio.playPickup();
    this.refreshCurrencyBadges();
    this.showToast('Daily Bonus Claimed: +300 Coins & +3 Gems!');
  }

  /* ---- INTRO ANIMATED TANK CANVAS ---- */
  startIntroAnimation() {
    if (this.introRaf) return;
    this.introCanvas = this.q('#intro-bg-canvas');
    if (!this.introCanvas) return;
    this.introCtx = this.introCanvas.getContext('2d', { alpha: false });
    let last = performance.now();
    let acc = 0;

    const frame = (now) => {
      if (!this.introRaf) return;
      const raw = (now - last) / 1000;
      last = now;
      acc += raw;
      if (acc >= 0.04) {
        this.renderIntroFrame(Math.min(0.05, acc), now / 1000);
        acc = 0;
      }
      this.introRaf = requestAnimationFrame(frame);
    };
    this.renderIntroFrame(0.016, performance.now() / 1000);
    this.introRaf = requestAnimationFrame(frame);
  }

  stopIntroAnimation() {
    if (this.introRaf) {
      cancelAnimationFrame(this.introRaf);
      this.introRaf = null;
    }
  }

  renderIntroFrame(dt, t) {
    const c = this.introCanvas;
    const ctx = this.introCtx;
    if (!c || !ctx) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      this.introSkyGrad = null;
    }

    if (!this.introSkyGrad) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#090e17');
      sky.addColorStop(0.55, '#1b2638');
      sky.addColorStop(0.84, '#4b2517');
      sky.addColorStop(1, '#141920');
      this.introSkyGrad = sky;

      const glow = ctx.createRadialGradient(w * 0.25, h * 0.78, 20, w * 0.25, h * 0.78, w * 0.5);
      glow.addColorStop(0, 'rgba(249, 115, 22, 0.34)');
      glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      this.introGlowGrad = glow;
    }

    ctx.fillStyle = this.introSkyGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = this.introGlowGrad;
    ctx.fillRect(0, 0, w, h);

    // Parallax hills
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 40; x += 40) {
      const y = h * 0.74 + Math.sin(x * 0.005 + t * 0.35) * 18 + Math.cos(x * 0.011) * 9;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Floating embers / sparks
    for (const sp of this.introSparks) {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (sp.x < 0) sp.x = 1;
      if (sp.y < 0) { sp.y = 0.92; sp.x = Math.random(); }
      ctx.fillStyle = `rgba(251, 191, 36, ${sp.alpha})`;
      ctx.beginPath();
      ctx.arc(sp.x * w, sp.y * h, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground strip
    const groundY = h - 54;
    ctx.fillStyle = '#0f141b';
    ctx.fillRect(0, groundY, w, 54);
    ctx.fillStyle = '#293240';
    ctx.fillRect(0, groundY, w, 3);

    // Animated Tank rolling across the bottom
    this.introTankX += 84 * dt;
    if (this.introTankX > w + 140) this.introTankX = -140;

    if (Math.random() < dt * 12) {
      this.introSmoke.push({
        x: this.introTankX - 44,
        y: groundY - 22,
        r: 5,
        alpha: 0.55,
      });
    }
    for (let i = this.introSmoke.length - 1; i >= 0; i--) {
      const sm = this.introSmoke[i];
      sm.x -= 28 * dt;
      sm.y -= 24 * dt;
      sm.r += 14 * dt;
      sm.alpha -= 0.45 * dt;
      if (sm.alpha <= 0) {
        this.introSmoke.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(148, 163, 184, ${sm.alpha})`;
      ctx.beginPath();
      ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tx = this.introTankX;
    const ty = groundY - 6 + Math.sin(t * 14) * 1.1;
    ctx.save();
    ctx.translate(tx, ty);
    // Treads & wheels
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(-48, -10, 96, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#4b5563';
    for (let wx = -36; wx <= 36; wx += 18) {
      ctx.beginPath();
      ctx.arc(wx, -1, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hull
    ctx.fillStyle = '#5a7d3a';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-42, -26, 84, 18, 4);
    ctx.fill();
    ctx.stroke();
    // Turret + Barrel
    ctx.fillStyle = '#475569';
    ctx.fillRect(14, -38, 48, 7);
    ctx.fillStyle = '#6f9649';
    ctx.beginPath();
    ctx.roundRect(-22, -43, 44, 18, 6);
    ctx.fill();
    ctx.stroke();
    // Headlight beam
    ctx.fillStyle = 'rgba(254, 240, 138, 0.18)';
    ctx.beginPath();
    ctx.moveTo(42, -20);
    ctx.lineTo(135, -36);
    ctx.lineTo(135, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ---- MISSION MAP (100 NODES) ---- */
  renderMissionMap() {
    const listEl = this.q('#mission-nodes-scroll');
    const unlocked = this.saveData.unlockedMission || 1;
    let html = '';

    for (let i = 0; i < MISSIONS.length; i++) {
      const m = MISSIONS[i];
      if (i % 20 === 0) {
        const chapter = Math.floor(i / 20) + 1;
        html += `<div class="tb-chapter-banner">SECTOR ${chapter}: ${m.biomeName.toUpperCase()} (Missions ${i + 1}-${i + 20})</div>`;
      }
      const isUnlocked = m.id <= unlocked;
      const isSelected = m.id === this.selectedMissionId;
      const stars = this.saveData.stars[m.id] || 0;
      const isBoss = m.id % 10 === 0;

      html += `
        <button
          class="tb-mission-node ${isUnlocked ? 'unlocked' : 'locked'} ${isSelected ? 'selected' : ''} ${isBoss ? 'boss' : ''}"
          data-mission-id="${m.id}"
          aria-label="Mission ${m.id}: ${m.name}${isUnlocked ? '' : ' (Locked)'}"
        >
          <span class="tb-node-num tb-tabular">${m.id}</span>
          <span class="tb-node-stars">
            ${
              !isUnlocked
                ? createSvgIcon('lock', 14)
                : [1, 2, 3]
                    .map((s) => createSvgIcon(s <= stars ? 'star' : 'starEmpty', 12))
                    .join('')
            }
          </span>
          ${isBoss ? '<span class="tb-boss-tag">BOSS</span>' : ''}
        </button>
      `;
    }
    listEl.innerHTML = html;

    listEl.querySelectorAll('.tb-mission-node').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.missionId);
        this.audio.playUiClick();
        this.selectedMissionId = id;
        listEl.querySelectorAll('.tb-mission-node').forEach((n) => n.classList.toggle('selected', n === btn));
        this.renderMissionBriefing(id);
      });
    });

    this.renderMissionBriefing(this.selectedMissionId);
  }

  renderMissionBriefing(missionId) {
    const m = getMissionById(missionId);
    const unlocked = m.id <= (this.saveData.unlockedMission || 1);
    const stars = this.saveData.stars[m.id] || 0;
    const panel = this.q('#mission-briefing');

    panel.innerHTML = `
      <div class="tb-briefing-kicker">MISSION ${m.id} · ${m.biomeName.toUpperCase()}</div>
      <h3 class="tb-briefing-title">${m.name}</h3>
      <div class="tb-briefing-stars">
        ${[1, 2, 3].map((s) => createSvgIcon(s <= stars ? 'star' : 'starEmpty', 22)).join('')}
      </div>
      <p class="tb-briefing-obj"><strong>Objective:</strong> ${m.objectiveText}</p>
      <p class="tb-briefing-desc">${m.description}</p>
      <div class="tb-briefing-meta tb-tabular">
        <div><span>Enemies</span><strong>${m.enemyCount}${m.boss ? ' + Boss' : ''}</strong></div>
        <div><span>Time Limit</span><strong>${m.timeLimit}s</strong></div>
        <div><span>Reward</span><strong>${m.rewards.coins}c · ${m.rewards.gems}g</strong></div>
      </div>
      <button id="btn-launch-mission" data-start="true" class="tb-btn tb-btn-play tb-launch-btn" ${unlocked ? '' : 'disabled'}>
        ${unlocked ? 'DEPLOY TO BATTLE' : `LOCKED (Clear Mission ${m.id - 1})`}
      </button>
    `;

    const launchBtn = this.q('#btn-launch-mission');
    if (launchBtn && unlocked) {
      launchBtn.addEventListener('click', () => {
        this.audio.playUiClick();
        this.callbacks.onLaunchMission?.(m.id);
      });
    }
  }

  /* ---- SHOP (MAGOZA) ---- */
  renderShop() {
    this.renderShopAdStrip();
    const grid = this.q('#shop-items-grid');
    const curTank = getTankById(this.saveData.equippedTank);
    let html = '';

    if (this.shopTab === 'tanks') {
      html = TANKS.map((t) => {
        const owned = this.saveData.ownedTanks.includes(t.id);
        const equipped = this.saveData.equippedTank === t.id;
        const hpDiff = t.stats.maxHp - curTank.stats.maxHp;
        const dmgDiff = t.stats.damage - curTank.stats.damage;
        const spdDiff = t.stats.speed - curTank.stats.speed;

        const diffBadge = (v) =>
          v === 0 ? '' : `<span class="${v > 0 ? 'tb-pos' : 'tb-neg'}">(${v > 0 ? '+' : ''}${v})</span>`;

        return `
          <article class="tb-shop-card ${equipped ? 'equipped' : ''}">
            <div class="tb-shop-card-top">
              <div class="tb-tank-swatch" style="background:${t.color}; border-color:${t.accent}"></div>
              <div>
                <h4 class="tb-shop-name">${t.name}</h4>
                <div class="tb-shop-role">${t.role}</div>
              </div>
            </div>
            <p class="tb-shop-desc">${t.description}</p>
            <div class="tb-shop-ability">${t.ability}</div>
            <div class="tb-stat-compare tb-tabular">
              <span>HP: ${t.stats.maxHp} ${!equipped ? diffBadge(hpDiff) : ''}</span>
              <span>DMG: ${t.stats.damage} ${!equipped ? diffBadge(dmgDiff) : ''}</span>
              <span>SPD: ${t.stats.speed} ${!equipped ? diffBadge(spdDiff) : ''}</span>
            </div>
            <button class="tb-btn ${equipped ? 'tb-btn-settings' : owned ? 'tb-btn-garage' : 'tb-btn-shop'} tb-card-cta"
              data-buy-cat="tanks" data-buy-id="${t.id}" ${equipped ? 'disabled' : ''}>
              ${
                equipped
                  ? 'EQUIPPED'
                  : owned
                    ? 'EQUIP TANK'
                    : `${t.price.coins} Coins${t.price.gems > 0 ? ` + ${t.price.gems} Gems` : ''}`
              }
            </button>
          </article>
        `;
      }).join('');
    } else if (this.shopTab === 'weapons' || this.shopTab === 'armor') {
      const list = this.shopTab === 'weapons' ? WEAPON_UPGRADES : ARMOR_UPGRADES;
      const levels = this.shopTab === 'weapons' ? this.saveData.weaponUpgrades : this.saveData.armorUpgrades;
      html = list
        .map((u) => {
          const lvl = levels[u.id] || 0;
          const maxed = lvl >= u.maxLevel;
          const price = getUpgradePrice(u, lvl);
          return `
            <article class="tb-shop-card">
              <div class="tb-shop-card-top">
                <h4 class="tb-shop-name">${u.name}</h4>
                <span class="tb-lvl-text tb-tabular">Lv ${lvl}/${u.maxLevel}</span>
              </div>
              <p class="tb-shop-desc">${u.description}</p>
              <div class="tb-progress-track"><div class="tb-progress-fill" style="width:${(lvl / u.maxLevel) * 100}%"></div></div>
              <button class="tb-btn ${maxed ? 'tb-btn-settings' : 'tb-btn-shop'} tb-card-cta"
                data-buy-cat="${this.shopTab}" data-buy-id="${u.id}" ${maxed ? 'disabled' : ''}>
                ${maxed ? 'MAX LEVEL' : `UPGRADE · ${price.coins}c${price.gems > 0 ? ` + ${price.gems}g` : ''}`}
              </button>
            </article>
          `;
        })
        .join('');
    } else if (this.shopTab === 'skins') {
      html = SKINS.map((s) => {
        const owned = this.saveData.ownedSkins.includes(s.id);
        const equipped = this.saveData.equippedSkin === s.id;
        return `
          <article class="tb-shop-card ${equipped ? 'equipped' : ''}">
            <div class="tb-shop-card-top">
              <div class="tb-tank-swatch" style="background:${s.hull || '#5a7d3a'}; border-color:${s.stripe}"></div>
              <h4 class="tb-shop-name">${s.name}</h4>
            </div>
            <p class="tb-shop-desc">${s.description}</p>
            <button class="tb-btn ${equipped ? 'tb-btn-settings' : owned ? 'tb-btn-garage' : 'tb-btn-shop'} tb-card-cta"
              data-buy-cat="skins" data-buy-id="${s.id}" ${equipped ? 'disabled' : ''}>
              ${equipped ? 'EQUIPPED' : owned ? 'EQUIP SKIN' : `${s.price.coins}c${s.price.gems > 0 ? ` + ${s.price.gems}g` : ''}`}
            </button>
          </article>
        `;
      }).join('');
    } else if (this.shopTab === 'powerups') {
      html = POWER_UPS.map((p) => {
        const qty = this.saveData.powerUps[p.id] || 0;
        return `
          <article class="tb-shop-card">
            <div class="tb-shop-card-top">
              <h4 class="tb-shop-name">${p.name}</h4>
              <span class="tb-lvl-text tb-tabular">Owned: ${qty}</span>
            </div>
            <p class="tb-shop-desc">${p.description}</p>
            <div class="tb-shop-ability">Battle Key: [${p.hotkey}]</div>
            <button class="tb-btn tb-btn-shop tb-card-cta" data-buy-cat="powerups" data-buy-id="${p.id}">
              BUY +1 · ${p.price.coins}c${p.price.gems > 0 ? ` + ${p.price.gems}g` : ''}
            </button>
          </article>
        `;
      }).join('');
    }

    grid.innerHTML = html;
    grid.querySelectorAll('[data-buy-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playUiClick();
        const cat = btn.dataset.buyCat;
        const id = btn.dataset.buyId;
        this.handleShopClick(cat, id);
      });
    });
  }

  renderShopAdStrip() {
    const strip = this.q('#shop-ad-strip');
    if (!strip) return;

    const online = ads.isOnline();
    const nativeEnv = ads.isNativeEnvironment();
    const isBusy = this.adClaimLock || ads.rewardedInFlight || ads.isRewardedLoading();

    const coinCd = ads.getRemainingCooldownMs(this.saveData.cooldowns.adCoinsAt, AD_COOLDOWNS_MS.BONUS_COINS);
    const repCd = ads.getRemainingCooldownMs(this.saveData.cooldowns.adRepairAt, AD_COOLDOWNS_MS.FREE_REPAIR);
    const shdCd = ads.getRemainingCooldownMs(this.saveData.cooldowns.adShieldAt, AD_COOLDOWNS_MS.FREE_SHIELD);

    const spinner = '<span class="tb-spinner" aria-hidden="true"></span>';

    const renderBtnLabel = (placement, defaultLabel, cdMs) => {
      if (this.pendingAdPlacement === placement && isBusy) {
        return `${spinner} Loading Ad...`;
      }
      if (cdMs > 0) {
        return `${defaultLabel} (${ads.formatCooldown(cdMs)})`;
      }
      return defaultLabel;
    };

    let statusNote = '';
    if (!online) {
      statusNote =
        '<span class="tb-offline-note">Offline Mode — Connect to the internet to watch rewarded ads. All gameplay &amp; shop items work 100% offline.</span>';
    } else if (!nativeEnv) {
      statusNote =
        '<span class="tb-offline-note">Browser Preview — Real Google AdMob rewarded ads require the installed Android APK.</span>';
    } else if (isBusy) {
      statusNote =
        `<span class="tb-offline-note tb-ad-loading-note">${spinner} Loading Google AdMob rewarded video...</span>`;
    } else if (!ads.initialized || !ads.nativeAvailable) {
      if (ads.lastInitError) {
        statusNote =
          `<span class="tb-offline-note tb-ad-error-note">AdMob SDK Error: ${ads.lastInitError.userMessage} Tap a button to retry.</span>`;
      } else {
        statusNote =
          `<span class="tb-offline-note tb-ad-loading-note">${spinner} Initializing Google AdMob SDK...</span>`;
      }
    } else if (!ads.canRequestAds) {
      statusNote =
        '<span class="tb-offline-note tb-ad-error-note">Ad consent required. Open Settings &rarr; Privacy Options.</span>';
    } else if (ads.rewardedLoaded) {
      statusNote =
        '<span class="tb-offline-note tb-ad-ready-note">AdMob Rewarded Ad Ready — Tap any reward button to watch.</span>';
    } else if (ads.lastRewardedError) {
      statusNote =
        `<span class="tb-offline-note tb-ad-error-note">AdMob Notice (${ads.lastRewardedError.userMessage}) Tap a button to retry.</span>`;
    } else {
      statusNote =
        '<span class="tb-offline-note">Tap any reward button to load and watch an AdMob video ad.</span>';
    }

    const disableAds = !online || !nativeEnv || isBusy;

    strip.innerHTML = `
      <div class="tb-ad-strip-buttons">
        <button id="btn-ad-coins" class="tb-btn tb-btn-play tb-ad-btn" ${disableAds || coinCd > 0 ? 'disabled' : ''}>
          ${renderBtnLabel('coins', 'Watch Ad & Get Reward (+500 Coins)', coinCd)}
        </button>
        <button id="btn-ad-repair" class="tb-btn tb-btn-garage tb-ad-btn" ${disableAds || repCd > 0 ? 'disabled' : ''}>
          ${renderBtnLabel('repair', 'Watch Ad: Free Repair Kit', repCd)}
        </button>
        <button id="btn-ad-shield" class="tb-btn tb-btn-ach tb-ad-btn" ${disableAds || shdCd > 0 ? 'disabled' : ''}>
          ${renderBtnLabel('shield', 'Watch Ad: Free Shield Cell', shdCd)}
        </button>
      </div>
      ${statusNote ? `<div class="tb-ad-strip-status">${statusNote}</div>` : ''}
    `;

    this.q('#btn-ad-coins')?.addEventListener('click', () => this.triggerShopRewardAd('coins'));
    this.q('#btn-ad-repair')?.addEventListener('click', () => this.triggerShopRewardAd('repair'));
    this.q('#btn-ad-shield')?.addEventListener('click', () => this.triggerShopRewardAd('shield'));
  }

  async triggerShopRewardAd(placement) {
    if (this.adClaimLock || ads.rewardedInFlight) {
      this.showToast('Please wait for the current ad request to finish.');
      return;
    }

    const cooldownMap = {
      coins: [this.saveData.cooldowns.adCoinsAt, AD_COOLDOWNS_MS.BONUS_COINS],
      repair: [this.saveData.cooldowns.adRepairAt, AD_COOLDOWNS_MS.FREE_REPAIR],
      shield: [this.saveData.cooldowns.adShieldAt, AD_COOLDOWNS_MS.FREE_SHIELD],
    };
    const [lastTs, cdDuration] = cooldownMap[placement] || [0, 0];
    const rem = ads.getRemainingCooldownMs(lastTs, cdDuration);
    if (rem > 0) {
      this.showToast(`Reward ready in ${ads.formatCooldown(rem)}.`);
      this.renderShopAdStrip();
      return;
    }

    this.adClaimLock = true;
    this.pendingAdPlacement = placement;
    this.renderShopAdStrip();

    try {
      const res = await ads.showRewardedAd(placement);
      if (!res || res.rewarded !== true) {
        this.showToast(res?.reason || 'Ad not available. No reward granted.');
        return;
      }

      const currentRem = ads.getRemainingCooldownMs(
        placement === 'coins'
          ? this.saveData.cooldowns.adCoinsAt
          : placement === 'repair'
            ? this.saveData.cooldowns.adRepairAt
            : this.saveData.cooldowns.adShieldAt,
        cdDuration
      );
      if (currentRem > 0) {
        this.showToast('Reward already claimed for this cooldown period.');
        return;
      }

      if (placement === 'coins') {
        this.saveData.cooldowns.adCoinsAt = Date.now();
        this.saveData.coins += 500;
        this.saveData.stats.totalCoinsEarned += 500;
        this.showToast('+500 Bonus Coins Received!');
      } else if (placement === 'repair') {
        this.saveData.cooldowns.adRepairAt = Date.now();
        this.saveData.powerUps.repairKit = (this.saveData.powerUps.repairKit || 0) + 1;
        this.showToast('+1 Free Repair Kit Received!');
      } else if (placement === 'shield') {
        this.saveData.cooldowns.adShieldAt = Date.now();
        this.saveData.powerUps.shieldBoost = (this.saveData.powerUps.shieldBoost || 0) + 1;
        this.showToast('+1 Free Shield Cell Received!');
      }
      this.audio.playPickup();
      persistSaveData(this.saveData);
      this.refreshCurrencyBadges();
      this.renderShop();
    } finally {
      this.adClaimLock = false;
      this.pendingAdPlacement = null;
      this.renderShopAdStrip();
    }
  }

  handleShopClick(cat, id) {
    // Immediate equip if already owned
    if (
      (cat === 'tanks' && this.saveData.ownedTanks.includes(id)) ||
      (cat === 'skins' && this.saveData.ownedSkins.includes(id))
    ) {
      const res = purchaseShopItem(this.saveData, cat, id);
      if (res.ok) {
        this.saveData = persistSaveData(res.saveData);
        this.callbacks.onSaveUpdated?.(this.saveData);
        this.showToast('Equipped!');
        this.renderShop();
      }
      return;
    }

    // Determine item label & price for confirmation popup
    let title = id;
    let price = null;
    if (cat === 'tanks') {
      const item = TANKS.find((t) => t.id === id);
      title = item.name;
      price = item.price;
    } else if (cat === 'skins') {
      const item = SKINS.find((s) => s.id === id);
      title = item.name;
      price = item.price;
    } else if (cat === 'weapons' || cat === 'armor') {
      const list = cat === 'weapons' ? WEAPON_UPGRADES : ARMOR_UPGRADES;
      const levels = cat === 'weapons' ? this.saveData.weaponUpgrades : this.saveData.armorUpgrades;
      const item = list.find((u) => u.id === id);
      title = `${item.name} Lv ${(levels[id] || 0) + 1}`;
      price = getUpgradePrice(item, levels[id] || 0);
    } else if (cat === 'powerups') {
      const item = POWER_UPS.find((p) => p.id === id);
      title = `${item.name} (+1)`;
      price = item.price;
    }

    if (!canAfford(this.saveData, price)) {
      this.showToast('Not enough Coins or Gems!');
      return;
    }

    this.openConfirmDialog(
      'Confirm Purchase',
      `Purchase <strong>${title}</strong> for <strong>${price.coins} Coins${price.gems > 0 ? ` + ${price.gems} Gems` : ''}</strong>?`,
      'CONFIRM BUY',
      () => {
        const res = purchaseShopItem(this.saveData, cat, id);
        if (res.ok) {
          this.saveData = persistSaveData(res.saveData);
          this.callbacks.onSaveUpdated?.(this.saveData);
          this.audio.playPickup();
          this.refreshCurrencyBadges();
          this.renderShop();
          this.showToast(`Purchased ${title}!`);
        } else {
          this.showToast(res.reason || 'Purchase failed');
        }
      }
    );
  }

  /* ---- ACHIEVEMENTS (32) ---- */
  renderAchievements() {
    const listEl = this.q('#achievements-list');
    let completedTotal = 0;

    listEl.innerHTML = ACHIEVEMENTS.map((ach) => {
      const prog = getAchievementProgress(ach, this.saveData);
      if (prog.completed) completedTotal += 1;
      return `
        <article class="tb-ach-card ${prog.completed ? 'completed' : ''} ${prog.claimed ? 'claimed' : ''}">
          <div class="tb-ach-info">
            <div class="tb-ach-head">
              <h4>${ach.name}</h4>
              <span class="tb-tabular tb-ach-frac">${prog.current}/${prog.target}</span>
            </div>
            <p class="tb-ach-desc">${ach.description}</p>
            <div class="tb-progress-track"><div class="tb-progress-fill" style="width:${prog.percent}%"></div></div>
          </div>
          <div class="tb-ach-action">
            <span class="tb-ach-reward tb-tabular">+${ach.reward.coins}c · +${ach.reward.gems}g</span>
            <button class="tb-btn ${prog.claimed ? 'tb-btn-settings' : prog.completed ? 'tb-btn-play' : 'tb-btn-settings'} tb-claim-btn"
              data-claim-ach="${ach.id}" ${!prog.completed || prog.claimed ? 'disabled' : ''}>
              ${prog.claimed ? 'CLAIMED' : prog.completed ? 'CLAIM' : 'LOCKED'}
            </button>
          </div>
        </article>
      `;
    }).join('');

    this.q('#ach-completed-count').textContent = `${completedTotal}/${ACHIEVEMENTS.length}`;

    listEl.querySelectorAll('[data-claim-ach]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = claimAchievement(this.saveData, btn.dataset.claimAch);
        if (res.ok) {
          this.saveData = persistSaveData(res.saveData);
          this.callbacks.onSaveUpdated?.(this.saveData);
          this.audio.playPickup();
          this.refreshCurrencyBadges();
          this.renderAchievements();
          this.showToast(`Claimed +${res.reward.coins} Coins & +${res.reward.gems} Gems!`);
        }
      });
    });
  }

  /* ---- SETTINGS ---- */
  renderSettings() {
    const s = this.saveData.settings;
    const diag = ads.getDiagnosticSummary();
    const isNative = ads.isNativeEnvironment();
    const showPrivacyBtn = ads.canShowPrivacyOptions();
    const container = this.q('#settings-content');
    container.innerHTML = `
      <div class="tb-settings-card">
        <div class="tb-setting-row">
          <div>
            <strong>Sound Effects</strong>
            <p>Cannon fire, explosions, reload clicks, and UI audio</p>
          </div>
          <button id="tog-sound" class="tb-btn ${s.sound ? 'tb-btn-play' : 'tb-btn-settings'}">${s.sound ? 'ON' : 'OFF'}</button>
        </div>
        <div class="tb-setting-row">
          <div>
            <strong>Background Music</strong>
            <p>Offline synthesized tactical soundtrack</p>
          </div>
          <button id="tog-music" class="tb-btn ${s.music ? 'tb-btn-play' : 'tb-btn-settings'}">${s.music ? 'ON' : 'OFF'}</button>
        </div>
        <div class="tb-setting-row">
          <div>
            <strong>Haptic Vibration</strong>
            <p>Android tactile feedback on heavy impacts and explosions</p>
          </div>
          <button id="tog-vib" class="tb-btn ${s.vibration ? 'tb-btn-play' : 'tb-btn-settings'}">${s.vibration ? 'ON' : 'OFF'}</button>
        </div>
        <div class="tb-setting-row">
          <div>
            <strong>Google AdMob Status (${diag.environment})</strong>
            <p>SDK: ${diag.sdk} · Banner: ${diag.banner} · Rewarded: ${diag.rewarded} · App Open: ${diag.appOpen}</p>
          </div>
          <div class="tb-setting-actions">
            ${showPrivacyBtn ? '<button id="btn-ad-privacy" class="tb-btn tb-btn-settings">PRIVACY</button>' : ''}
            ${isNative ? '<button id="btn-retry-ads" class="tb-btn tb-btn-garage">RETRY ADS</button>' : ''}
          </div>
        </div>
        <div class="tb-setting-row">
          <div>
            <strong>Android APK Build & AdMob Guide</strong>
            <p>View Capacitor build commands, AdMob ID instructions, and offline architecture</p>
          </div>
          <button id="btn-open-apk-guide" class="tb-btn tb-btn-garage">VIEW GUIDE</button>
        </div>
        <div class="tb-setting-row">
          <div>
            <strong>Reset Campaign Progress</strong>
            <p>Clears coins, unlocked missions, upgrades, and achievements</p>
          </div>
          <button id="btn-reset-save" class="tb-btn tb-btn-danger">RESET SAVE</button>
        </div>
        <div class="tb-about-box">
          <strong>Tank Battle 2D — Offline Android APK Edition</strong>
          <p>100-mission single-player campaign · 8 tanks · 32 achievements · 100% offline HTML5 Canvas + Capacitor WebView.</p>
        </div>
      </div>
    `;

    this.q('#tog-sound').addEventListener('click', () => {
      s.sound = !s.sound;
      this.audio.applySettings(s);
      persistSaveData(this.saveData);
      this.renderSettings();
    });
    this.q('#tog-music').addEventListener('click', () => {
      s.music = !s.music;
      this.audio.applySettings(s);
      if (s.music) this.audio.startMusic('menu');
      persistSaveData(this.saveData);
      this.renderSettings();
    });
    this.q('#tog-vib').addEventListener('click', () => {
      s.vibration = !s.vibration;
      this.audio.applySettings(s);
      persistSaveData(this.saveData);
      this.renderSettings();
    });
    this.q('#btn-ad-privacy')?.addEventListener('click', async () => {
      const res = await ads.showPrivacyOptionsForm();
      if (!res.ok) this.showToast(res.reason || 'Privacy form unavailable.');
      this.renderSettings();
    });
    this.q('#btn-retry-ads')?.addEventListener('click', async () => {
      this.showToast('Retrying AdMob initialization & ad requests...');
      await ads.retryAllAds();
      this.renderSettings();
    });
    this.q('#btn-open-apk-guide').addEventListener('click', () => {
      this.openApkGuideDialog();
    });
    this.q('#btn-reset-save').addEventListener('click', () => {
      this.openConfirmDialog(
        'Reset All Progress?',
        'This will erase all unlocked missions, tanks, upgrades, coins, gems, and achievements.',
        'YES, RESET EVERYTHING',
        () => {
          this.saveData = resetAllSaveData();
          this.selectedMissionId = 1;
          this.callbacks.onSaveUpdated?.(this.saveData);
          this.refreshCurrencyBadges();
          this.renderSettings();
          this.showToast('Save data reset to Mission 1.');
        }
      );
    });
  }

  /* ---- GAMEPLAY HUD & MODALS ---- */
  updateGameplayHud(hud) {
    const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
    this.q('#hud-hp-fill').style.width = `${hpPct}%`;
    this.q('#hud-hp-ghost').style.width = `${hpPct}%`;
    this.q('#hud-hp-val').textContent = `${hud.hp}/${hud.maxHp}`;

    const shdRow = this.q('#hud-shield-row');
    shdRow.classList.toggle('hidden', hud.maxShield <= 0 && hud.shield <= 0);
    const shdPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield || 60)) * 100));
    this.q('#hud-shield-fill').style.width = `${shdPct}%`;
    this.q('#hud-shield-val').textContent = String(hud.shield);

    this.q('#hud-reload-fill').style.width = `${Math.round(hud.reloadRatio * 100)}%`;

    const allyWrap = this.q('#hud-ally-bar-wrap');
    if (hud.baseHp !== null) {
      allyWrap.classList.remove('hidden');
      this.q('#hud-ally-label').textContent = 'BASE';
      const pct = Math.max(0, Math.round((hud.baseHp / hud.baseMaxHp) * 100));
      this.q('#hud-ally-fill').style.width = `${pct}%`;
      this.q('#hud-ally-val').textContent = `${pct}%`;
    } else if (hud.convoyHp !== null) {
      allyWrap.classList.remove('hidden');
      this.q('#hud-ally-label').textContent = 'CONVOY';
      const pct = Math.max(0, Math.round((hud.convoyHp / hud.convoyMaxHp) * 100));
      this.q('#hud-ally-fill').style.width = `${pct}%`;
      this.q('#hud-ally-val').textContent = `${pct}%`;
    } else {
      allyWrap.classList.add('hidden');
    }

    const m = this.engine.mission;
    if (m) {
      this.q('#hud-mission-title').textContent = `M${m.id}: ${m.objectiveText}`;
      const meta =
        m.type === 'survive'
          ? `Survive: ${hud.surviveTimer}s · Kills: ${hud.kills}`
          : m.type === 'defend_waves'
            ? `Wave ${hud.wave}/${hud.totalWaves} · Left: ${hud.enemiesRemaining} · Time: ${hud.timeRemaining}s`
            : `Enemies: ${hud.enemiesRemaining} · Time: ${hud.timeRemaining}s`;
      this.q('#hud-mission-meta').textContent = meta;
    }

    const bossBar = this.q('#hud-boss-bar');
    if (hud.bossName) {
      bossBar.classList.remove('hidden');
      this.q('#hud-boss-name').textContent = `${hud.bossName} (${hud.bossHp}/${hud.bossMaxHp})`;
      this.q('#hud-boss-fill').style.width = `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`;
    } else {
      bossBar.classList.add('hidden');
    }

    // Power-up counts
    this.q('#cnt-pu-repair').textContent = String(hud.powerUps.repairKit || 0);
    this.q('#cnt-pu-shield').textContent = String(hud.powerUps.shieldBoost || 0);
    this.q('#cnt-pu-dmg').textContent = String(hud.powerUps.damageBoost || 0);
    this.q('#cnt-pu-spd').textContent = String(hud.powerUps.speedBoost || 0);

    // Special weapon buttons
    const rktBtn = this.q('#btn-act-rocket');
    rktBtn.classList.toggle('hidden', !hud.rocketUnlocked);
    rktBtn.disabled = hud.rocketCooldown > 0;
    rktBtn.textContent = hud.rocketCooldown > 0 ? `${hud.rocketCooldown.toFixed(1)}s` : 'RKT';

    const mineBtn = this.q('#btn-act-mine');
    mineBtn.classList.toggle('hidden', !hud.mineUnlocked);
    mineBtn.disabled = hud.mineCooldown > 0;
    mineBtn.textContent = hud.mineCooldown > 0 ? `${hud.mineCooldown.toFixed(1)}s` : 'MINE';

    const empBtn = this.q('#btn-act-emp');
    empBtn.classList.toggle('hidden', !hud.empUnlocked);
    empBtn.disabled = hud.empCooldown > 0;
    empBtn.textContent = hud.empCooldown > 0 ? `${hud.empCooldown.toFixed(1)}s` : 'EMP';
  }

  updateMuteIcon() {
    const btn = this.q('#btn-hud-mute');
    if (btn) {
      btn.innerHTML = createSvgIcon(this.saveData.settings.sound ? 'soundOn' : 'soundOff', 18);
    }
  }

  showPauseModal(show) {
    this.q('#modal-pause').classList.toggle('hidden', !show);
    if (show && this.engine.mission) {
      this.q('#pause-mission-sub').textContent = `Mission ${this.engine.mission.id}: ${this.engine.mission.name}`;
      document.body.dataset.state = 'paused';
    } else if (this.currentScreen === 'gameplay' && !this.engine.ended) {
      document.body.dataset.state = 'playing';
    }
  }

  hideCombatModals() {
    this.q('#modal-pause').classList.add('hidden');
    this.q('#modal-victory').classList.add('hidden');
    this.q('#modal-gameover').classList.add('hidden');
  }

  showMissionVictory(result, rewardCoins, rewardGems) {
    document.body.dataset.state = 'gameover';
    this.q('#modal-victory').classList.remove('hidden');
    this.q('#victory-stars').innerHTML = [1, 2, 3]
      .map((s) => createSvgIcon(s <= result.stars ? 'star' : 'starEmpty', 34))
      .join('');
    this.q('#victory-stats').innerHTML = `
      <div><span>Clear Time</span><strong>${Math.round(result.timeElapsed)}s</strong></div>
      <div><span>Enemies Destroyed</span><strong>${result.kills}</strong></div>
      <div><span>Damage Taken</span><strong>${result.damageTaken}</strong></div>
      <div><span>Earned Reward</span><strong>+${rewardCoins}c · +${rewardGems}g</strong></div>
    `;
    this.q('#btn-vic-next').classList.toggle('hidden', result.mission.id >= 100);
  }

  showMissionFailed(result) {
    document.body.dataset.state = 'gameover';
    this.lastMissionResult = result;
    this.q('#modal-gameover').classList.remove('hidden');
    this.q('#gameover-reason').textContent = result.reason || 'Mission Failed';
    this.q('#gameover-stats').innerHTML = `
      <div><span>Enemies Killed</span><strong>${result.kills}</strong></div>
      <div><span>Time Survived</span><strong>${Math.round(result.timeElapsed)}s</strong></div>
      <div><span>Damage Dealt</span><strong>${result.damageDealt}</strong></div>
    `;
    if (
      result?.canRevive &&
      ads.isNativeEnvironment() &&
      ads.isOnline() &&
      !ads.rewardedLoaded &&
      !ads.isRewardedLoading()
    ) {
      ads
        .ensureInitialized()
        .then((ok) => {
          if (ok && !ads.rewardedLoaded && !ads.isRewardedLoading()) {
            return ads.preloadRewarded();
          }
          return false;
        })
        .catch(() => {});
    }
    this.refreshReviveModalState(result);
  }

  refreshReviveModalState(result) {
    const reviveBtn = this.q('#btn-go-revive');
    const note = this.q('#gameover-ad-note');
    if (!reviveBtn || !note) return;

    if (!result?.canRevive) {
      reviveBtn.classList.add('hidden');
      note.textContent = 'Revive already used this mission (1 revive max per mission).';
      return;
    }

    if (!ads.isOnline()) {
      reviveBtn.classList.add('hidden');
      note.textContent = 'Ad not available (offline mode). Return to map or retry anytime.';
      return;
    }

    if (!ads.isNativeEnvironment()) {
      reviveBtn.classList.add('hidden');
      note.textContent = 'Rewarded revive is active in the Android APK build.';
      return;
    }

    reviveBtn.classList.remove('hidden');
    if (this.adClaimLock || ads.rewardedInFlight || ads.isRewardedLoading()) {
      reviveBtn.disabled = true;
      reviveBtn.innerHTML = '<span class="tb-spinner" aria-hidden="true"></span> LOADING AD...';
      note.textContent = 'Loading rewarded video ad...';
    } else if (!ads.initialized || !ads.nativeAvailable) {
      reviveBtn.disabled = false;
      reviveBtn.textContent = 'WATCH AD TO REVIVE';
      note.textContent = ads.lastInitError
        ? `AdMob SDK Error: ${ads.lastInitError.userMessage} Tap to retry.`
        : 'Initializing AdMob SDK... Tap to retry.';
    } else if (!ads.rewardedLoaded && ads.lastRewardedError) {
      reviveBtn.disabled = false;
      reviveBtn.textContent = 'RETRY AD TO REVIVE';
      note.textContent = `${ads.lastRewardedError.userMessage} Tap to try again.`;
    } else {
      reviveBtn.disabled = false;
      reviveBtn.textContent = 'WATCH AD TO REVIVE';
      note.textContent =
        'Watch a rewarded video ad to revive at your exact position with full HP (1x/mission).';
    }
  }

  async handleReviveAdClick() {
    if (this.adClaimLock || ads.rewardedInFlight) return;
    if (!this.lastMissionResult?.canRevive) return;

    const btn = this.q('#btn-go-revive');
    this.adClaimLock = true;
    btn.disabled = true;
    btn.innerHTML = '<span class="tb-spinner" aria-hidden="true"></span> LOADING AD...';

    try {
      const res = await ads.showRewardedAd('revive');
      if (!res || res.rewarded !== true) {
        this.q('#gameover-ad-note').textContent = res?.reason || 'Ad not available. No revive granted.';
        this.refreshReviveModalState(this.lastMissionResult);
        return;
      }
      this.lastMissionResult.canRevive = false;
      this.saveData.stats.totalRevivesUsed += 1;
      persistSaveData(this.saveData);
      this.hideCombatModals();
      document.body.dataset.state = 'playing';
      this.engine.revivePlayer();
    } finally {
      this.adClaimLock = false;
      if (!this.q('#modal-gameover')?.classList.contains('hidden')) {
        this.refreshReviveModalState(this.lastMissionResult);
      }
    }
  }

  openConfirmDialog(title, htmlBody, confirmLabel, onConfirm) {
    const modal = this.q('#modal-dialog');
    const card = this.q('#dialog-card');
    card.innerHTML = `
      <h3 class="tb-modal-title">${title}</h3>
      <p class="tb-modal-sub">${htmlBody}</p>
      <div class="tb-modal-actions">
        <button id="dlg-confirm" class="tb-btn tb-btn-play">${confirmLabel}</button>
        <button id="dlg-cancel" class="tb-btn tb-btn-settings">CANCEL</button>
      </div>
    `;
    modal.classList.remove('hidden');
    this.q('#dlg-confirm').addEventListener('click', () => {
      modal.classList.add('hidden');
      onConfirm();
    });
    this.q('#dlg-cancel').addEventListener('click', () => {
      modal.classList.add('hidden');
    });
  }

  openApkGuideDialog() {
    const modal = this.q('#modal-dialog');
    const card = this.q('#dialog-card');
    card.innerHTML = `
      <h3 class="tb-modal-title">ANDROID APK &amp; ADMOB GUIDE</h3>
      <div class="tb-guide-scroll">
        <p><strong>1. Build Commands (Terminal in Project Folder):</strong></p>
        <pre>npm install
npx cap sync android
npx cap open android</pre>
        <p><strong>2. Build APK in Android Studio:</strong><br/>Menu: <em>Build &rarr; Build Bundle(s) / APK(s) &rarr; Build APK(s)</em>.<br/>Output: <code>android/app/build/outputs/apk/debug/app-debug.apk</code></p>
        <p><strong>3. Configured AdMob Placements:</strong><br/>
        • App ID configured in <code>android/app/src/main/AndroidManifest.xml</code><br/>
        • Banner (menu bottom), Rewarded (shop &amp; revive), and App Open (launch/resume) configured in <code>www/ads.js</code></p>
      </div>
      <div class="tb-modal-actions">
        <button id="dlg-guide-close" class="tb-btn tb-btn-play">CLOSE</button>
      </div>
    `;
    modal.classList.remove('hidden');
    this.q('#dlg-guide-close').addEventListener('click', () => modal.classList.add('hidden'));
  }
}
