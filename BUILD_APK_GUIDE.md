# Tank Battle 2D — Complete Android APK Build & Setup Guide

## 1. Project File Structure

```text
tank-battle-2d/
├── package.json
├── capacitor.config.json
├── BUILD_APK_GUIDE.md
├── www/                              # 100% offline Capacitor web bundle
│   ├── index.html
│   ├── style.css
│   ├── main.js                       # Entry point, screen manager, multitouch/keyboard input, loop
│   ├── game.js                       # Core 60 FPS game loop, seeded arenas, collision, minimap
│   ├── player.js                     # Player tank controller, weapons, shields, renderer
│   ├── enemy.js                      # Pooled Enemy AI (light, heavy, sniper, bomber, 10 bosses)
│   ├── bullet.js                     # Pooled projectiles (shells, MG, rockets, mines, boss orbs)
│   ├── particle.js                   # Ring-buffer particle system (explosions, smoke, tracks)
│   ├── ui.js                         # Screen manager, intro canvas, 100-mission map, shop, HUD
│   ├── missions.js                   # All 100 campaign mission definitions & star rating math
│   ├── shop.js                       # 8 tanks, 5 weapons, 3 armor tracks, 6 skins, 5 power-ups
│   ├── achievements.js               # 32 achievements with progress tracking & rewards
│   ├── ads.js                        # Optional AdMob Rewarded Video Ads (offline-safe)
│   ├── save.js                       # LocalStorage + Capacitor Preferences persistence
│   ├── audio.js                      # Offline Web Audio API sound & music synthesizer
│   └── assets/
│       ├── icon.svg
│       └── splash.svg
└── android/                          # Native Android Gradle project
    ├── build.gradle
    ├── settings.gradle
    ├── variables.gradle
    ├── capacitor.settings.gradle
    └── app/
        ├── build.gradle
        ├── capacitor.build.gradle
        └── src/main/
            ├── AndroidManifest.xml
            ├── java/com/ironclad/tankbattle2d/MainActivity.java
            ├── res/values/strings.xml
            └── assets/public/        # Synced copy of www/
```

---

## 2. Step-by-Step Instructions to Build the Installable `.apk`

### Prerequisites
- **Node.js** (v22+ or v24 LTS for Capacitor 9 CLI)
- **Android Studio** (with Android SDK & Gradle installed)

### Build Steps
1. Open a terminal inside the project root folder.
2. Install dependencies:
   ```bash
   npm install
   ```
3. (If regenerating `android/` from scratch) Add the Android platform:
   ```bash
   npx cap add android
   ```
4. Sync all offline files from `www/` and Capacitor plugins into `android/`:
   ```bash
   npx cap sync android
   ```
5. Open the project in Android Studio:
   ```bash
   npx cap open android
   ```
6. Wait for Android Studio's Gradle sync to finish.
7. In the Android Studio top menu, click:
   **Build → Build Bundle(s) / APK(s) → Build APK(s)**
8. When the build completes, click **locate** in the notification, or open:
   `android/app/build/outputs/apk/debug/app-debug.apk`
9. Transfer `app-debug.apk` to your Android phone via USB or cable.
10. Tap the `.apk` file on your Android phone, allow **"Install from unknown sources"** if prompted, and install.
11. Launch **Tank Battle 2D** from your Android home screen — works **100% offline** in Airplane Mode.

*(Optional CLI build without opening Android Studio UI: run `cd android && ./gradlew assembleDebug`.)*

---

## 3. Google AdMob Integration (Configured Production IDs)

Official Google Mobile Ads SDK integration (`@capacitor-community/admob`) is configured with real production AdMob IDs (`IS_TESTING: false`):

1. **AdMob App ID** in `android/app/src/main/AndroidManifest.xml`:
   `ca-app-pub-9868489587964333~4609229072`
2. **Banner Ad Unit** (`www/ads.js`):
   `ca-app-pub-9868489587964333/6528494602` — shown at the bottom of game menus and automatically hidden during active gameplay.
3. **Rewarded Ad Unit** (`www/ads.js`):
   `ca-app-pub-9868489587964333/9561852055` — available in the Shop and Mission Failed revive modal; rewards are granted only after official SDK confirmation.
4. **App Open Ad Unit** (`www/ads.js`):
   `ca-app-pub-9868489587964333/9885606480` — loads and displays on launch/return outside active gameplay and first-time onboarding, honoring AdMob 4-hour freshness and cooldown limits.

---

## 4. App Icon, Splash Screen & Custom Art/Audio Replacement

- **App Icon & Splash Screen**:
  - Replace `www/assets/icon.svg` (or create a `1024x1024` `resources/icon.png` and `2732x2732` `resources/splash.png`) and run `npx @capacitor/assets generate --android` OR use Android Studio's **File → New → Image Asset** to overwrite `android/app/src/main/res/mipmap-*`.
- **Custom Art & Audio**:
  - Tanks, projectiles, particles, and terrain render procedurally via Canvas 2D for guaranteed 60 FPS offline performance with zero missing assets. To add sprite sheets or `.ogg` audio files, place them in `www/assets/images/` or `www/assets/sounds/`, load them locally in `game.js`/`audio.js`, and run `npx cap sync android`.

---

## 5. Pre-Release Testing Checklist

- [ ] **Offline Mode Test**: Turn ON Airplane Mode on the Android device. Launch **Tank Battle 2D**, play Mission 1, earn coins, buy an upgrade, close the app, reopen it — verify everything runs smoothly with zero network errors.
- [ ] **Mission & Boss Test**: Verify Mission 1 unlocks Mission 2 on clear, stars save (1–3), and Boss fights (every 10th mission) show Boss HP bar and special attacks.
- [ ] **Revive Test**: Lose all HP in a mission. With internet ON, tap **WATCH AD TO REVIVE** and verify full-HP revive at exact death position (1x per mission). With Airplane Mode ON, verify the ad button hides/disables gracefully and **RETURN TO MAP** works cleanly.
- [ ] **Shop & Upgrades Test**: Buy tanks, weapon/armor upgrades, skins, and power-ups; verify confirmation dialog, currency deduction, stat boosts in combat, and Shop Rewarded Ad cooldowns.
- [ ] **Achievements & Save/Load Test**: Claim unlocked achievements, verify coin/gem rewards persist across app restarts, and verify Settings Reset Progress restores Mission 1 cleanly.
