import { DEFAULT_FIREBASE_CONFIG } from './firebase-config.js';

const FB_CONFIG_STORAGE_KEY = 'pillpop_firebase_config_v1';
const LOCAL_COUPLES_KEY = 'pillpop_local_couples_v1';

let firestoreApi = null;
let dbInstance = null;
let activeUnsub = null;
let broadcastChannel = null;

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(FB_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.apiKey && parsed.projectId) return parsed;
    }
  } catch {
    // ignore
  }
  if (DEFAULT_FIREBASE_CONFIG.apiKey && DEFAULT_FIREBASE_CONFIG.projectId) {
    return DEFAULT_FIREBASE_CONFIG;
  }
  return null;
}

export function saveFirebaseConfig(config) {
  if (!config || !config.apiKey || !config.projectId) {
    localStorage.removeItem(FB_CONFIG_STORAGE_KEY);
    dbInstance = null;
    return false;
  }
  localStorage.setItem(FB_CONFIG_STORAGE_KEY, JSON.stringify(config));
  dbInstance = null;
  return true;
}

export function isFirebaseConfigured() {
  return Boolean(getSavedFirebaseConfig());
}

async function ensureFirestore() {
  const cfg = getSavedFirebaseConfig();
  if (!cfg) return null;
  if (dbInstance) return { db: dbInstance, api: firestoreApi };

  const [appMod, fsMod] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]);

  const existing = appMod.getApps();
  const app = existing.length ? existing[0] : appMod.initializeApp(cfg);
  dbInstance = fsMod.getFirestore(app);
  firestoreApi = fsMod;
  return { db: dbInstance, api: firestoreApi };
}

/* ---------- LOCAL FALLBACK STORE (works offline & across browser tabs) ---------- */

function readLocalCouples() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_COUPLES_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeLocalCouples(map) {
  try {
    localStorage.setItem(LOCAL_COUPLES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function getChannel() {
  if (!broadcastChannel && typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel('pillpop_couple_sync');
  }
  return broadcastChannel;
}

/* ---------- PUBLIC COUPLE SYNC API ---------- */

export function generateCoupleCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function normalizeCoupleCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export async function createOrUpdateCoupleRoom(coupleCode, coupleDoc) {
  const code = normalizeCoupleCode(coupleCode);
  if (!code) return { mode: 'local' };

  const payload = { ...coupleDoc, code, updatedAt: Date.now() };

  // Always mirror locally for instant responsiveness
  const localMap = readLocalCouples();
  localMap[code] = payload;
  writeLocalCouples(localMap);
  const ch = getChannel();
  if (ch) ch.postMessage({ type: 'couple-update', code, data: payload });

  // Push to Firebase Firestore if configured
  try {
    const fs = await ensureFirestore();
    if (fs) {
      const ref = fs.api.doc(fs.db, 'couples', code);
      await fs.api.setDoc(ref, payload, { merge: true });
      return { mode: 'firebase' };
    }
  } catch (err) {
    console.warn('Firebase write fallback to local:', err);
    return { mode: 'local', error: err.message };
  }

  return { mode: 'local' };
}

export async function fetchCoupleRoom(coupleCode) {
  const code = normalizeCoupleCode(coupleCode);
  if (!code) return null;

  try {
    const fs = await ensureFirestore();
    if (fs) {
      const ref = fs.api.doc(fs.db, 'couples', code);
      const snap = await fs.api.getDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        const localMap = readLocalCouples();
        localMap[code] = data;
        writeLocalCouples(localMap);
        return data;
      }
      return null;
    }
  } catch (err) {
    console.warn('Firebase fetch fallback to local:', err);
  }

  const localMap = readLocalCouples();
  return localMap[code] || null;
}

export async function subscribeCoupleRoom(coupleCode, onUpdate, onStatus) {
  stopCoupleSubscription();
  const code = normalizeCoupleCode(coupleCode);
  if (!code) {
    onStatus?.('offline');
    return;
  }

  // Listen to same-browser tab updates too
  const ch = getChannel();
  const handleBroadcast = (ev) => {
    if (ev.data?.type === 'couple-update' && ev.data.code === code) {
      onUpdate(ev.data.data);
    }
  };
  if (ch) ch.addEventListener('message', handleBroadcast);

  const handleStorage = (ev) => {
    if (ev.key === LOCAL_COUPLES_KEY) {
      const map = readLocalCouples();
      if (map[code]) onUpdate(map[code]);
    }
  };
  window.addEventListener('storage', handleStorage);

  let fbUnsub = null;
  try {
    const fs = await ensureFirestore();
    if (fs) {
      const ref = fs.api.doc(fs.db, 'couples', code);
      fbUnsub = fs.api.onSnapshot(
        ref,
        (snap) => {
          onStatus?.('firebase');
          if (snap.exists()) {
            const data = snap.data();
            const localMap = readLocalCouples();
            localMap[code] = data;
            writeLocalCouples(localMap);
            onUpdate(data);
          }
        },
        (err) => {
          console.warn('Firebase snapshot error:', err);
          onStatus?.('error');
        }
      );
    } else {
      onStatus?.('local');
      const localMap = readLocalCouples();
      if (localMap[code]) onUpdate(localMap[code]);
    }
  } catch (err) {
    console.warn('Firebase init error:', err);
    onStatus?.('local');
  }

  activeUnsub = () => {
    if (fbUnsub) fbUnsub();
    if (ch) ch.removeEventListener('message', handleBroadcast);
    window.removeEventListener('storage', handleStorage);
  };
}

export function stopCoupleSubscription() {
  if (activeUnsub) {
    activeUnsub();
    activeUnsub = null;
  }
}
