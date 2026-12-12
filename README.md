# team-healthy

A lightweight, installable **Progressive Web App (PWA)** designed for couples and accountability partners to track medications, hydration, weekly physical activity, and interactive daily challenges together in real time.

Built with **zero-dependency Vanilla JavaScript (ES Modules)**, a modular state and sync architecture, native browser media APIs, and an iOS-inspired responsive design system.

---

## Key Features

### Partner Pairing & Real-Time Sync
- **Dual-Profile Rooms**: Users create or join a shared two-person room using a generated 6-character pairing code or shareable invite link (`?couple=CODE`).
- **Role-Based Experience**: Each partner configures their own routine independently — tracking pills/supplements, or participating without medication tracking while viewing their partner's progress and activity live.
- **Hybrid Sync Layer**: Powered by **Firebase Cloud Firestore** (`onSnapshot`) for real-time cross-device updates, with automatic fallback to `localStorage` and `BroadcastChannel` for instant offline and multi-tab syncing.

### Flexible Medication & Reminder Engine
- **Multi-Medication Schedules**: Add any number of prescriptions, vitamins, supplements, gummies, or liquids — each with custom dosages, daily frequencies (`1×`, `2×`, `3× / day`), and reminder times.
- **Due Reminders & Photo Proof**: Surfaces in-app due/overdue banners with 15-minute snooze, optional browser `Notification` alerts, and an optional camera/upload photo proof step synced to the partner view.
- **Native Calendar Export (`.ics`)**: Generates RFC 5545 recurring daily calendar events with alarms so reminders trigger natively on iOS and Android even when the app is closed.

### Interactive In-App Chat & Gamified Missions
- **Two-Sided Chat Thread**: Chronological partner messaging with quoted mission prompts, activity logs, photo zoom, inline audio playback, and emoji reactions.
- **In-App Mission Proof Modes**: Unlockable missions support **text messages**, **client-side compressed photos/screenshots**, **15-second voice notes** (`MediaRecorder` API), and a **playable 12-second reflex mini-game**.
- **Shared Mission Stash**: Toggle built-in prompts or author custom challenges with category and proof-type tags shared across both partners.
- **Dynamic Cheers**: Choose preset encouragement nudges or send custom cheers directly to the partner's summary banner and chat thread.

### Health Tracking & Adaptive Scoring
- **Hydration Tracker**: Interactive bottle gauge with animated SVG waves, glass/bottle quick actions, tappable glass indicators, customizable glass size and units (`ml`/`L` or `oz`), and a 7-day bar chart.
- **Weekly Activity Tracker**: Tracks **Walk, Gym, Yoga, Pilates, Run, Cycle, Swim, and Other** with a Monday–Sunday calendar, per-activity minute breakdown, workout history, and partner activity summary chips.
- **Adaptive Daily Score & Streaks**: Scales automatically to a 100-point daily baseline whether a user tracks medications or only water and activity, complete with XP leveling, consecutive-day streaks, and 4 switchable accent themes.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | HTML5, CSS3 (Custom Properties, Flexbox/Grid, `backdrop-filter`), Vanilla JavaScript (ES Modules) |
| **State & Sync** | Firebase Cloud Firestore (v10 modular SDK), `localStorage`, `BroadcastChannel` API |
| **Media & Device APIs** | Canvas image compression, `MediaRecorder` API, Web Audio API, Notifications API, Vibration API |
| **Offline & Installability** | Service Worker (network-first strategy), Web App Manifest (`manifest.webmanifest`) |
| **Local Tooling** | Node.js static HTTP server (`serve.js`, zero external dependencies) |

---

## Project Structure

```text
team-healthy/
├── index.html              # App shell, SVG icon system, modal & tab layout
├── styles.css              # iOS-inspired design tokens, responsive layout & chat styles
├── manifest.webmanifest    # PWA manifest for home-screen installation
├── sw.js                   # Network-first service worker for offline resilience
├── serve.js                # Zero-dependency Node.js local static server
├── icons/
│   └── icon.svg            # Scalable vector app icon
├── src/
│   ├── app.js              # UI rendering, event delegation, modals & chat/mission workflows
│   ├── state.js            # Data schema, migrations, adaptive scoring, streaks & summaries
│   ├── firebase.js         # Firestore real-time sync with local/BroadcastChannel fallback
│   ├── firebase-config.js  # Firebase Web App configuration entry point
│   ├── missions.js         # Mission catalog, categories, action types & selection logic
│   ├── mission-tools.js    # Canvas image compressor, VoiceNoteRecorder & mini-game engine
│   ├── calendar.js         # Recurring .ics calendar reminder generator
│   ├── sound.js            # Synthesized Web Audio feedback chimes
│   └── confetti.js         # Canvas particle celebration effect
├── FIREBASE_SETUP.md       # Step-by-step guide to connect Firebase Firestore
└── README.md
```

---

## Getting Started

### Run Locally
Requires **Node.js 18+** (no `npm install` needed).

```bash
git clone https://github.com/MayanShachaf/team-healthy.git
cd team-healthy
node serve.js
```

Open `http://127.0.0.1:4173` in your browser. Out of the box, the app runs in **Local Preview Mode** — use the **Couple** button in the header to create a second local profile and test two-user syncing in the same browser.

### Enable Real-Time Two-Phone Sync (Optional)
Follow [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) to connect a free Firebase Firestore project. Configuration can be added to `src/firebase-config.js` or pasted directly inside the app under **Settings → Set Up Firebase Two-Phone Sync**.

### Deploy
This app is a static site and deploys directly with zero build step on **GitHub Pages**, **Netlify**, **Vercel**, or **Firebase Hosting**. HTTPS is required on mobile devices to enable camera access, microphone recording, notifications, and PWA installation.

---

## Security & Production Considerations

- **No Secrets in Source**: `src/firebase-config.js` ships with empty placeholders. While Firebase Web App identifiers are designed to be public, production deployments should enforce **Firestore Security Rules** (e.g., `allow list: if false;` to prevent room enumeration and **Firebase Anonymous Auth** UID checks so only paired members can read/write a room).
- **Compact Document Design**: Images are resized and JPEG-compressed client-side via `<canvas>`, voice notes are capped at 15 seconds, and the chat feed retains the most recent entries to stay comfortably within Firestore's 1 MB document size limit.

---

## Roadmap

- Migrate binary media (photos and voice notes) to **Firebase Storage** for unlimited history
- Add **Firebase Anonymous Auth** + hardened Firestore Security Rules template
- Add automated unit tests for scoring, streak calculation, and state migration logic
- Add optional Web Push notifications (FCM) for background reminders across devices

---

## Author

Built by **Mayan Shachaf** — [GitHub](https://github.com/MayanShachaf)
