import { MISSION_CATEGORIES, ACTION_TYPES, pickRandomMission } from './missions.js';
import { compressImageFile, VoiceNoteRecorder, HeartCatchGame } from './mission-tools.js';
import {
  PILL_TYPES,
  SPORTS,
  THEMES,
  AVATARS,
  loadSession,
  saveSession,
  createPillItem,
  createMember,
  createCoupleDoc,
  normalizeCoupleDoc,
  getPartner,
  ensureMemberDay,
  getScheduledDoses,
  getDateKey,
  getLast7Days,
  getMemberScoreBreakdown,
  getMemberTotalXp,
  getRankInfo,
  getMemberStreak,
  getWeeklySportSummary,
  assignMissionToDose,
  formatWaterVolume,
  formatTimeNow,
  getCountdownText,
  parseTimeToMinutes
} from './state.js';
import {
  generateCoupleCode,
  normalizeCoupleCode,
  createOrUpdateCoupleRoom,
  fetchCoupleRoom,
  subscribeCoupleRoom,
  stopCoupleSubscription,
  isFirebaseConfigured,
  getSavedFirebaseConfig,
  saveFirebaseConfig
} from './firebase.js';
import {
  playPillPop,
  playMissionFanfare,
  playWaterDrop,
  playSportChime
} from './sound.js';
import { launchConfetti } from './confetti.js';
import { downloadPillCalendar } from './calendar.js';

let session = loadSession(); // { userId, coupleCode } | null
let couple = null;
let syncStatus = isFirebaseConfigured() ? 'firebase' : 'local';
let currentTab = 'today';
let toastTimer = null;

// Onboarding form state
const urlCoupleCode = normalizeCoupleCode(
  new URLSearchParams(window.location.search).get('couple') || ''
);
let onboardingState = {
  avatar: urlCoupleCode ? '🧑' : '👩',
  takesPills: Boolean(urlCoupleCode),
  trackWellness: true,
  mode: urlCoupleCode ? 'join' : 'create',
  joinCode: urlCoupleCode
};

// Add Pill modal temp state
let pillDraftState = {
  type: 'vitamin',
  freq: 1
};

// Active in-app Mission composer state
let missionDraft = null;
let pillTakeDraft = null; // { doseKey, doseInfo, photoDataUrl }
let snoozedDoses = {}; // { [doseKey]: timestampUntil }
let activeRecorder = null;
let activeGame = null;
let expandedReactFeedId = null;

const topBarEl = document.getElementById('top-bar');
const tabBarEl = document.getElementById('tab-bar');
const mainEl = document.getElementById('main-content');
const avatarEl = document.getElementById('header-avatar');
const greetingEl = document.getElementById('header-greeting');
const rankEl = document.getElementById('header-rank');
const streakEl = document.getElementById('header-streak');
const syncDotEl = document.getElementById('sync-dot');
const toastEl = document.getElementById('toast');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalSheet = document.getElementById('modal-sheet');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMe() {
  if (!couple || !session) return null;
  return couple.members?.[session.userId] || null;
}

function applyTheme(themeId = 'moss') {
  const t = THEMES.find((x) => x.id === themeId) || THEMES[0];
  const root = document.documentElement;
  root.style.setProperty('--pink', t.primary);
  root.style.setProperty('--pink-mid', t.mid || t.primary);
  root.style.setProperty('--pink-dark', t.dark);
  root.style.setProperty('--pink-soft', t.soft);
  root.style.setProperty('--accent-glow', t.glow || 'rgba(82, 183, 136, 0.34)');
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 2600);
}

function updateSyncIndicator() {
  syncDotEl.className = `sync-dot ${syncStatus}`;
}

async function persistCouple() {
  if (!couple || !session) return;
  const me = getMe();
  if (me) me.lastActiveAt = Date.now();
  couple.updatedAt = Date.now();
  const res = await createOrUpdateCoupleRoom(session.coupleCode, couple);
  syncStatus = res.mode;
  updateSyncIndicator();
}

function commitAndRender() {
  renderApp();
  persistCouple();
}

function getTimeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Hey';
  return 'Good evening';
}

function getScoreHeadline(score) {
  if (score >= 100) return 'Superstar Day! 🌟';
  if (score >= 75) return 'Crushing it today! 💪💕';
  if (score >= 45) return 'Awesome momentum! ✨';
  if (score > 0) return 'Great start — keep going! 🌈';
  return 'Ready for today’s goals? ✨';
}

/* ---------- STARTUP & REAL-TIME SYNC ---------- */

async function startSessionSync() {
  if (!session) {
    applyTheme('moss');
    renderApp();
    return;
  }

  const loaded = await fetchCoupleRoom(session.coupleCode);
  if (loaded && loaded.members?.[session.userId]) {
    couple = normalizeCoupleDoc(loaded);
  } else {
    session = null;
    saveSession(null);
    couple = null;
    applyTheme('moss');
    renderApp();
    return;
  }

  renderApp();

  await subscribeCoupleRoom(
    session.coupleCode,
    (incoming) => {
      if (!incoming) return;
      const normalized = normalizeCoupleDoc(incoming);
      if (normalized.members?.[session.userId]) {
        couple = normalized;
        renderApp();
      }
    },
    (status) => {
      syncStatus = status;
      updateSyncIndicator();
    }
  );
}

/* ---------- RENDER ROUTER ---------- */

function applySunCycle() {
  const shell = document.querySelector('.app-shell');
  if (!shell) return;
  const h = new Date().getHours();
  shell.dataset.daypart = h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
}

function renderBloomingLotus(score) {
  const pct = Math.min(100, Math.max(0, score));
  const spread = pct / 100;
  const l2 = `rotate(${(-34 * spread).toFixed(1)}deg) scale(${(0.58 + 0.42 * spread).toFixed(2)})`;
  const r2 = `rotate(${(34 * spread).toFixed(1)}deg) scale(${(0.58 + 0.42 * spread).toFixed(2)})`;
  const l1 = `rotate(${(-16 * spread).toFixed(1)}deg) scale(${(0.68 + 0.32 * spread).toFixed(2)})`;
  const r1 = `rotate(${(16 * spread).toFixed(1)}deg) scale(${(0.68 + 0.32 * spread).toFixed(2)})`;
  const c = `scale(${(0.75 + 0.25 * spread).toFixed(2)})`;

  return `
    <div class="lotus-wrap" title="Daily Flow: ${score} pts">
      <svg class="lotus-svg" viewBox="0 0 120 96" fill="none" aria-hidden="true">
        <circle cx="60" cy="54" r="38" fill="#D8F3DC" fill-opacity="0.5"/>
        <path class="lotus-petal" style="transform:${l2};" d="M60 68 C42 58, 34 38, 44 24 C56 32, 62 48, 60 68 Z" fill="#95D5B2"/>
        <path class="lotus-petal" style="transform:${r2};" d="M60 68 C78 58, 86 38, 76 24 C64 32, 58 48, 60 68 Z" fill="#95D5B2"/>
        <path class="lotus-petal" style="transform:${l1};" d="M60 68 C46 56, 44 36, 52 22 C60 32, 62 48, 60 68 Z" fill="#52B788"/>
        <path class="lotus-petal" style="transform:${r1};" d="M60 68 C74 56, 76 36, 68 22 C60 32, 58 48, 60 68 Z" fill="#52B788"/>
        <path class="lotus-petal" style="transform:${c};" d="M60 68 C50 52, 52 30, 60 16 C68 30, 70 52, 60 68 Z" fill="#2D6A4F"/>
        <circle cx="60" cy="68" r="5.5" fill="#F4D35E"/>
      </svg>
      <span class="lotus-score-pill">${score} flow</span>
    </div>
  `;
}

function renderApp() {
  applySunCycle();
  const me = getMe();
  if (!session || !couple || !me) {
    topBarEl.classList.add('hidden');
    tabBarEl.classList.add('hidden');
    applyTheme('moss');
    renderOnboarding();
    return;
  }

  applyTheme(me.theme);
  topBarEl.classList.remove('hidden');
  tabBarEl.classList.remove('hidden');
  renderHeader(me);
  renderCurrentTab(me);
}

function getInitial(name) {
  const clean = String(name || '').trim();
  return clean ? clean[0].toUpperCase() : 'T';
}

function renderHeader(me) {
  avatarEl.textContent = getInitial(me.name);
  greetingEl.textContent = `${getTimeGreeting()}, ${me.name}`;

  const xp = getMemberTotalXp(me);
  const rank = getRankInfo(xp);
  rankEl.textContent = `Level ${rank.current.level} · ${rank.current.title} · ${xp} XP`;

  streakEl.textContent = String(getMemberStreak(me));
  updateSyncIndicator();
}

/* ---------- ONBOARDING & PAIRING ---------- */

function renderSharedSpaceCircles(leftChar = 'A', rightChar = 'J') {
  return `
    <div class="shared-space-wrap">
      <span class="shared-space-label">Your Shared Space</span>
      <div class="shared-circles">
        <div class="shared-circle left" id="shared-initial-left">${esc(leftChar)}</div>
        <div class="shared-circle right" id="shared-initial-right">${esc(rightChar)}</div>
        <div class="shared-badge-mid" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="3.5"/>
            <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.5a3.5 3.5 0 0 1 0 6.9"/>
          </svg>
        </div>
      </div>
    </div>
  `;
}

function renderOnboarding() {
  const fbReady = isFirebaseConfigured();
  const avatarChips = AVATARS.slice(0, 8)
    .map(
      (av) => `
      <button type="button" class="chip ${onboardingState.avatar === av ? 'selected' : ''}" data-onboard-avatar="${av}">
        ${av}
      </button>
    `
    )
    .join('');

  mainEl.innerHTML = `
    <div class="onboarding-wrap">
      <!-- Interlocking Dual-Arch Botanical Brand Wordmark -->
      <div class="brand-wordmark-bar">
        <svg class="brand-arch-svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M14 50 V28 C14 19, 21 13, 29 13 C37 13, 42 19, 42 28 C42 38, 36 46, 26 50 H14 Z"/>
          <path d="M50 50 V28 C50 19, 43 13, 35 13 C27 13, 22 19, 22 28 C22 38, 28 46, 38 50 H50 Z"/>
          <path d="M14 33 C22 34, 26 39, 28 47"/>
          <path d="M50 33 C42 34, 38 39, 36 47"/>
        </svg>
        <span class="brand-wordmark-text">team-healthy</span>
      </div>

      <!-- Deep Forest Green Motto Card -->
      <div class="motto-hero">
        <span class="motto-eyebrow">Wellness · Together</span>
        <h2>Grow healthier,<br/>together.</h2>
        <p>Shared rituals, supplements &amp; movement in one calm space.</p>
        <svg class="motto-leaf-art" viewBox="0 0 160 160" fill="none" stroke="#D8F3DC" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
          <path d="M40 152 C52 94, 88 46, 152 18"/>
          <path d="M62 106 C60 54, 98 24, 152 18 C148 72, 118 112, 62 106 Z"/>
          <path d="M84 86 C102 68, 124 48, 146 28"/>
          <circle cx="118" cy="118" r="26" stroke-opacity="0.35"/>
        </svg>
      </div>

      <form class="card form-stack" id="form-onboarding">
        ${renderSharedSpaceCircles('Y', '+')}

        <div class="field">
          <label>Your Name</label>
          <input type="text" name="name" id="onboard-name" placeholder="e.g. Maya or Alex" maxlength="24" required />
        </div>

        <div class="field">
          <label>Avatar</label>
          <div class="chip-row">${avatarChips}</div>
        </div>

        <div class="field">
          <label>Your Daily Focus (choose one or both)</label>
          <div class="role-stack">
            <button type="button" class="role-radio-card ${onboardingState.takesPills ? 'selected' : ''}" data-onboard-focus="pills">
              <div>
                <div class="role-radio-title">Track Supplements</div>
                <div class="role-radio-sub">Log daily vitamins, pills &amp; photo reminders</div>
              </div>
              <span class="role-radio-check" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
            </button>
            <button type="button" class="role-radio-card ${onboardingState.trackWellness ? 'selected' : ''}" data-onboard-focus="wellness">
              <div>
                <div class="role-radio-title">Wellness &amp; Movement</div>
                <div class="role-radio-sub">Focus on hydration, workouts &amp; partner flow</div>
              </div>
              <span class="role-radio-check" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
            </button>
          </div>
        </div>

        <div class="field">
          <label>Shared Space</label>
          <div class="couple-mode-tabs">
            <button type="button" class="couple-mode-tab ${onboardingState.mode === 'create' ? 'active' : ''}" data-onboard-mode="create">
              Create Space
            </button>
            <button type="button" class="couple-mode-tab ${onboardingState.mode === 'join' ? 'active' : ''}" data-onboard-mode="join">
              Join with Code
            </button>
          </div>
        </div>

        ${
          onboardingState.mode === 'join'
            ? `<div class="field">
                 <label>Partner’s 6-Character Code</label>
                 <input
                   type="text"
                   name="joinCode"
                   value="${esc(onboardingState.joinCode)}"
                   placeholder="e.g. P4K9MX"
                   maxlength="8"
                   style="text-transform:uppercase;letter-spacing:0.12em;text-align:center;font-family:var(--font-display);font-size:1.1rem;"
                   required
                 />
               </div>`
            : `<div style="font-size:0.78rem;color:var(--ink-soft);font-weight:500;background:var(--surface);padding:10px 12px;border-radius:13px;">
                 We’ll generate a private 6-character code &amp; invite link so your partner can join your shared space.
               </div>`
        }

        <button type="submit" class="btn btn-lavender btn-full">
          ${onboardingState.mode === 'join' ? 'Join Shared Space' : 'Create Shared Space'}
        </button>

        <button type="button" class="link-btn" style="text-align:center;" data-action="open-firebase-setup">
          ${fbReady ? 'Firebase Cloud Sync Connected (Edit)' : 'Connect Firebase for Two-Phone Sync'}
        </button>
      </form>
    </div>
  `;
}

/* ---------- PARTNER LIVE MISSIONS & STATUS CARD ---------- */

function renderProofContent(proof, compact = false) {
  if (!proof) return '';
  const parts = [];
  if (proof.photoDataUrl) {
    parts.push(`
      <img
        src="${proof.photoDataUrl}"
        alt="Mission photo"
        class="feed-photo"
        style="${compact ? 'max-height:170px;' : ''}"
        data-action="zoom-photo"
        data-src="${proof.photoDataUrl}"
      />
    `);
  }
  if (proof.audioDataUrl) {
    parts.push(`
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div style="font-size:0.74rem;font-weight:800;color:var(--ink-soft);">🎙️ Voice Note (${proof.audioDuration || 1}s)</div>
        <audio class="voice-audio" controls src="${proof.audioDataUrl}"></audio>
      </div>
    `);
  }
  if (typeof proof.gameScore === 'number') {
    parts.push(`
      <div class="feed-game-badge">
        <span>🎮 Heart Catch Score</span>
        <span style="color:var(--pink-dark);font-size:1.05rem;">🏆 ${proof.gameScore} pts</span>
      </div>
    `);
  }
  if (proof.text) {
    parts.push(`<div class="feed-bubble">“${esc(proof.text)}”</div>`);
  }
  return parts.join('');
}

function renderPartnerSportBlock(partner, pSport) {
  const sportGoal = Math.max(1, partner.weeklySportGoal || 4);
  const activeTypes = SPORTS.filter((s) => (pSport.byType[s.id]?.count || 0) > 0);
  const chipsHtml = activeTypes.length
    ? activeTypes
        .map((s) => {
          const st = pSport.byType[s.id];
          return `<span class="partner-sport-chip">${s.emoji} ${s.label} · ${st.count}× (${st.minutes}m)</span>`;
        })
        .join('')
    : `<span style="font-size:0.75rem;color:var(--ink-muted);font-weight:500;">No workouts logged yet this week</span>`;

  return `
    <div class="partner-sport-box">
      <div class="partner-sport-header">
        <span>Activity This Week</span>
        <span style="color:var(--mint-dark);">${pSport.totalSessions} / ${sportGoal} · ${pSport.totalMinutes} min</span>
      </div>
      <div class="partner-sport-chips">${chipsHtml}</div>
    </div>
  `;
}

function renderPartnerSection(me, partner) {
  const todayKey = getDateKey();

  if (!partner) {
    return `
      <section class="card partner-card">
        <div class="card-header" style="margin-bottom:8px;">
          <h2 class="card-title">💑 Invite Your Partner</h2>
          <span class="card-subtitle">${syncStatus === 'firebase' ? '🟢 Live' : '🟡 Local'}</span>
        </div>
        <p class="mission-banner-text" style="margin-bottom:10px;">
          Share this Couple Code with your partner to link both phones — see each other’s progress & pill missions live!
        </p>
        <div class="code-box">
          <span class="code-value">${esc(couple.code)}</span>
          <button class="btn btn-pink btn-sm" data-action="copy-invite">Copy Link 🔗</button>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button class="btn btn-soft btn-sm" style="flex:1" data-action="open-couple-modal">
            Couple & Sync
          </button>
          <button class="btn btn-lavender btn-sm" style="flex:1" data-action="add-demo-partner">
            + Test Partner Here
          </button>
        </div>
      </section>
    `;
  }

  const pDay = partner.days?.[todayKey] || { doses: {}, waterGlasses: 0 };
  const pSport = getWeeklySportSummary(partner);
  const pScore = getMemberScoreBreakdown(partner, todayKey).totalScore;
  const pDoses = getScheduledDoses(partner);

  if (pDoses.length > 0) {
    const badgesHtml = pDoses
      .map((dose) => {
        const rec = pDay.doses?.[dose.doseKey];
        const taken = Boolean(rec?.taken);
        return `
          <span class="partner-ritual-pill ${taken ? 'done' : ''}">
            ${
              rec?.pillPhotoDataUrl
                ? `<img src="${rec.pillPhotoDataUrl}" alt="Ritual proof" class="pill-proof-thumb" style="width:20px;height:20px;border-radius:50%;" data-action="zoom-photo" data-src="${rec.pillPhotoDataUrl}" title="View photo proof" />`
                : `<span class="partner-ritual-dot"></span>`
            }
            <span>${esc(dose.pillName)}</span>
            <span style="opacity:0.75;">· ${taken ? esc(rec.time || 'Done') : esc(dose.scheduledTime)}</span>
          </span>
        `;
      })
      .join('');

    const todayMissions = pDoses
      .map((dose) => {
        const rec = pDay.doses?.[dose.doseKey];
        if (!rec?.taken || !rec.mission) return null;
        return {
          label: dose.pillName,
          time: rec.time,
          done: rec.missionDone,
          mission: rec.mission,
          proof: rec.proof || null
        };
      })
      .filter(Boolean);

    const missionsHtml = todayMissions.length
      ? todayMissions
          .map(({ label, done, mission, proof }) => {
            const cat = MISSION_CATEGORIES[mission.category] || MISSION_CATEGORIES.mindful;
            return `
              <div class="partner-moment-journal">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span class="journal-eyebrow">${esc(label)} · ${esc(cat.label)} Moment</span>
                  <span style="font-size:0.72rem;font-weight:700;color:${done ? 'var(--mint-dark)' : 'var(--ink-muted)'};">
                    ${done ? 'Shared ✓' : 'Active'}
                  </span>
                </div>
                <div class="active-moment-title" style="font-size:1.02rem;">${esc(mission.title)}</div>
                <div class="active-moment-text">${esc(mission.text)}</div>
                ${proof ? `<div style="margin-top:8px;display:flex;flex-direction:column;gap:7px;">${renderProofContent(proof, true)}</div>` : ''}
              </div>
            `;
          })
          .join('')
      : `<div style="margin-top:10px;font-size:0.8rem;color:var(--ink-muted);font-weight:500;">
           When ${esc(partner.name)} checks in on a ritual, their Moment appears here.
         </div>`;

    return `
      <section class="card partner-card">
        <div class="partner-header-row">
          <div class="partner-who">
            <div class="monogram-circle">${esc(getInitial(partner.name))}</div>
            <div>
              <h2 class="card-title" style="font-family:'Fraunces',Georgia,serif;font-size:1.12rem;">${esc(partner.name)}’s Flow</h2>
              <div class="card-subtitle">${pScore} flow · ${pDay.waterGlasses}/${partner.waterGoalGlasses} water · ${pSport.totalSessions}/${partner.weeklySportGoal || 4} move</div>
            </div>
          </div>
          <button class="btn btn-pink btn-sm" data-action="send-cheer">Cheer</button>
        </div>

        <div class="partner-ritual-pills">${badgesHtml}</div>
        ${renderPartnerSportBlock(partner, pSport)}
        ${missionsHtml}
      </section>
    `;
  }

  // Partner doesn't track supplements
  return `
    <section class="card partner-card">
      <div class="partner-header-row" style="margin-bottom:4px;">
        <div class="partner-who">
          <div class="monogram-circle">${esc(getInitial(partner.name))}</div>
          <div>
            <h2 class="card-title" style="font-family:'Fraunces',Georgia,serif;font-size:1.12rem;">${esc(partner.name)}’s Flow</h2>
            <div class="card-subtitle">
              ${pScore} flow · ${pDay.waterGlasses}/${partner.waterGoalGlasses} water · ${pSport.totalSessions} workouts this wk
            </div>
          </div>
        </div>
        <button class="btn btn-pink btn-sm" data-action="send-cheer">Cheer</button>
      </div>
      ${renderPartnerSportBlock(partner, pSport)}
    </section>
  `;
}

/* ---------- TODAY TAB ---------- */

function renderTodayTab(me) {
  const todayKey = getDateKey();
  const day = ensureMemberDay(me, todayKey);
  const partner = getPartner(couple, me.id);
  const scheduledDoses = getScheduledDoses(me);
  const breakdown = getMemberScoreBreakdown(me, todayKey);
  const score = breakdown.totalScore;
  const ringPct = Math.min(100, score);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (ringPct / 100) * circumference;

  const last7 = getLast7Days();
  const miniWeekHtml = last7
    .map((d) => {
      const dd = me.days?.[d.key];
      let cls = '';
      let icon = d.dayNum;
      if (scheduledDoses.length > 0) {
        const takenN = scheduledDoses.filter((s) => dd?.doses?.[s.doseKey]?.taken).length;
        cls = takenN === scheduledDoses.length ? 'complete' : takenN > 0 ? 'partial' : '';
        icon = takenN === scheduledDoses.length ? '★' : takenN > 0 ? '•' : d.dayNum;
      } else {
        const wGoal = Math.max(1, me.waterGoalGlasses || 8);
        const wDone = (dd?.waterGlasses || 0) >= wGoal;
        const sDone = (me.workouts || []).some((w) => w.dateKey === d.key);
        cls = wDone && sDone ? 'complete' : wDone || sDone ? 'partial' : '';
        icon = wDone && sDone ? '★' : wDone || sDone ? '•' : d.dayNum;
      }
      return `
        <div class="mini-day">
          <span class="mini-day-lbl">${d.label}</span>
          <div class="mini-day-dot ${cls} ${d.isToday ? 'today' : ''}">${icon}</div>
        </div>
      `;
    })
    .join('');

  const latestCheer = (couple.cheers || []).find(
    (c) => c.fromId !== me.id && Date.now() - (c.timestamp || 0) < 12 * 3600 * 1000
  );
  const cheerBannerHtml = latestCheer
    ? `<div class="cheer-banner">
         <span>${esc(latestCheer.emoji || '💕')} ${esc(latestCheer.fromName)}: “${esc(latestCheer.text)}”</span>
         <button class="link-btn" data-action="send-cheer">Send back</button>
       </div>`
    : '';

  // Active due-pill reminder banner + active missions + dynamic scheduled pill cards
  let reminderBannerHtml = '';
  let activeMissionsHtml = '';
  let pillsSectionHtml = '';

  if (scheduledDoses.length > 0) {
    const nowMs = Date.now();
    const dueDoses = scheduledDoses.filter((dose) => {
      if (day.doses?.[dose.doseKey]?.taken) return false;
      if ((snoozedDoses[dose.doseKey] || 0) > nowMs) return false;
      const cd = getCountdownText(dose.scheduledTime);
      return cd.status === 'due' || cd.status === 'overdue';
    });

    if (dueDoses.length > 0) {
      // Group due doses by scheduledTime (Option 3 — batch time-slot slider)
      const earliestTime = dueDoses[0].scheduledTime;
      const slotGroup = dueDoses.filter((d) => d.scheduledTime === earliestTime);
      const otherSlotsCount = dueDoses.length - slotGroup.length;
      const slotKeys = slotGroup.map((d) => d.doseKey).join(',');
      const hourNum = parseInt(earliestTime.split(':')[0] || '9', 10);
      const timeLabel = hourNum < 12 ? 'Morning' : hourNum < 17 ? 'Afternoon' : 'Evening';

      const cardTitle =
        slotGroup.length === 1
          ? esc(slotGroup[0].pillName)
          : `${timeLabel} Ritual`;

      const groupChipsHtml =
        slotGroup.length === 1 && slotGroup[0].dosage
          ? `<div class="reminder-group-chips">
               <span class="reminder-dose-chip">${esc(slotGroup[0].dosage)}</span>
             </div>`
          : slotGroup.length > 1
          ? `<div class="reminder-group-chips">
               ${slotGroup
                 .map(
                   (d) => `<span class="reminder-dose-chip">${esc(d.pillName)}${d.dosage ? ` · ${esc(d.dosage)}` : ''}</span>`
                 )
                 .join('')}
             </div>`
          : '';

      reminderBannerHtml = `
        <section class="reminder-banner">
          <div class="reminder-top-row">
            <div class="reminder-lead">
              <div class="ritual-bell-circle" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                  <path d="M17 3c2 0 4 1.5 4 4-2.5 0-4-1.5-4-4Z" fill="currentColor" fill-opacity="0.18"/>
                </svg>
              </div>
              <div style="min-width:0;">
                <div class="reminder-eyebrow">
                  Next Ritual · ${esc(earliestTime)}${otherSlotsCount > 0 ? ` · +${otherSlotsCount} later` : ''}
                </div>
                <h3 class="reminder-title">${cardTitle}</h3>
              </div>
            </div>
            <button type="button" class="reminder-snooze-link" data-action="snooze-dose-group" data-doses="${esc(slotKeys)}">
              Snooze 15m
            </button>
          </div>
          ${groupChipsHtml}
          <div class="slide-track" data-slide-doses="${esc(slotKeys)}" role="button" tabindex="0" aria-label="Slide to log and snap photo">
            <div class="slide-fill"></div>
            <div class="slide-handle">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                <circle cx="12" cy="13" r="3.5"/>
              </svg>
            </div>
            <span class="slide-label">
              ${me.requirePillPhoto ? `Slide to log${slotGroup.length > 1 ? ` all (${slotGroup.length})` : ''} &amp; snap photo →` : `Slide to log${slotGroup.length > 1 ? ` all (${slotGroup.length})` : ''} →`}
            </span>
          </div>
        </section>
      `;
    }
    const activeMissions = scheduledDoses
      .map((dose) => {
        const rec = day.doses?.[dose.doseKey];
        if (rec?.taken && rec.mission && !rec.missionDone) {
          return { doseKey: dose.doseKey, label: `${dose.emoji} ${dose.pillName}`, mission: rec.mission };
        }
        return null;
      })
      .filter(Boolean);

    activeMissionsHtml = activeMissions
      .map(({ doseKey, label, mission }) => {
        const cat = MISSION_CATEGORIES[mission.category] || MISSION_CATEGORIES.mindful;
        const cleanLabel = String(label || '').replace(/^[^\w]+/, '').trim();
        return `
          <section class="active-moment-card">
            <div class="active-moment-top">
              <span class="journal-eyebrow">${esc(cleanLabel)} · ${esc(cat.label)} Moment</span>
              <button type="button" class="reminder-snooze-link" data-action="reroll-pill-mission" data-dose="${esc(doseKey)}">
                Swap
              </button>
            </div>
            <div class="active-moment-body">
              <h3 class="active-moment-title">${esc(mission.title)}</h3>
              <p class="active-moment-text">${esc(mission.text)}</p>
            </div>
            <div class="active-moment-footer">
              <span style="font-size:0.74rem;font-weight:600;color:var(--ink-muted);">Note · Photo · Voice · Play</span>
              <button class="btn btn-pink btn-sm" data-action="view-or-undo-pill" data-dose="${esc(doseKey)}">
                Open Moment ›
              </button>
            </div>
          </section>
        `;
      })
      .join('');

    const doseRowsHtml = scheduledDoses
      .map((dose) => {
        const rec = day.doses?.[dose.doseKey] || {};
        const taken = Boolean(rec.taken);
        const countdown = getCountdownText(dose.scheduledTime);
        return `
          <div class="ritual-item ${taken ? 'taken' : ''}">
            <div style="display:flex;align-items:center;gap:9px;min-width:0;flex:1;">
              ${
                rec.pillPhotoDataUrl
                  ? `<img src="${rec.pillPhotoDataUrl}" alt="Pill proof" class="pill-proof-thumb" data-action="zoom-photo" data-src="${rec.pillPhotoDataUrl}" title="View pill photo proof" />`
                  : `<div class="pill-emoji-badge">${taken ? '✓' : dose.emoji}</div>`
              }
              <div class="ritual-info">
                <div class="ritual-title">${esc(dose.pillName)}</div>
                <div class="ritual-meta">
                  ${taken ? `Taken · ${esc(rec.time)}` : `${esc(dose.scheduledTime)}${dose.dosage ? ` · ${esc(dose.dosage)}` : ''} · ${countdown.text.replace(/ 🔔| ⏰/g, '')}`}
                </div>
              </div>
            </div>
            ${
              taken
                ? `<button class="btn btn-soft btn-sm" data-action="view-or-undo-pill" data-dose="${esc(dose.doseKey)}">
                     ${rec.missionDone ? 'Done' : 'Mission'}
                   </button>`
                : `<button class="btn btn-pink btn-sm" data-action="take-pill" data-dose="${esc(dose.doseKey)}">
                     Log
                   </button>`
            }
          </div>
        `;
      })
      .join('');

    pillsSectionHtml = `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Daily Rituals</h2>
          <button class="link-btn" data-action="open-add-pill">+ Add</button>
        </div>
        <div class="ritual-timeline">${doseRowsHtml}</div>
      </section>
    `;
  }

  const waterGoal = Math.max(1, me.waterGoalGlasses || 8);
  const waterPct = Math.min(100, Math.round((day.waterGlasses / waterGoal) * 100));
  const volumeLabel = formatWaterVolume(day.waterGlasses, me.glassMl, me.waterUnit);
  const sportWeek = getWeeklySportSummary(me);
  const sportGoal = Math.max(1, me.weeklySportGoal || 4);

  const scoreSubText =
    scheduledDoses.length > 0
      ? breakdown.takenCount === scheduledDoses.length
        ? `All ${scheduledDoses.length} doses taken today! 🎉`
        : `${breakdown.takenCount} / ${scheduledDoses.length} doses taken today`
      : `💧 ${day.waterGlasses}/${waterGoal} glasses · 🏅 ${sportWeek.totalSessions}/${sportGoal} sports this wk`;

  const partnerHtml = renderPartnerSection(me, partner);

  mainEl.innerHTML = `
    <div class="view-stack">
      <!-- Artistic Living Flow Hero -->
      <section class="flow-hero">
        <div class="flow-hero-grid">
          <div style="min-width:0;flex:1;">
            <div class="flow-hero-kicker">Your Daily Flow</div>
            <h2 class="flow-hero-title">${getScoreHeadline(score).replace(/ 🌟| 💪💕| ✨| 🌈|!/g, '')}</h2>
            <p class="flow-hero-sub">${scoreSubText.replace(/ 🎉| 💧| 🏅/g, '')}</p>
            <button class="score-breakdown-btn" data-action="open-score-breakdown">
              Flow breakdown ›
            </button>
          </div>
          ${renderBloomingLotus(score)}
        </div>
        <div class="mini-week-strip">${miniWeekHtml}</div>
      </section>

      <!-- Interactive Guided Breath Flow -->
      <button type="button" class="breath-card" data-action="open-breath-flow">
        <div style="display:flex;align-items:center;gap:12px;">
          <div class="breath-orb-mini" aria-hidden="true"></div>
          <div>
            <div style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#B7E4C7;">Mindful Moment</div>
            <div style="font-family:'Fraunces',Georgia,serif;font-size:1.08rem;font-weight:600;color:#FFFFFF;">Take 3 calm breaths</div>
          </div>
        </div>
        <span style="font-size:0.82rem;font-weight:700;color:#D8F3DC;background:rgba(255,255,255,0.14);padding:6px 12px;border-radius:999px;">Begin ›</span>
      </button>

      ${cheerBannerHtml}
      ${reminderBannerHtml}
      ${scheduledDoses.length === 0 ? partnerHtml : ''}
      ${activeMissionsHtml}

      <!-- Asymmetric Bento Dual Glance Row -->
      <div class="bento-dual">
        <div class="bento-tile water-tint">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="bento-label">Water</span>
            <button class="link-btn" style="padding:0;font-size:0.75rem;" data-action="switch-tab" data-tab="water">Open ›</button>
          </div>
          <div>
            <div class="bento-value">${day.waterGlasses}<span style="font-size:0.9rem;color:var(--ink-muted);font-weight:600;">/${waterGoal}</span></div>
            <div class="bento-sub">${volumeLabel} today</div>
            <div class="progress-track" style="height:7px;margin-top:8px;">
              <div class="progress-fill sky" style="width:${waterPct}%"></div>
            </div>
          </div>
          <button class="btn btn-sky btn-sm btn-full" data-action="add-water" data-amount="1">+1 Glass</button>
        </div>

        <div class="bento-tile move-tint">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="bento-label">Move</span>
            <button class="link-btn" style="padding:0;font-size:0.75rem;" data-action="switch-tab" data-tab="sport">Open ›</button>
          </div>
          <div>
            <div class="bento-value">${sportWeek.totalSessions}<span style="font-size:0.9rem;color:var(--ink-muted);font-weight:600;">/${sportGoal}</span></div>
            <div class="bento-sub">${sportWeek.totalMinutes} min this week</div>
            <div class="progress-track" style="height:7px;margin-top:8px;">
              <div class="progress-fill mint" style="width:${Math.min(100, Math.round((sportWeek.totalSessions / sportGoal) * 100))}%"></div>
            </div>
          </div>
          <button class="btn btn-mint btn-sm btn-full" data-action="open-log-sport">+ Log Move</button>
        </div>
      </div>

      ${pillsSectionHtml}
      ${scheduledDoses.length > 0 ? partnerHtml : ''}
    </div>
  `;
}

/* ---------- WATER TAB ---------- */

function renderWaterTab(me) {
  const todayKey = getDateKey();
  const day = ensureMemberDay(me, todayKey);
  const goal = Math.max(1, me.waterGoalGlasses || 8);
  const glassMl = me.glassMl || 250;
  const pct = Math.min(100, Math.round((day.waterGlasses / goal) * 100));
  const liquidHeight = Math.min(100, Math.max(day.waterGlasses > 0 ? 10 : 0, pct));
  const curVol = formatWaterVolume(day.waterGlasses, glassMl, me.waterUnit);
  const goalVol = formatWaterVolume(goal, glassMl, me.waterUnit);
  const glassLabel = me.waterUnit === 'oz' ? `${Math.round(glassMl / 29.5735)}oz` : `${glassMl}ml`;
  const maxWaterPts = getScheduledDoses(me).length > 0 ? 20 : 50;

  const dotsCount = Math.max(goal, day.waterGlasses);
  const glassDotsHtml = Array.from({ length: dotsCount }, (_, idx) => {
    const num = idx + 1;
    const filled = num <= day.waterGlasses;
    return `
      <button
        class="glass-dot ${filled ? 'filled' : ''}"
        data-action="set-water-glasses"
        data-count="${filled && num === day.waterGlasses ? num - 1 : num}"
        title="Set ${num} glass(es)"
      >💧</button>
    `;
  }).join('');

  const last7 = getLast7Days();
  const maxGlasses = Math.max(goal, ...last7.map((d) => me.days?.[d.key]?.waterGlasses || 0));
  const chartHtml = last7
    .map((d) => {
      const count = me.days?.[d.key]?.waterGlasses || 0;
      const barH = Math.max(8, Math.round((count / maxGlasses) * 72));
      const cls = count >= goal ? 'goal' : count > 0 ? 'active' : '';
      return `
        <div class="bar-col">
          <span class="bar-val">${count || ''}</span>
          <div class="bar-pill ${cls}" style="height:${barH}px"></div>
          <span class="bar-lbl ${d.isToday ? 'today' : ''}">${d.label}</span>
        </div>
      `;
    })
    .join('');

  mainEl.innerHTML = `
    <div class="view-stack">
      <section class="card water-tank-card">
        <div class="water-bottle">
          <div class="water-liquid" style="height:${liquidHeight}%">
            ${
              day.waterGlasses > 0
                ? `<svg class="water-wave" viewBox="0 0 240 16" preserveAspectRatio="none" aria-hidden="true">
                     <path d="M0 8 Q30 0 60 8 T120 8 T180 8 T240 8 L240 16 L0 16 Z" fill="#48CAE4"/>
                   </svg>
                   <svg class="water-wave-b" viewBox="0 0 240 16" preserveAspectRatio="none" aria-hidden="true">
                     <path d="M0 8 Q30 16 60 8 T120 8 T180 8 T240 8 L240 16 L0 16 Z" fill="#90E0EF"/>
                   </svg>`
                : ''
            }
          </div>
          <div class="pond-ripple-layer" id="pond-ripple-layer"></div>
          <div class="water-overlay-stat">
            <span class="water-pct">${pct}%</span>
            <span class="water-ml">${curVol} / ${goalVol}</span>
          </div>
        </div>
        <h2 class="card-title" style="justify-content:center;">
          ${day.waterGlasses >= goal ? 'Hydration Goal Crushed! 👑💧' : `${goal - day.waterGlasses} more glass${goal - day.waterGlasses === 1 ? '' : 'es'} to hit today’s goal!`}
        </h2>
        <div class="card-subtitle" style="margin-top:4px;">
          ${day.waterGlasses} / ${goal} glasses (${glassLabel} each) · Up to +${maxWaterPts} daily pts
        </div>
        <div class="water-controls">
          <button class="btn btn-soft btn-sm" data-action="add-water" data-amount="-1" aria-label="Remove glass">−1</button>
          <button class="btn btn-sky" style="flex:1" data-action="add-water" data-amount="1">+1 Glass (${glassLabel})</button>
          <button class="btn btn-mint btn-sm" data-action="add-water" data-amount="2">+Bottle</button>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🫧 Tap Glasses</h2>
          <span class="card-subtitle">Tap any drop to adjust</span>
        </div>
        <div class="glass-bubbles">${glassDotsHtml}</div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📊 Last 7 Days</h2>
          <span class="card-subtitle">Goal: ${goal} glasses/day</span>
        </div>
        <div class="bar-chart-7">${chartHtml}</div>
      </section>
    </div>
  `;
}

/* ---------- SPORT TAB ---------- */

function renderMoveWaveSvg(weekDays) {
  const mins = weekDays.map((d) =>
    d.workouts.reduce((sum, w) => sum + (Number(w.minutes) || 0), 0)
  );
  const maxM = Math.max(45, ...mins);
  const xs = [16, 62, 108, 154, 200, 246, 292];
  const pts = mins.map((m, i) => ({
    x: xs[i],
    y: Math.round(56 - (m / maxM) * 42),
    active: m > 0,
    isToday: weekDays[i].isToday
  }));

  let lineD = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const cx = Math.round((pts[i].x + pts[i + 1].x) / 2);
    lineD += ` C ${cx} ${pts[i].y}, ${cx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  const areaD = `${lineD} L ${pts[pts.length - 1].x} 64 L ${pts[0].x} 64 Z`;
  const dotsHtml = pts
    .map((p) =>
      p.active
        ? `<circle cx="${p.x}" cy="${p.y}" r="${p.isToday ? 5 : 4}" fill="${p.isToday ? '#F4D35E' : '#B7E4C7'}" stroke="#163026" stroke-width="1.5"/>`
        : `<circle cx="${p.x}" cy="${p.y}" r="2.2" fill="rgba(216,243,220,0.4)"/>`
    )
    .join('');

  return `
    <div class="move-wave-wrap">
      <svg class="move-wave-svg" viewBox="0 0 308 66" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="moveWaveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#95D5B2" stop-opacity="0.4"/>
            <stop offset="100%" stop-color="#95D5B2" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="${areaD}" fill="url(#moveWaveFill)"/>
        <path d="${lineD}" fill="none" stroke="#B7E4C7" stroke-width="2.4" stroke-linecap="round"/>
        ${dotsHtml}
      </svg>
      <div class="move-wave-days">
        ${weekDays.map((d) => `<span style="${d.isToday ? 'color:#F4D35E;font-weight:800;' : ''}">${d.label}</span>`).join('')}
      </div>
    </div>
  `;
}

function renderSportTab(me) {
  const summary = getWeeklySportSummary(me);
  const goal = Math.max(1, me.weeklySportGoal || 4);
  const goalPct = Math.min(100, Math.round((summary.totalSessions / goal) * 100));
  const sportPts = getScheduledDoses(me).length > 0 ? 15 : 50;

  const calHtml = summary.weekDays
    .map((d) => {
      const icons = d.workouts
        .map((w) => {
          const sp = SPORTS.find((s) => s.id === w.type) || SPORTS[SPORTS.length - 1];
          return `<span title="${sp.label} (${w.minutes}m)">${sp.emoji}</span>`;
        })
        .join('');
      return `
        <div class="week-cal-cell ${d.isToday ? 'today' : ''}">
          <span class="week-cal-day">${d.label}</span>
          <div class="week-cal-icons">
            ${icons || '<span class="week-cal-empty"></span>'}
          </div>
        </div>
      `;
    })
    .join('');

  const quickTilesHtml = SPORTS.slice(0, 4)
    .map((s) => {
      const stats = summary.byType[s.id];
      return `
        <button
          class="sport-tile"
          style="background:${s.bg};border-color:${s.color}33;"
          data-action="open-log-sport"
          data-sport="${s.id}"
        >
          <div class="sport-tile-emoji">${s.emoji}</div>
          <div>
            <div class="sport-tile-name">${s.label}</div>
            <div class="sport-tile-meta">
              ${stats.count ? `${stats.count}× · ${stats.minutes}m` : 'Tap to log +'}
            </div>
          </div>
        </button>
      `;
    })
    .join('');

  const visibleSports = SPORTS.filter(
    (s, idx) => idx < 4 || summary.byType[s.id].count > 0
  );
  const maxMinutes = Math.max(30, ...visibleSports.map((s) => summary.byType[s.id].minutes));
  const breakdownHtml = visibleSports
    .map((s) => {
      const st = summary.byType[s.id];
      const width = st.minutes > 0 ? Math.max(8, Math.round((st.minutes / maxMinutes) * 100)) : 0;
      return `
        <div class="breakdown-item">
          <div class="breakdown-top">
            <span>${s.emoji} ${s.label}</span>
            <span style="color:var(--ink-soft);">
              ${st.count} session${st.count === 1 ? '' : 's'} · ${st.minutes} min
            </span>
          </div>
          <div class="progress-track" style="margin-top:0;height:10px;">
            <div class="progress-fill" style="width:${width}%;background:${s.color};"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const sortedWorkouts = [...summary.workouts].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const historyHtml = sortedWorkouts.length
    ? sortedWorkouts
        .map((w) => {
          const sp = SPORTS.find((s) => s.id === w.type) || SPORTS[SPORTS.length - 1];
          const dayLabel = summary.weekDays.find((d) => d.key === w.dateKey)?.label || w.dateKey;
          return `
            <div class="workout-row">
              <div class="sport-tile-emoji" style="background:${sp.bg};width:38px;height:38px;font-size:1.15rem;">
                ${sp.emoji}
              </div>
              <div class="workout-row-info">
                <div class="workout-row-title">${sp.label} · ${w.minutes} min</div>
                <div class="workout-row-sub">${dayLabel}${w.note ? ` · ${esc(w.note)}` : ''}</div>
              </div>
              <button class="delete-btn" data-action="delete-workout" data-id="${esc(w.id)}" title="Remove">🗑️</button>
            </div>
          `;
        })
        .join('')
    : `<div class="empty-state">No workouts logged yet this week.<br/>Tap Walk, Gym, Yoga, Pilates, or + More to log one! 💪</div>`;

  mainEl.innerHTML = `
    <div class="view-stack">
      <section class="card sport-hero">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <span class="score-badge" style="color:var(--mint-dark);">Weekly Activity</span>
            <h2 class="score-headline" style="margin-top:2px;">
              ${summary.totalSessions >= goal ? 'Weekly Goal Reached' : `${goal - summary.totalSessions} more to reach goal`}
            </h2>
          </div>
          <button class="btn btn-mint btn-sm" data-action="open-log-sport">Log</button>
        </div>
        <div class="progress-track" style="height:8px;margin-top:10px;background:rgba(255,255,255,0.16);">
          <div class="progress-fill mint" style="width:${goalPct}%;"></div>
        </div>
        ${renderMoveWaveSvg(summary.weekDays)}
        <div class="sport-stats-row">
          <div class="sport-stat-box">
            <div class="sport-stat-val">${summary.totalSessions}</div>
            <div class="sport-stat-lbl">Workouts</div>
          </div>
          <div class="sport-stat-box">
            <div class="sport-stat-val">${summary.totalMinutes}</div>
            <div class="sport-stat-lbl">Minutes</div>
          </div>
          <div class="sport-stat-box">
            <div class="sport-stat-val">+${sportPts}</div>
            <div class="sport-stat-lbl">Daily Pts</div>
          </div>
        </div>
      </section>

      <section class="card yoga-flow-card">
        <div class="card-header" style="margin-bottom:4px;">
          <div>
            <h2 class="card-title" style="font-family:'Fraunces',Georgia,serif;font-size:1.1rem;">Guided Yoga Video Flows</h2>
            <div class="card-subtitle">Real certified instructor demos that auto-log as movement</div>
          </div>
        </div>
        <div class="yoga-seq-row">
          <button type="button" class="yoga-seq-btn" data-action="start-yoga-flow" data-seq="neck">
            <span class="yoga-seq-name">Neck &amp; Shoulders</span>
            <span class="yoga-seq-meta">▷ 10 min · Gentle</span>
          </button>
          <button type="button" class="yoga-seq-btn" data-action="start-yoga-flow" data-seq="sun">
            <span class="yoga-seq-name">Morning Sun</span>
            <span class="yoga-seq-meta">▷ 5 min · Energy</span>
          </button>
          <button type="button" class="yoga-seq-btn" data-action="start-yoga-flow" data-seq="unwind">
            <span class="yoga-seq-name">Evening Unwind</span>
            <span class="yoga-seq-meta">▷ 7 min · Calm</span>
          </button>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📅 This Week (Mon – Sun)</h2>
          <span class="card-subtitle">${summary.totalSessions} active</span>
        </div>
        <div class="week-cal-grid">${calHtml}</div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">⚡ Quick Log Sport</h2>
          <button class="link-btn" data-action="open-log-sport" data-sport="run">+ Run / Swim / More</button>
        </div>
        <div class="sport-quick-grid">${quickTilesHtml}</div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📊 Weekly Breakdown</h2>
          <span class="card-subtitle">Sessions & minutes</span>
        </div>
        <div class="sport-breakdown-list">${breakdownHtml}</div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📝 This Week’s Log</h2>
          <span class="card-subtitle">${sortedWorkouts.length} total</span>
        </div>
        <div class="workout-log-list">${historyHtml}</div>
      </section>
    </div>
  `;
}

/* ---------- CHAT & MISSIONS TAB ---------- */

function renderMissionsTab(me) {
  const partner = getPartner(couple, me.id);
  const feedList = [...(couple.missionFeed || [])].sort(
    (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
  );

  const chatRowsHtml = feedList.length
    ? feedList
        .map((item) => {
          // Subtle centered frosted event pill for water & workout activity updates (Option A)
          if (item.kind === 'water-log' || item.kind === 'sport-log') {
            const isWater = item.kind === 'water-log';
            const summary = isWater
              ? item.text.replace(/^Logged water — /i, '').replace(/ today$/i, '')
              : `${item.missionTitle}${item.text ? ` · ${item.text.replace(/ 💪/g, '')}` : ''}`;
            return `
              <div class="chat-event-row">
                <div class="chat-event-pill">
                  <span class="chat-event-dot ${isWater ? 'water' : ''}"></span>
                  <span><strong>${esc(item.fromName)}</strong> ${isWater ? 'logged water · ' : ''}${esc(summary)}</span>
                  <span style="opacity:0.65;">${esc(item.time || '')}</span>
                </div>
              </div>
            `;
          }

          const isMine = item.fromId === me.id;
          const reacts = item.reactions || {};
          const reactEmojis = ['💚', '🌿', '☀️', '👏'];
          const isExpanded = expandedReactFeedId === item.id;
          const activeReacts = Object.entries(reacts)
            .filter(([, users]) => Array.isArray(users) && users.length > 0)
            .map(([em, users]) => {
              const active = users.includes(me.id);
              return `
                <button class="react-btn ${active ? 'active' : ''}" data-action="react-feed" data-feed-id="${esc(item.id)}" data-emoji="${em}">
                  ${em} ${users.length}
                </button>
              `;
            })
            .join('');

          const pickerHtml = isExpanded
            ? reactEmojis
                .map((em) => {
                  const users = Array.isArray(reacts[em]) ? reacts[em] : [];
                  const active = users.includes(me.id);
                  return `
                    <button class="react-btn ${active ? 'active' : ''}" data-action="react-feed" data-feed-id="${esc(item.id)}" data-emoji="${em}">
                      ${em}
                    </button>
                  `;
                })
                .join('')
            : `${activeReacts}<button type="button" class="chat-react-plus" data-action="toggle-react-picker" data-feed-id="${esc(item.id)}" title="React">+</button>`;

          const isPlainChat = item.kind === 'chat';
          let missionPrompt = item.missionText || '';
          if (!isPlainChat && !missionPrompt && item.missionTitle) {
            const matched = (couple.sharedMissions || []).find(
              (m) => m.title === item.missionTitle
            );
            if (matched) missionPrompt = matched.text;
          }

          const isCompactActivity = item.kind === 'pill-proof';

          const badgeHtml = !isPlainChat
            ? isCompactActivity
              ? `<span class="chat-mission-pill">${esc(item.missionTitle || 'Check-in')}</span>`
              : `<div class="chat-mission-quote">
                   <div class="chat-mission-quote-title">
                     Moment · ${esc(item.missionTitle || 'Moment')}${item.slotLabel ? ` (${esc(item.slotLabel)})` : ''}
                   </div>
                   ${missionPrompt ? `<div class="chat-mission-quote-prompt">${esc(missionPrompt)}</div>` : ''}
                 </div>`
            : '';

          const photoHtml = item.photoDataUrl
            ? `<img src="${item.photoDataUrl}" alt="Chat photo" class="feed-photo" style="max-height:200px;" data-action="zoom-photo" data-src="${item.photoDataUrl}" />`
            : '';

          const audioHtml = item.audioDataUrl
            ? `<div style="display:flex;flex-direction:column;gap:3px;">
                 <div style="font-size:0.72rem;font-weight:700;opacity:0.9;">Voice Note (${item.audioDuration || 1}s)</div>
                 <audio class="voice-audio" controls src="${item.audioDataUrl}"></audio>
               </div>`
            : '';

          const gameHtml =
            typeof item.gameScore === 'number'
              ? `<div class="feed-game-badge">
                   <span>Flow Catch</span>
                   <span>${item.gameScore} pts</span>
                 </div>`
              : '';

          const textHtml = item.text
            ? `<div class="chat-text">${esc(item.text)}</div>`
            : '';

          return `
            <div class="chat-row ${isMine ? 'mine' : 'theirs'}">
              <div class="monogram-circle sm" title="${esc(item.fromName)}">${esc(getInitial(item.fromName))}</div>
              <div class="chat-bubble">
                ${badgeHtml}
                ${photoHtml}
                ${audioHtml}
                ${gameHtml}
                ${textHtml}
                <div class="chat-meta">
                  <span>${isMine ? 'You' : esc(item.fromName)} · ${esc(item.time || '')}</span>
                  <div class="reaction-row">${pickerHtml}</div>
                </div>
              </div>
            </div>
          `;
        })
        .join('')
    : `<div class="empty-state" style="margin:auto 0;">
         Start your shared space with ${partner ? esc(partner.name) : 'your partner'}.<br/>
         Ritual photos, Moments, voice notes &amp; movement updates flow right here.
       </div>`;

  mainEl.innerHTML = `
    <div class="chat-layout">
      <div class="chat-topbar">
        <div class="partner-who" style="min-width:0;">
          <div class="monogram-circle" style="width:36px;height:36px;font-size:0.88rem;">
            ${partner ? esc(getInitial(partner.name)) : 'T'}
          </div>
          <div style="min-width:0;">
            <div style="font-family:var(--font-display);font-size:0.98rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${partner ? esc(partner.name) : 'Shared Chat'}
            </div>
            <div style="font-size:0.72rem;font-weight:600;color:var(--ink-muted);">
              ${syncStatus === 'firebase' ? 'Live sync' : 'Moments & Chat'}
            </div>
          </div>
        </div>
        <div class="chat-topbar-actions">
          <button type="button" class="btn btn-pink btn-sm" data-action="spin-bonus-mission" title="Open a Moment">Moment</button>
          <button type="button" class="btn btn-soft btn-sm" data-action="open-mission-stash" title="Manage Moments stash">Stash</button>
        </div>
      </div>

      <div class="chat-messages" id="chat-messages">
        ${chatRowsHtml}
      </div>

      <form class="chat-composer" id="form-chat-send">
        <label class="chat-tool-btn" title="Send photo or screenshot" style="cursor:pointer;">
          <svg class="sf-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
          <input type="file" accept="image/*" id="chat-photo-input" style="display:none;" />
        </label>
        <button type="button" class="chat-tool-btn" data-action="open-chat-voice" title="Send voice note">
          <svg class="sf-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
            <line x1="12" y1="19" x2="12" y2="23"/>
          </svg>
        </button>
        <button type="button" class="chat-tool-btn" data-action="play-game-challenge" title="Play mini-game">
          <svg class="sf-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2" y="6" width="20" height="12" rx="4"/>
            <line x1="6" y1="12" x2="10" y2="12"/>
            <line x1="8" y1="10" x2="8" y2="14"/>
            <circle cx="15.5" cy="11" r="0.8" fill="currentColor"/>
            <circle cx="17.5" cy="13" r="0.8" fill="currentColor"/>
          </svg>
        </button>
        <input
          type="text"
          class="chat-input"
          name="message"
          id="chat-text-input"
          placeholder="Message ${partner ? esc(partner.name) : 'partner'}..."
          maxlength="260"
          autocomplete="off"
        />
        <button type="submit" class="chat-send-btn" aria-label="Send">
          <svg class="sf-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="19" x2="12" y2="5"/>
            <polyline points="5 12 12 5 19 12"/>
          </svg>
        </button>
      </form>
    </div>
  `;

  // Auto-scroll chat to newest message
  requestAnimationFrame(() => {
    const box = document.getElementById('chat-messages');
    if (box) box.scrollTop = box.scrollHeight;
  });
}

function openMissionStashModal() {
  const customCount = couple.sharedMissions.filter((m) => m.custom).length;
  const activeCount = couple.sharedMissions.filter((m) => m.enabled !== false).length;

  const missionListHtml = couple.sharedMissions
    .map((m) => {
      const cat = MISSION_CATEGORIES[m.category] || MISSION_CATEGORIES.mindful;
      const act = ACTION_TYPES[m.actionType] || ACTION_TYPES.message;
      const enabled = m.enabled !== false;
      return `
        <div class="mission-item ${enabled ? '' : 'disabled'}">
          <div class="mission-item-emoji">${esc(m.emoji || '💌')}</div>
          <div class="mission-item-body">
            <span class="mission-tag" style="background:${cat.bg};color:${cat.color};">
              ${cat.emoji} ${cat.label} · ${act.emoji} ${act.label}${m.custom ? ' · Custom' : ''}
            </span>
            <div class="mission-item-title">${esc(m.title)}</div>
            <div class="mission-item-text">${esc(m.text)}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
            <label class="switch" style="transform:scale(0.82);">
              <input type="checkbox" ${enabled ? 'checked' : ''} data-action="toggle-mission" data-id="${esc(m.id)}" />
              <span class="slider"></span>
            </label>
            ${
              m.custom
                ? `<button class="delete-btn" data-action="delete-mission" data-id="${esc(m.id)}" title="Delete">🗑️</button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">✨ Shared Mission Stash</h3>
        <div class="card-subtitle">${activeCount} active · ${customCount} custom</div>
      </div>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <button class="btn btn-mint btn-full" style="margin-bottom:12px;" data-action="open-add-mission">
      + Add Custom Mission 💌
    </button>
    <div class="form-stack">${missionListHtml}</div>
  `);
}

function renderCurrentTab(me) {
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === currentTab);
  });

  if (currentTab === 'today') renderTodayTab(me);
  else if (currentTab === 'water') renderWaterTab(me);
  else if (currentTab === 'sport') renderSportTab(me);
  else if (currentTab === 'missions') renderMissionsTab(me);
}

/* ---------- MODALS ---------- */

function openModal(html) {
  modalSheet.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
}

let breathTimer = null;
let yogaInterval = null;

function cleanupMissionTools() {
  if (breathTimer) {
    clearTimeout(breathTimer);
    breathTimer = null;
  }
  if (yogaInterval) {
    clearInterval(yogaInterval);
    yogaInterval = null;
  }
  if (activeRecorder) {
    activeRecorder.stop();
    activeRecorder = null;
  }
  if (activeGame) {
    activeGame.stop();
    activeGame = null;
  }
}

const YOGA_SEQUENCES = {
  neck: {
    title: 'Neck & Shoulder Release',
    instructor: 'Yoga With Adriene · Certified E-RYT 500',
    minutes: 10,
    videoId: 'X3-gKPNyrTA',
    poses: [
      {
        name: 'Easy Seat & Breath',
        safety: 'Sit on a folded blanket or chair if your hips feel tight so your lower back stays tall and unstrained.'
      },
      {
        name: 'Ear-to-Shoulder Release',
        safety: 'Let gravity gently lengthen the side of your neck — never pull down on your head or roll backward in full circles.'
      },
      {
        name: 'Shoulder Blade Rolls',
        safety: 'Keep your jaw relaxed and elbows soft; shrink the circle size immediately if you feel any pinching.'
      },
      {
        name: 'Chest & Upper-Back Opener',
        safety: 'Lift gently through your sternum while keeping your front ribs soft so you do not compress your lower back.'
      }
    ]
  },
  sun: {
    title: 'Morning Sun Flow',
    instructor: 'Yoga With Adriene · Certified E-RYT 500',
    minutes: 5,
    videoId: '4C-gxOE0j7s',
    poses: [
      {
        name: 'Child’s Pose Grounding',
        safety: 'Place a pillow between calves and thighs or stack fists under your forehead if your knees or ankles feel tight.'
      },
      {
        name: 'Gentle Cat-Cow Flow',
        safety: 'Spread weight across your finger pads (not just wrist heels) and move smoothly within a pain-free spinal range.'
      },
      {
        name: 'Soft-Knee Downward Dog',
        safety: 'Keep a generous bend in your knees to lengthen your spine — never force your heels flat onto the floor.'
      },
      {
        name: 'Ragdoll Forward Fold',
        safety: 'Bend your knees deeply so your torso rests toward your thighs; never lock knees or bounce toward the mat.'
      }
    ]
  },
  unwind: {
    title: 'Evening Unwind',
    instructor: 'Yoga With Adriene · Certified E-RYT 500',
    minutes: 7,
    videoId: 'LI9upn4t9n8',
    poses: [
      {
        name: 'Seated Shoulder Softening',
        safety: 'Sit propped on a cushion or on the edge of your bed so your spine rests effortlessly upright without slouching.'
      },
      {
        name: 'Supine Windshield Wipers',
        safety: 'Lie on your back with feet wide and let knees sway slowly only as far as your hips and lower back feel supported.'
      },
      {
        name: 'Knees-to-Chest Hug',
        safety: 'Hold behind your thighs (instead of on top of your shins) if you have any knee sensitivity.'
      },
      {
        name: 'Reclined Twist & Rest',
        safety: 'Place a pillow under or between your knees in the twist so both shoulders can rest heavy and relaxed.'
      }
    ]
  }
};

function openYogaFlowModal(seqId = 'neck') {
  cleanupMissionTools();
  const seq = YOGA_SEQUENCES[seqId] || YOGA_SEQUENCES.neck;
  let poseIdx = 0;
  let elapsedSec = 0;

  const formatClock = (totalSec) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const updateSafetyCard = () => {
    const pose = seq.poses[poseIdx];
    const safetyTextEl = document.getElementById('yoga-safety-text');
    const safetyPoseEl = document.getElementById('yoga-safety-pose');
    if (safetyPoseEl) safetyPoseEl.textContent = pose.name;
    if (safetyTextEl) safetyTextEl.textContent = pose.safety;
    document.querySelectorAll('.yoga-pose-chip').forEach((chip, idx) => {
      chip.classList.toggle('active', idx === poseIdx);
    });
  };

  const poseChipsHtml = seq.poses
    .map(
      (p, idx) => `
        <button type="button" class="yoga-pose-chip ${idx === 0 ? 'active' : ''}" data-pose-idx="${idx}">
          ${idx + 1}. ${esc(p.name)}
        </button>
      `
    )
    .join('');

  openModal(`
    <div class="modal-header" style="align-items:flex-start;">
      <div>
        <div class="yoga-video-header-badges">
          <span class="journal-eyebrow">${seq.minutes}-Min Guided Video</span>
          <span class="yoga-instructor-pill">Real Instructor</span>
        </div>
        <h3 class="modal-title" style="font-family:'Fraunces',Georgia,serif;margin-top:2px;">${esc(seq.title)}</h3>
        <div style="font-size:0.75rem;color:var(--ink-muted);font-weight:500;margin-top:2px;">${esc(seq.instructor)}</div>
      </div>
      <button class="icon-btn" data-action="close-modal" aria-label="Close">✕</button>
    </div>

    <div class="yoga-video-modal-body">
      <div class="yoga-video-frame">
        <iframe
          src="https://www.youtube.com/embed/${esc(seq.videoId)}?playsinline=1&rel=0&modestbranding=1"
          title="${esc(seq.title)} — ${esc(seq.instructor)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen
        ></iframe>
      </div>

      <div class="yoga-video-meta-bar">
        <span>Follow at your own breath pace · <strong id="yoga-elapsed">0:00</strong></span>
        <a
          href="https://www.youtube.com/watch?v=${esc(seq.videoId)}"
          target="_blank"
          rel="noopener noreferrer"
          class="yoga-yt-ext-link"
        >Open in YouTube ↗</a>
      </div>

      <div>
        <div class="yoga-poses-label">Poses &amp; safety notes (tap to check form):</div>
        <div class="yoga-pose-chips-row" id="yoga-pose-chips">${poseChipsHtml}</div>
      </div>

      <div class="yoga-safety-box">
        <div class="yoga-safety-title">
          <span>Joint Safety &amp; Modification ·</span>
          <span id="yoga-safety-pose">${esc(seq.poses[0].name)}</span>
        </div>
        <p class="yoga-safety-desc" id="yoga-safety-text">${esc(seq.poses[0].safety)}</p>
      </div>

      <button type="button" class="btn btn-pink" style="width:100%;" id="btn-yoga-finish">
        Complete &amp; Log Yoga (${seq.minutes} min)
      </button>
    </div>
  `);

  document.getElementById('yoga-pose-chips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-pose-idx]');
    if (!chip) return;
    poseIdx = Number(chip.dataset.poseIdx) || 0;
    updateSafetyCard();
  });

  const finishYoga = () => {
    cleanupMissionTools();
    const me = getMe();
    const todayKey = getDateKey();
    me.workouts.push({
      id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateKey: todayKey,
      type: 'yoga',
      minutes: seq.minutes,
      note: seq.title,
      timestamp: Date.now()
    });
    const weekSummary = getWeeklySportSummary(me);
    const sportGoal = Math.max(1, me.weeklySportGoal || 4);
    couple.missionFeed = [
      {
        id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'sport-log',
        fromId: me.id,
        fromName: me.name,
        fromAvatar: me.avatar || '🧑',
        missionTitle: `Yoga · ${seq.title}`,
        missionEmoji: '🧘',
        proofType: 'message',
        text: `${weekSummary.totalSessions}/${sportGoal} workouts this week`,
        reactions: {},
        dateKey: todayKey,
        time: formatTimeNow(),
        timestamp: Date.now()
      },
      ...(couple.missionFeed || [])
    ].slice(0, 35);

    playSportChime(me.soundEnabled);
    launchConfetti(0.45);
    closeModal();
    commitAndRender();
    showToast(`${seq.title} complete — ${seq.minutes}m Yoga logged!`);
  };

  document.getElementById('btn-yoga-finish')?.addEventListener('click', finishYoga);

  yogaInterval = setInterval(() => {
    elapsedSec += 1;
    const elapsedEl = document.getElementById('yoga-elapsed');
    if (elapsedEl) elapsedEl.textContent = formatClock(elapsedSec);
  }, 1000);
}

function openBreathFlowModal() {
  cleanupMissionTools();
  let cycle = 0;
  const maxCycles = 3;

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title" style="font-family:'Fraunces',Georgia,serif;">Guided Breath Flow</h3>
      <button class="icon-btn" data-action="close-modal" aria-label="Close">✕</button>
    </div>
    <div class="breath-modal-stage">
      <div class="breath-orb-lg" id="breath-orb">Ready</div>
      <div style="text-align:center;">
        <div id="breath-subtitle" style="font-size:0.9rem;font-weight:600;color:var(--ink-soft);">
          Follow the orb for 3 gentle cycles
        </div>
        <div id="breath-count" style="font-size:0.76rem;font-weight:700;color:var(--pink);margin-top:4px;">
          0 / ${maxCycles} cycles
        </div>
      </div>
      <button class="btn btn-soft btn-sm" data-action="close-modal">Done</button>
    </div>
  `);

  const runPhase = (phase, label, durationMs, nextFn) => {
    const orb = document.getElementById('breath-orb');
    const sub = document.getElementById('breath-subtitle');
    if (!orb || !sub) return;
    orb.className = `breath-orb-lg ${phase}`;
    orb.textContent = label;
    sub.textContent =
      phase === 'inhale'
        ? 'Breathe in slowly through your nose…'
        : phase === 'hold'
        ? 'Softly hold and relax your shoulders…'
        : 'Exhale gently and let go…';
    breathTimer = setTimeout(nextFn, durationMs);
  };

  const nextCycle = () => {
    const cnt = document.getElementById('breath-count');
    if (!cnt) return;
    if (cycle >= maxCycles) {
      const orb = document.getElementById('breath-orb');
      const sub = document.getElementById('breath-subtitle');
      if (orb) {
        orb.className = 'breath-orb-lg';
        orb.textContent = 'Peace ✨';
      }
      if (sub) sub.textContent = 'Beautifully done — enjoy the rest of your flow.';
      cnt.textContent = `${maxCycles} / ${maxCycles} cycles complete`;
      launchConfetti(0.45);
      return;
    }
    cycle += 1;
    cnt.textContent = `Cycle ${cycle} of ${maxCycles}`;
    runPhase('inhale', 'Inhale', 3800, () =>
      runPhase('hold', 'Hold', 2200, () =>
        runPhase('exhale', 'Exhale', 3800, nextCycle)
      )
    );
  };

  breathTimer = setTimeout(nextCycle, 400);
}

function closeModal() {
  cleanupMissionTools();
  missionDraft = null;
  pillTakeDraft = null;
  modalBackdrop.classList.add('hidden');
  modalSheet.innerHTML = '';
}

function openTakePillModal(doseKeyOrList) {
  const me = getMe();
  const keys = Array.isArray(doseKeyOrList)
    ? doseKeyOrList
    : String(doseKeyOrList || '').split(',').filter(Boolean);
  const allScheduled = getScheduledDoses(me);
  const doseInfos = keys
    .map((k) => allScheduled.find((d) => d.doseKey === k))
    .filter(Boolean);
  if (!doseInfos.length) return;

  const isGroup = doseInfos.length > 1;
  const draftKey = keys.join(',');
  if (!pillTakeDraft || pillTakeDraft.draftKey !== draftKey) {
    pillTakeDraft = {
      draftKey,
      doseKey: doseInfos[0].doseKey,
      doseKeys: doseInfos.map((d) => d.doseKey),
      doseInfo: doseInfos[0],
      doseInfos,
      photoDataUrl: null
    };
  }

  const namesSummary = isGroup
    ? doseInfos.map((d) => d.pillName).join(', ')
    : `${doseInfos[0].pillName}${doseInfos[0].dosage ? ` (${doseInfos[0].dosage})` : ''}`;

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title" style="font-family:'Fraunces',Georgia,serif;">
        ${isGroup ? `Check in (${doseInfos.length} items)` : `Check in · ${esc(doseInfos[0].pillName)}`}
      </h3>
      <button class="icon-btn" data-action="close-modal" aria-label="Close">✕</button>
    </div>
    <div class="form-stack">
      <div style="text-align:center;background:var(--surface);border-radius:16px;padding:12px;">
        <div style="font-family:var(--font-display);font-weight:700;font-size:0.95rem;color:var(--ink);">
          ${esc(namesSummary)}
        </div>
        <div style="font-size:0.78rem;color:var(--ink-soft);font-weight:500;margin-top:3px;">
          Snap one quick photo — your partner sees it live &amp; you unlock your mission.
        </div>
      </div>

      <div class="proof-composer-box" style="margin-bottom:4px;">
        ${
          pillTakeDraft.photoDataUrl
            ? `<img src="${pillTakeDraft.photoDataUrl}" alt="Proof preview" class="photo-preview-img" />
               <label class="btn btn-soft btn-sm btn-full" style="cursor:pointer;">
                 Retake Photo
                 <input type="file" accept="image/*" capture="environment" id="pill-proof-photo-input" style="display:none;" />
               </label>`
            : `<label class="photo-drop-btn">
                 <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:var(--pink);">
                   <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                   <circle cx="12" cy="13" r="4"/>
                 </svg>
                 <span>Snap Photo of ${isGroup ? 'All Items' : esc(doseInfos[0].pillName)}</span>
                 <span style="font-size:0.72rem;color:var(--ink-muted);">Opens camera or photo library</span>
                 <input type="file" accept="image/*" capture="environment" id="pill-proof-photo-input" style="display:none;" />
               </label>`
        }
      </div>

      <button
        type="button"
        class="btn btn-pink btn-full"
        data-action="confirm-take-pill-with-photo"
      >
        ${pillTakeDraft.photoDataUrl ? 'Confirm Taken & Unlock Mission' : 'Snap Photo First'}
      </button>

      <button
        type="button"
        class="link-btn"
        style="color:var(--ink-muted);text-align:center;"
        data-action="confirm-take-pill-skip-photo"
      >
        Skip photo &amp; mark taken
      </button>
    </div>
  `);
}

function openAddPillModal(returnToSettings = false) {
  const typeChips = PILL_TYPES.map(
    (t) => `
      <button type="button" class="chip ${pillDraftState.type === t.id ? 'selected' : ''}" data-pill-type-pick="${t.id}">
        ${t.emoji} ${t.label}
      </button>
    `
  ).join('');

  const defaultTimes = ['09:00', '21:00', '14:00'];
  const timeInputs = Array.from({ length: pillDraftState.freq }, (_, idx) => {
    const label = pillDraftState.freq === 1 ? 'Reminder Time' : `Dose ${idx + 1} Time`;
    return `
      <div class="field">
        <label>${label}</label>
        <input type="time" name="time_${idx}" value="${defaultTimes[idx] || '12:00'}" required />
      </div>
    `;
  }).join('');

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">💊 Add Pill or Supplement</h3>
      <button class="icon-btn" data-action="${returnToSettings ? 'open-settings' : 'close-modal'}">✕</button>
    </div>
    <form class="form-stack" id="form-add-pill" data-return-settings="${returnToSettings ? '1' : '0'}">
      <div class="field">
        <label>Type</label>
        <div class="chip-row">${typeChips}</div>
        <input type="hidden" name="type" value="${esc(pillDraftState.type)}" />
      </div>

      <div class="field-row-2">
        <div class="field">
          <label>Name</label>
          <input type="text" name="name" placeholder="e.g. Vitamin D, Iron..." maxlength="28" required />
        </div>
        <div class="field">
          <label>Dosage (optional)</label>
          <input type="text" name="dosage" placeholder="e.g. 1 tablet, 500mg" maxlength="20" />
        </div>
      </div>

      <div class="field">
        <label>How many times a day?</label>
        <div class="chip-row">
          <button type="button" class="chip ${pillDraftState.freq === 1 ? 'selected' : ''}" data-pill-freq="1">1× / day</button>
          <button type="button" class="chip ${pillDraftState.freq === 2 ? 'selected' : ''}" data-pill-freq="2">2× / day</button>
          <button type="button" class="chip ${pillDraftState.freq === 3 ? 'selected' : ''}" data-pill-freq="3">3× / day</button>
        </div>
        <input type="hidden" name="freq" value="${pillDraftState.freq}" />
      </div>

      <div class="field-row-2">${timeInputs}</div>

      <button type="submit" class="btn btn-pink btn-full">Add to My Schedule ✨</button>
    </form>
  `);
}

function openCoupleModal() {
  const me = getMe();
  const partner = getPartner(couple, me.id);
  const allMembers = Object.values(couple.members || {});
  const inviteUrl = `${window.location.origin}${window.location.pathname}?couple=${couple.code}`;

  const memberCardsHtml = allMembers
    .map((m) => {
      const todayScore = getMemberScoreBreakdown(m).totalScore;
      const isMe = m.id === me.id;
      const doseCount = getScheduledDoses(m).length;
      const roleDesc = doseCount > 0 ? `💊 ${doseCount} daily dose${doseCount === 1 ? '' : 's'}` : '💌 No pills · Sees missions';
      return `
        <div class="workout-row" style="${isMe ? 'border:1.5px solid var(--pink);background:var(--pink-soft);' : ''}">
          <div class="partner-avatar" style="width:38px;height:38px;font-size:1.2rem;">${esc(m.avatar || '🧑')}</div>
          <div class="workout-row-info">
            <div class="workout-row-title">${esc(m.name)} ${isMe ? '(You)' : ''}</div>
            <div class="workout-row-sub">${roleDesc} · ${todayScore} pts today</div>
          </div>
          ${
            !isMe
              ? `<button class="btn btn-soft btn-sm" data-action="switch-profile" data-user-id="${esc(m.id)}">Switch</button>`
              : `<span style="font-size:0.75rem;font-weight:800;color:var(--pink-dark);">Active</span>`
          }
        </div>
      `;
    })
    .join('');

  const leftInit = (me.name || 'Y').trim()[0].toUpperCase();
  const rightInit = partner ? (partner.name || 'P').trim()[0].toUpperCase() : '+';

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">Your Shared Space</h3>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <div class="form-stack">
      ${renderSharedSpaceCircles(leftInit, rightInit)}
      <div class="toggle-row">
        <div>
          <div class="toggle-title">
            ${syncStatus === 'firebase' ? '🟢 Firebase Cloud Sync Active' : '🟡 Local Preview Mode'}
          </div>
          <div class="toggle-sub">
            ${syncStatus === 'firebase' ? 'Changes sync live between both phones!' : 'Connect free Firebase for two-phone live sync'}
          </div>
        </div>
        <button class="btn btn-soft btn-sm" data-action="open-firebase-setup">
          ${syncStatus === 'firebase' ? 'Config' : 'Connect'}
        </button>
      </div>

      <div>
        <div style="font-size:0.78rem;font-weight:800;color:var(--ink-soft);margin-bottom:6px;">
          Your Private Couple Code
        </div>
        <div class="code-box">
          <span class="code-value">${esc(couple.code)}</span>
          <button class="btn btn-pink btn-sm" data-action="copy-code">Copy Code</button>
        </div>
        <button class="btn btn-lavender btn-sm btn-full" style="margin-top:8px;" data-action="copy-invite">
          🔗 Copy Partner Invite Link
        </button>
        <div style="font-size:0.72rem;color:var(--ink-muted);font-weight:700;margin-top:4px;word-break:break-all;">
          ${esc(inviteUrl)}
        </div>
      </div>

      <div>
        <div style="font-size:0.78rem;font-weight:800;color:var(--ink-soft);margin-bottom:6px;">
          Couple Members (${allMembers.length}/2)
        </div>
        <div class="form-stack">${memberCardsHtml}</div>
        ${
          !partner
            ? `<button class="btn btn-mint btn-sm btn-full" style="margin-top:8px;" data-action="add-demo-partner">
                 + Add Partner Profile on This Device (Test Both!)
               </button>`
            : ''
        }
      </div>
    </div>
  `);
}

function openFirebaseSetupModal() {
  const existing = getSavedFirebaseConfig();
  const existingJson = existing ? JSON.stringify(existing, null, 2) : '';

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">☁️ Connect Firebase Sync</h3>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <form class="form-stack" id="form-firebase-config">
      <div style="font-size:0.82rem;color:var(--ink-soft);font-weight:700;line-height:1.45;background:#F5FAFF;padding:11px 12px;border-radius:14px;">
        1. Go to <strong>console.firebase.google.com</strong> → Create free project.<br/>
        2. Add a <strong>Web App (&lt;/&gt;)</strong> & enable <strong>Firestore Database</strong> (Test mode).<br/>
        3. Paste your <code>firebaseConfig</code> JSON below (or into <code>src/firebase-config.js</code>).
      </div>
      <div class="field">
        <label>Firebase Config JSON</label>
        <textarea
          name="configJson"
          rows="7"
          placeholder='{\n  "apiKey": "AIza...",\n  "authDomain": "your-app.firebaseapp.com",\n  "projectId": "your-app",\n  "appId": "1:..."\n}'
          style="font-family:monospace;font-size:0.78rem;"
        >${esc(existingJson)}</textarea>
      </div>
      <button type="submit" class="btn btn-mint btn-full">Save & Connect Firebase 🟢</button>
      ${
        existing
          ? `<button type="button" class="link-btn" style="color:var(--ink-muted);" data-action="clear-firebase-config">
               Disconnect Firebase (Use Local Mode)
             </button>`
          : ''
      }
    </form>
  `);
}

function renderMissionComposerBody() {
  const d = missionDraft;
  if (!d) return '';

  if (d.activeTab === 'photo') {
    return `
      <div class="proof-composer-box" style="margin-bottom:0;">
        ${
          d.photoDataUrl
            ? `<img src="${d.photoDataUrl}" alt="Preview" class="photo-preview-img" />
               <label class="btn btn-soft btn-sm btn-full" style="cursor:pointer;margin-bottom:8px;">
                 Retake or choose another photo
                 <input type="file" accept="image/*" id="mission-photo-input" style="display:none;" />
               </label>`
            : `<label class="photo-drop-btn">
                 <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:var(--pink);">
                   <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                   <circle cx="12" cy="13" r="3.5"/>
                 </svg>
                 <span>Snap or upload a photo</span>
                 <span style="font-size:0.72rem;color:var(--ink-muted);">Compressed automatically for instant sync</span>
                 <input type="file" accept="image/*" id="mission-photo-input" style="display:none;" />
               </label>`
        }
        <textarea
          id="mission-caption-input"
          class="journal-textarea"
          style="min-height:48px;margin-top:8px;"
          placeholder="Add a note (optional)..."
          maxlength="180"
        >${esc(d.text)}</textarea>
      </div>
    `;
  }

  if (d.activeTab === 'voice') {
    return `
      <div class="proof-composer-box" style="margin-bottom:0;">
        <div class="voice-rec-wrap">
          <button type="button" class="voice-rec-btn ${d.isRecording ? 'recording' : ''}" data-action="toggle-voice-record" aria-label="Record voice note">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              ${
                d.isRecording
                  ? `<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>`
                  : `<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/>`
              }
            </svg>
          </button>
          <div style="font-size:0.84rem;font-weight:600;color:${d.isRecording ? '#E11D48' : 'var(--ink-soft)'};" id="voice-status-text">
            ${
              d.isRecording
                ? `Recording… ${d.recSeconds}s / 15s (Tap to stop)`
                : d.audioDataUrl
                ? `Voice note ready (${d.audioDuration}s) · tap to re-record`
                : 'Tap to record a voice note (up to 15s)'
            }
          </div>
          ${
            d.audioDataUrl
              ? `<audio class="voice-audio" controls src="${d.audioDataUrl}"></audio>`
              : ''
          }
        </div>
        <textarea
          id="mission-caption-input"
          class="journal-textarea"
          style="min-height:42px;margin-top:6px;"
          placeholder="Add a note (optional)..."
          maxlength="160"
        >${esc(d.text)}</textarea>
      </div>
    `;
  }

  if (d.activeTab === 'game') {
    return `
      <div class="proof-composer-box" style="margin-bottom:0;">
        <div class="game-hud">
          <span>Score: <strong id="game-score-val">${d.gameScore ?? 0}</strong></span>
          <span style="color:var(--pink);"><strong id="game-time-val">12s</strong></span>
        </div>
        <div class="game-arena" id="game-arena">
          <div class="game-start-overlay">
            ${
              typeof d.gameScore === 'number'
                ? `<div style="font-family:'Fraunces',Georgia,serif;font-size:1.18rem;font-weight:600;color:var(--ink);">Scored ${d.gameScore} flow points</div>
                   <button type="button" class="btn btn-soft btn-sm" data-action="start-mini-game">Play again</button>`
                : `<div style="font-size:0.84rem;font-weight:600;color:var(--ink-soft);">Tap popping symbols in 12 seconds to set your flow score.</div>
                   <button type="button" class="btn btn-pink btn-sm" data-action="start-mini-game">Start 12s Flow Game</button>`
            }
          </div>
        </div>
        <textarea
          id="mission-caption-input"
          class="journal-textarea"
          style="min-height:42px;margin-top:8px;"
          placeholder="Add a note (optional)..."
          maxlength="140"
        >${esc(d.text)}</textarea>
      </div>
    `;
  }

  // Default: Calm Journal open note composer
  return `
    <textarea
      id="mission-caption-input"
      class="journal-textarea"
      placeholder="Write your thought..."
      maxlength="280"
    >${esc(d.text)}</textarea>
  `;
}

function openMissionModal({ mode, doseKey = null, mission, initialTab = null }) {
  cleanupMissionTools();
  const me = getMe();
  const cat = MISSION_CATEGORIES[mission.category] || MISSION_CATEGORIES.mindful;
  const isPill = mode === 'pill';
  const day = ensureMemberDay(me);
  const existingRec = isPill ? day.doses?.[doseKey] : null;
  const alreadyDone = Boolean(existingRec?.missionDone);

  if (!missionDraft || missionDraft.mission?.id !== mission.id || missionDraft.doseKey !== doseKey) {
    missionDraft = {
      mode,
      doseKey,
      mission,
      activeTab: initialTab || mission.actionType || 'message',
      text: '',
      photoDataUrl: null,
      audioDataUrl: null,
      audioDuration: 0,
      isRecording: false,
      recSeconds: 0,
      gameScore: null
    };
  } else if (initialTab) {
    missionDraft.activeTab = initialTab;
  }

  const tab = missionDraft.activeTab;

  openModal(`
    <div class="journal-sheet">
      <div class="journal-topbar">
        <span class="journal-eyebrow">${esc(cat.label)} · Moment</span>
        <button class="icon-btn" data-action="close-modal" aria-label="Close">✕</button>
      </div>

      <div class="journal-prompt-block">
        <h3 class="journal-title">${esc(mission.title)}</h3>
        <p class="journal-prompt-text">${esc(mission.text)}</p>
      </div>

      ${
        alreadyDone
          ? `<div style="display:flex;flex-direction:column;gap:10px;">
               <div style="font-size:0.84rem;font-weight:700;color:var(--mint-dark);">Shared with your partner ✓</div>
               ${renderProofContent(existingRec?.proof, false)}
             </div>
             <button class="btn btn-soft btn-full" data-action="close-modal">Close</button>`
          : `
            ${renderMissionComposerBody()}

            <div class="journal-footer">
              <div class="journal-bar-row">
                <div class="journal-attach-group">
                  <button type="button" class="journal-attach-btn ${tab === 'message' ? 'active' : ''}" data-action="switch-proof-tab" data-proof-tab="message" title="Write a note" aria-label="Write a note">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                  </button>
                  <button type="button" class="journal-attach-btn ${tab === 'photo' ? 'active' : ''}" data-action="switch-proof-tab" data-proof-tab="photo" title="Add photo" aria-label="Add photo">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="3.5"/></svg>
                  </button>
                  <button type="button" class="journal-attach-btn ${tab === 'voice' ? 'active' : ''}" data-action="switch-proof-tab" data-proof-tab="voice" title="Record voice note" aria-label="Record voice note">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>
                  </button>
                  <button type="button" class="journal-attach-btn ${tab === 'game' ? 'active' : ''}" data-action="switch-proof-tab" data-proof-tab="game" title="Play Flow Game" aria-label="Play Flow Game">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="15.5" cy="11" r="0.8" fill="currentColor"/><circle cx="17.5" cy="13" r="0.8" fill="currentColor"/></svg>
                  </button>
                </div>
                <button class="btn btn-pink btn-sm" style="padding:10px 22px;" data-action="submit-mission-proof">
                  Share
                </button>
              </div>
              <div class="journal-sub-links">
                <button type="button" data-action="${isPill ? 'reroll-pill-mission-modal' : 'spin-bonus-mission'}" data-dose="${esc(doseKey || '')}">
                  Swap prompt
                </button>
                <button type="button" data-action="close-modal">Save for later</button>
              </div>
            </div>
          `
      }
      ${
        isPill
          ? `<button class="link-btn" style="color:var(--ink-muted);align-self:center;font-size:0.75rem;" data-action="undo-pill" data-dose="${esc(doseKey)}">
               Undo ritual check-in
             </button>`
          : ''
      }
    </div>
  `);
}

function openScoreBreakdownModal() {
  const me = getMe();
  const b = getMemberScoreBreakdown(me);
  const xp = getMemberTotalXp(me);
  const rank = getRankInfo(xp);

  const rowsHtml = b.takesPills
    ? `
      <div class="point-row"><span>💊 Pills Taken (${b.takenCount}/${b.scheduledCount})</span><span class="point-val ${b.pillsPts >= 50 ? 'earned' : ''}">${b.pillsPts} / 50 pts</span></div>
      <div class="point-row"><span>💌 Pill Missions (${b.missionsDoneCount}/${b.scheduledCount})</span><span class="point-val ${b.missionsPts >= 30 ? 'earned' : ''}">${b.missionsPts} / 30 pts</span></div>
      <div class="point-row"><span>💧 Daily Water Goal</span><span class="point-val ${b.waterPts >= 20 ? 'earned' : ''}">${b.waterPts} / 20 pts</span></div>
      <div class="point-row"><span>🏅 Sport Bonus Today</span><span class="point-val ${b.sportBonusPts ? 'earned' : ''}">+${b.sportBonusPts} pts</span></div>
    `
    : `
      <div class="point-row"><span>💧 Daily Water Goal</span><span class="point-val ${b.waterPts >= 50 ? 'earned' : ''}">${b.waterPts} / 50 pts</span></div>
      <div class="point-row"><span>🏅 Sport Logged Today</span><span class="point-val ${b.sportBonusPts ? 'earned' : ''}">${b.sportBonusPts} / 50 pts</span></div>
    `;

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">✨ Today’s Score (${b.totalScore} pts)</h3>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <div class="breakdown-points">
      ${rowsHtml}
      ${
        b.extraMissionPts > 0
          ? `<div class="point-row"><span>🎁 Bonus Couple Missions</span><span class="point-val earned">+${b.extraMissionPts} pts</span></div>`
          : ''
      }
    </div>
    <div style="margin-top:14px;padding:12px;border-radius:16px;background:var(--pink-soft);text-align:center;">
      <div style="font-family:var(--font-display);font-weight:700;color:var(--pink-dark);">
        ${rank.current.emoji} Level ${rank.current.level}: ${rank.current.title}
      </div>
      <div style="font-size:0.78rem;font-weight:700;color:var(--ink-soft);margin-top:3px;">
        ${rank.next ? `${rank.next.minXp - xp} XP until ${rank.next.emoji} ${rank.next.title}` : 'Max Rank Reached! Absolute Legend 👑'}
      </div>
    </div>
  `);
}

function openLogSportModal(preselectedType = 'walk') {
  const me = getMe();
  const todayKey = getDateKey();
  const sportPts = getScheduledDoses(me).length > 0 ? 15 : 50;
  const sportChips = SPORTS.map(
    (s) => `
      <button type="button" class="chip ${s.id === preselectedType ? 'selected' : ''}" data-sport-pick="${s.id}">
        ${s.emoji} ${s.label}
      </button>
    `
  ).join('');

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">🏅 Log Sport Activity</h3>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <form class="form-stack" id="form-log-sport">
      <div class="field">
        <label>Activity Type</label>
        <div class="chip-row" id="sport-type-chips">${sportChips}</div>
        <input type="hidden" name="type" id="sport-type-input" value="${esc(preselectedType)}" />
      </div>
      <div class="field">
        <label>Duration (minutes)</label>
        <div class="chip-row" id="sport-min-chips" style="margin-bottom:8px;">
          <button type="button" class="chip" data-min-pick="15">15m</button>
          <button type="button" class="chip selected" data-min-pick="30">30m</button>
          <button type="button" class="chip" data-min-pick="45">45m</button>
          <button type="button" class="chip" data-min-pick="60">60m</button>
        </div>
        <input type="number" name="minutes" id="sport-min-input" min="5" max="300" value="30" required />
      </div>
      <div class="field-row-2">
        <div class="field">
          <label>Date</label>
          <input type="date" name="dateKey" value="${todayKey}" required />
        </div>
        <div class="field">
          <label>Quick Note (optional)</label>
          <input type="text" name="note" placeholder="e.g. Morning flow 🧘" maxlength="60" />
        </div>
      </div>
      <button type="submit" class="btn btn-mint btn-full">Save Workout (+${sportPts} daily pts) 🎉</button>
    </form>
  `);
}

function openAddMissionModal() {
  const emojis = ['💌', '😘', '🤳', '🎙️', '💕', '😂', '🍕', '🎵', '🤗', '🌟', '🧸', '🔥'];
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">💌 Add Custom Couple Mission</h3>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <form class="form-stack" id="form-add-mission">
      <div class="field">
        <label>Pick an Emoji</label>
        <div class="chip-row" id="mission-emoji-chips">
          ${emojis
            .map(
              (em, idx) =>
                `<button type="button" class="chip ${idx === 0 ? 'selected' : ''}" data-emoji-pick="${em}">${em}</button>`
            )
            .join('')}
        </div>
        <input type="hidden" name="emoji" id="mission-emoji-input" value="💌" />
      </div>
      <div class="field">
        <label>Mission Title</label>
        <input type="text" name="title" placeholder="e.g. Secret Selfie Dare" maxlength="40" required />
      </div>
      <div class="field">
        <label>What should your partner do?</label>
        <textarea name="text" rows="3" placeholder="e.g. Send me a funny photo with your favorite mug right now!" maxlength="180" required></textarea>
      </div>
      <div class="field-row-2">
        <div class="field">
          <label>Vibe</label>
          <select name="category">
            <option value="mindful">Mindful</option>
            <option value="move">Move</option>
            <option value="connect">Connect</option>
            <option value="play">Play</option>
          </select>
        </div>
        <div class="field">
          <label>In-App Proof Type</label>
          <select name="actionType">
            <option value="message">💬 Message</option>
            <option value="photo">📸 Photo / Screenshot</option>
            <option value="voice">🎙️ Voice Note</option>
            <option value="game">🎮 Mini-Game</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn btn-pink btn-full">Add to Shared Stash ✨</button>
    </form>
  `);
}

function openSettingsModal() {
  const me = getMe();
  const notifSupported = 'Notification' in window;
  const notifPerm = notifSupported ? Notification.permission : 'unsupported';
  const pillsList = Array.isArray(me.pillsConfig) ? me.pillsConfig : [];

  const pillsRowsHtml = pillsList.length
    ? pillsList
        .map((p) => {
          const typeInfo = PILL_TYPES.find((t) => t.id === p.type) || PILL_TYPES[0];
          return `
            <div class="pill-config-row">
              <div class="pill-config-emoji" style="background:${typeInfo.bg};">${typeInfo.emoji}</div>
              <div class="workout-row-info">
                <div class="workout-row-title">${esc(p.name)}${p.dosage ? ` · ${esc(p.dosage)}` : ''}</div>
                <div class="workout-row-sub">${typeInfo.label} · ${(p.times || []).join(', ')}</div>
              </div>
              <button type="button" class="delete-btn" data-action="delete-pill-item" data-pill-id="${esc(p.id)}" title="Remove">🗑️</button>
            </div>
          `;
        })
        .join('')
    : `<div style="font-size:0.8rem;color:var(--ink-soft);font-weight:700;padding:8px;text-align:center;background:#FAF8FC;border-radius:12px;">
         No pills added yet — tap “+ Add Pill” to add prescriptions, vitamins, or supplements!
       </div>`;

  const themeChipsHtml = THEMES.map(
    (t) => `
      <button type="button" class="theme-chip ${me.theme === t.id ? 'selected' : ''}" data-action="pick-theme" data-theme="${t.id}">
        <span class="theme-swatch" style="background:${t.primary};"></span>
        <span>${t.label.replace('iOS ', '')}</span>
      </button>
    `
  ).join('');

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">⚙️ Settings & Routine</h3>
      <button class="icon-btn" data-action="close-modal">✕</button>
    </div>
    <form class="form-stack" id="form-settings">
      <!-- Profile & Theme -->
      <div class="field-row-2">
        <div class="field">
          <label>My Name</label>
          <input type="text" name="name" value="${esc(me.name)}" maxlength="24" required />
        </div>
        <div class="field">
          <label>Avatar</label>
          <select name="avatar">
            ${AVATARS.map((av) => `<option value="${av}" ${me.avatar === av ? 'selected' : ''}>${av}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="field">
        <label>App Color Theme</label>
        <div class="theme-dots">${themeChipsHtml}</div>
      </div>

      <!-- Pills & Supplements Manager -->
      <div class="settings-section-title">
        <span>💊 Pills & Supplements</span>
        <button type="button" class="link-btn" data-action="open-add-pill-from-settings">+ Add Pill</button>
      </div>

      <div class="toggle-row">
        <div>
          <div class="toggle-title">Track daily pills / vitamins</div>
          <div class="toggle-sub">Turn off if you don’t take any pills</div>
        </div>
        <label class="switch">
          <input type="checkbox" name="takesPills" data-action="toggle-takes-pills" ${me.takesPills ? 'checked' : ''} />
          <span class="slider"></span>
        </label>
      </div>

      ${
        me.takesPills
          ? `<div class="pill-config-list">${pillsRowsHtml}</div>
             <div class="toggle-row">
               <div>
                 <div class="toggle-title">📸 Snap photo proof of pill</div>
                 <div class="toggle-sub">Ask for a quick pill photo before unlocking missions</div>
               </div>
               <label class="switch">
                 <input type="checkbox" name="requirePillPhoto" ${me.requirePillPhoto ? 'checked' : ''} />
                 <span class="slider"></span>
               </label>
             </div>`
          : ''
      }

      <!-- Missions & Goals -->
      <div class="settings-section-title"><span>🎯 Health & Mission Goals</span></div>

      <div class="field">
        <label>Preferred Moments Vibe</label>
        <select name="missionVibe">
          <option value="all" ${me.missionVibe === 'all' ? 'selected' : ''}>All Mix (Mindful, Move, Connect, Play)</option>
          <option value="mindful" ${me.missionVibe === 'mindful' ? 'selected' : ''}>Mindful &amp; Calm</option>
          <option value="move" ${me.missionVibe === 'move' ? 'selected' : ''}>Move &amp; Flow</option>
          <option value="connect" ${me.missionVibe === 'connect' ? 'selected' : ''}>Connect &amp; Share</option>
          <option value="play" ${me.missionVibe === 'play' ? 'selected' : ''}>Play &amp; Energy</option>
        </select>
      </div>

      <div class="field-row-2">
        <div class="field">
          <label>💧 Water Goal (glasses)</label>
          <input type="number" name="waterGoalGlasses" min="3" max="20" value="${me.waterGoalGlasses}" required />
        </div>
        <div class="field">
          <label>🏅 Weekly Sport Goal</label>
          <input type="number" name="weeklySportGoal" min="1" max="14" value="${me.weeklySportGoal}" required />
        </div>
      </div>

      <div class="field-row-2">
        <div class="field">
          <label>🥤 Glass Size</label>
          <select name="glassMl">
            <option value="200" ${me.glassMl === 200 ? 'selected' : ''}>200 ml (7 oz)</option>
            <option value="250" ${me.glassMl === 250 ? 'selected' : ''}>250 ml (8.5 oz)</option>
            <option value="330" ${me.glassMl === 330 ? 'selected' : ''}>330 ml (11 oz)</option>
            <option value="500" ${me.glassMl === 500 ? 'selected' : ''}>500 ml (17 oz)</option>
          </select>
        </div>
        <div class="field">
          <label>📏 Water Units</label>
          <select name="waterUnit">
            <option value="ml" ${me.waterUnit !== 'oz' ? 'selected' : ''}>Liters / ml</option>
            <option value="oz" ${me.waterUnit === 'oz' ? 'selected' : ''}>Ounces (oz)</option>
          </select>
        </div>
      </div>

      <!-- Reminders & Sound -->
      <div class="toggle-row">
        <div>
          <div class="toggle-title">🔊 Cute Sound Effects</div>
          <div class="toggle-sub">Pop, water splash & celebration chimes</div>
        </div>
        <label class="switch">
          <input type="checkbox" name="soundEnabled" ${me.soundEnabled ? 'checked' : ''} />
          <span class="slider"></span>
        </label>
      </div>

      ${
        me.takesPills && pillsList.length > 0
          ? `
            <div class="toggle-row">
              <div>
                <div class="toggle-title">🔔 Browser Reminder Alerts</div>
                <div class="toggle-sub">${notifSupported ? `Status: ${notifPerm}` : 'Use Calendar Export below'}</div>
              </div>
              <button type="button" class="btn btn-soft btn-sm" data-action="enable-notifications">
                ${notifPerm === 'granted' ? 'Test 🔔' : 'Enable'}
              </button>
            </div>
            <button type="button" class="btn btn-lavender btn-full" data-action="download-calendar">
              📅 Export All Pill Reminders to Phone Calendar (.ics)
            </button>
          `
          : ''
      }

      <button type="button" class="btn btn-soft btn-full" data-action="open-firebase-setup">
        ☁️ ${syncStatus === 'firebase' ? 'Firebase Cloud Sync Connected 🟢' : 'Set Up Firebase Two-Phone Sync'}
      </button>

      <button type="submit" class="btn btn-pink btn-full">Save Settings ✅</button>

      <button type="button" class="link-btn" style="color:var(--ink-muted);" data-action="leave-session">
        Log out / Switch Couple
      </button>
    </form>
  `);
}

/* ---------- ACTION HANDLERS ---------- */

function handleTakePill(doseKey) {
  const me = getMe();
  const day = ensureMemberDay(me);
  if (day.doses[doseKey]?.taken) return;

  if (me.requirePillPhoto) {
    pillTakeDraft = null;
    openTakePillModal(doseKey);
    return;
  }
  finalizeTakePill(doseKey, null);
}

function handleTakePillGroup(doseKeys) {
  const me = getMe();
  const keys = Array.isArray(doseKeys)
    ? doseKeys
    : String(doseKeys || '').split(',').filter(Boolean);
  if (!keys.length) return;
  if (me.requirePillPhoto) {
    pillTakeDraft = null;
    openTakePillModal(keys);
    return;
  }
  finalizeTakePillGroup(keys, null);
}

function finalizeTakePillGroup(doseKeys, pillPhotoDataUrl = null) {
  const me = getMe();
  const day = ensureMemberDay(me);
  const allScheduled = getScheduledDoses(me);
  const timeNow = formatTimeNow();
  const takenInfos = [];

  for (const dk of doseKeys) {
    if (day.doses[dk]?.taken) continue;
    const doseInfo = allScheduled.find((d) => d.doseKey === dk);
    day.doses[dk] = {
      taken: true,
      time: timeNow,
      missionDone: false,
      pillName: doseInfo?.pillName || 'Supplement',
      pillType: doseInfo?.pillType || 'prescription',
      pillPhotoDataUrl: pillPhotoDataUrl || null
    };
    delete snoozedDoses[dk];
    if (doseInfo) takenInfos.push(doseInfo);
  }
  pillTakeDraft = null;
  if (!takenInfos.length) return;

  if (pillPhotoDataUrl) {
    const labelList = takenInfos.map((d) => d.pillName).join(', ');
    couple.missionFeed = [
      {
        id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'pill-proof',
        fromId: me.id,
        fromName: me.name,
        fromAvatar: me.avatar || '🧑',
        missionTitle: takenInfos.length > 1 ? `Took ${takenInfos.length} items` : `Took ${takenInfos[0].pillName}`,
        missionEmoji: takenInfos[0].emoji || '🌿',
        slotLabel: 'Ritual Proof',
        proofType: 'photo',
        photoDataUrl: pillPhotoDataUrl,
        text: `${labelList} taken ✓`,
        reactions: {},
        dateKey: getDateKey(),
        time: timeNow,
        timestamp: Date.now()
      },
      ...(couple.missionFeed || [])
    ].slice(0, 35);
  }

  const primaryKey = takenInfos[0].doseKey;
  const mission = assignMissionToDose(couple, me, primaryKey);

  playPillPop(me.soundEnabled);
  launchConfetti(0.5);
  commitAndRender();
  openMissionModal({ mode: 'pill', doseKey: primaryKey, mission });
}

function finalizeTakePill(doseKey, pillPhotoDataUrl = null) {
  finalizeTakePillGroup([doseKey], pillPhotoDataUrl);
}

function handleSubmitMissionProof() {
  if (!missionDraft) return;
  const me = getMe();
  const captionEl = document.getElementById('mission-caption-input');
  if (captionEl) missionDraft.text = captionEl.value.trim();

  const hasPhoto = Boolean(missionDraft.photoDataUrl);
  const hasAudio = Boolean(missionDraft.audioDataUrl);
  const hasGame = typeof missionDraft.gameScore === 'number';
  const hasText = Boolean(missionDraft.text);

  if (!hasPhoto && !hasAudio && !hasGame && !hasText) {
    if (missionDraft.activeTab === 'photo') {
      showToast('Snap or upload a photo/screenshot first 📸');
    } else if (missionDraft.activeTab === 'voice') {
      showToast('Tap the mic to record a voice note first 🎙️');
    } else if (missionDraft.activeTab === 'game') {
      showToast('Play the 12s mini-game first 🎮');
    } else {
      showToast('Write a quick message or switch to Photo/Voice/Game 💌');
    }
    return;
  }

  const proof = {
    proofType: hasPhoto ? 'photo' : hasAudio ? 'voice' : hasGame ? 'game' : 'message',
    text: missionDraft.text || '',
    photoDataUrl: missionDraft.photoDataUrl || null,
    audioDataUrl: missionDraft.audioDataUrl || null,
    audioDuration: missionDraft.audioDuration || 0,
    gameScore: hasGame ? missionDraft.gameScore : null
  };

  const day = ensureMemberDay(me);
  const nowTime = formatTimeNow();
  const todayKey = getDateKey();
  let slotLabel = 'Bonus Mission';

  if (missionDraft.mode === 'pill' && missionDraft.doseKey) {
    const rec = day.doses?.[missionDraft.doseKey];
    if (rec && rec.taken) {
      rec.missionDone = true;
      rec.proof = proof;
      slotLabel = rec.pillName || 'Pill Mission';
    }
  } else {
    day.bonusMissionsDone = (day.bonusMissionsDone || 0) + 1;
  }

  const m = missionDraft.mission;
  me.completedMissionHistory.unshift({
    id: m.id,
    title: m.title,
    emoji: m.emoji,
    category: m.category,
    dateKey: todayKey,
    time: nowTime,
    slotLabel
  });
  me.completedMissionHistory = me.completedMissionHistory.slice(0, 60);

  // Add to shared Couple Mission Inbox (keep last 20 items to keep Firestore fast)
  couple.missionFeed = [
    {
      id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromId: me.id,
      fromName: me.name,
      fromAvatar: me.avatar || '🧑',
      missionTitle: m.title,
      missionText: m.text || '',
      missionEmoji: m.emoji || '💌',
      slotLabel,
      ...proof,
      reactions: {},
      dateKey: todayKey,
      time: nowTime,
      timestamp: Date.now()
    },
    ...(couple.missionFeed || [])
  ].slice(0, 20);

  playMissionFanfare(me.soundEnabled);
  launchConfetti(0.4);
  closeModal();
  commitAndRender();
  showToast('Sent to Couple Inbox & points claimed! 🎉💌');
}

function handleToggleVoiceRecord() {
  if (!missionDraft) return;
  const captionEl = document.getElementById('mission-caption-input');
  if (captionEl) missionDraft.text = captionEl.value.trim();

  if (missionDraft.isRecording && activeRecorder) {
    activeRecorder.stop();
    missionDraft.isRecording = false;
    return;
  }

  activeRecorder = new VoiceNoteRecorder({
    maxSeconds: 15,
    onTick: (sec) => {
      if (!missionDraft) return;
      missionDraft.recSeconds = sec;
      const el = document.getElementById('voice-status-text');
      if (el) el.textContent = `Recording… ${sec}s / 15s (Tap to stop)`;
    },
    onComplete: ({ audioDataUrl, durationSec }) => {
      if (!missionDraft) return;
      missionDraft.isRecording = false;
      missionDraft.audioDataUrl = audioDataUrl;
      missionDraft.audioDuration = durationSec;
      activeRecorder = null;
      openMissionModal({
        mode: missionDraft.mode,
        doseKey: missionDraft.doseKey,
        mission: missionDraft.mission,
        initialTab: 'voice'
      });
    },
    onError: (msg) => {
      if (missionDraft) missionDraft.isRecording = false;
      activeRecorder = null;
      showToast(msg);
      if (missionDraft) {
        openMissionModal({
          mode: missionDraft.mode,
          doseKey: missionDraft.doseKey,
          mission: missionDraft.mission,
          initialTab: 'voice'
        });
      }
    }
  });

  missionDraft.isRecording = true;
  missionDraft.recSeconds = 0;
  openMissionModal({
    mode: missionDraft.mode,
    doseKey: missionDraft.doseKey,
    mission: missionDraft.mission,
    initialTab: 'voice'
  });
  activeRecorder.start();
}

function handleStartMiniGame() {
  if (!missionDraft) return;
  const me = getMe();
  const arenaEl = document.getElementById('game-arena');
  const scoreEl = document.getElementById('game-score-val');
  const timeEl = document.getElementById('game-time-val');
  if (!arenaEl) return;

  if (activeGame) activeGame.stop();
  activeGame = new HeartCatchGame({
    arenaEl,
    scoreEl,
    timeEl,
    soundEnabled: me.soundEnabled,
    onFinish: (finalScore) => {
      if (!missionDraft) return;
      missionDraft.gameScore = finalScore;
      const captionEl = document.getElementById('mission-caption-input');
      if (captionEl) missionDraft.text = captionEl.value.trim();
      openMissionModal({
        mode: missionDraft.mode,
        doseKey: missionDraft.doseKey,
        mission: missionDraft.mission,
        initialTab: 'game'
      });
      showToast(`Scored ${finalScore} pts! Tap Send to share 🏆`);
    }
  });
  activeGame.start();
}

function handleReactFeed(feedId, emoji) {
  const me = getMe();
  const item = (couple.missionFeed || []).find((f) => f.id === feedId);
  if (!item) return;
  if (!item.reactions) item.reactions = {};
  const list = Array.isArray(item.reactions[emoji]) ? item.reactions[emoji] : [];
  if (list.includes(me.id)) {
    item.reactions[emoji] = list.filter((id) => id !== me.id);
  } else {
    item.reactions[emoji] = [...list, me.id];
    playPillPop(me.soundEnabled);
  }
  commitAndRender();
}

function handleCompletePillMission(doseKey, closeAfter = false) {
  const me = getMe();
  const day = ensureMemberDay(me);
  const rec = day.doses?.[doseKey];
  if (!rec?.taken || !rec.mission || rec.missionDone) return;

  rec.missionDone = true;
  me.completedMissionHistory.unshift({
    id: rec.mission.id,
    title: rec.mission.title,
    emoji: rec.mission.emoji,
    category: rec.mission.category,
    dateKey: getDateKey(),
    time: formatTimeNow(),
    slotLabel: rec.pillName || 'Pill Mission'
  });
  me.completedMissionHistory = me.completedMissionHistory.slice(0, 60);

  playMissionFanfare(me.soundEnabled);
  launchConfetti(0.4);
  if (closeAfter) closeModal();
  commitAndRender();
  showToast('Mission complete! Points added 🎉💕');
}

function handleRerollPillMission(doseKey, reopenModal = false) {
  const me = getMe();
  const day = ensureMemberDay(me);
  const oldId = day.doses?.[doseKey]?.mission?.id;
  const newMission = assignMissionToDose(couple, me, doseKey, oldId);
  playPillPop(me.soundEnabled);
  commitAndRender();
  if (reopenModal) {
    openMissionModal({ mode: 'pill', doseKey, mission: newMission });
  } else {
    showToast('Swapped for a fresh mission! 🎲');
  }
}

function handleUndoPill(doseKey) {
  const me = getMe();
  const day = ensureMemberDay(me);
  delete day.doses[doseKey];
  closeModal();
  commitAndRender();
  showToast('Dose status reset');
}

function postWaterToChat(me, glasses, goal, hitGoal) {
  const vol = formatWaterVolume(glasses, me.glassMl, me.waterUnit);
  const text = hitGoal
    ? `Hit my daily water goal! ${glasses} / ${goal} glasses (${vol}) 👑`
    : `Logged water — ${glasses} / ${goal} glasses (${vol}) today`;
  const title = hitGoal ? 'Hydration Goal!' : 'Water Update';
  const now = Date.now();
  const feed = couple.missionFeed || [];
  const latest = feed[0];

  // If the newest chat bubble is already this user's water update within 5 minutes, update it in place
  if (
    latest &&
    latest.kind === 'water-log' &&
    latest.fromId === me.id &&
    now - (latest.timestamp || 0) < 5 * 60 * 1000
  ) {
    latest.missionTitle = title;
    latest.text = text;
    latest.time = formatTimeNow();
    latest.timestamp = now;
    return;
  }

  couple.missionFeed = [
    {
      id: `feed_${now}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'water-log',
      fromId: me.id,
      fromName: me.name,
      fromAvatar: me.avatar || '🧑',
      missionTitle: title,
      missionEmoji: '💧',
      proofType: 'message',
      text,
      reactions: {},
      dateKey: getDateKey(),
      time: formatTimeNow(),
      timestamp: now
    },
    ...feed
  ].slice(0, 35);
}

function handleAddWater(delta) {
  const me = getMe();
  const day = ensureMemberDay(me);
  const prev = day.waterGlasses;
  const next = Math.max(0, Math.min(25, prev + delta));
  if (next === prev) return;
  day.waterGlasses = next;
  const goal = me.waterGoalGlasses || 8;
  if (delta > 0) {
    playWaterDrop(me.soundEnabled);
    const hitGoal = prev < goal && next >= goal;
    postWaterToChat(me, next, goal, hitGoal);
    if (hitGoal) {
      launchConfetti(0.45);
      showToast('Hydration goal reached! 💧👑');
    } else {
      showToast(`+${delta} glass${delta > 1 ? 'es' : ''} logged! 💧`);
    }
  }
  commitAndRender();
  if (delta > 0 && currentTab === 'water') {
    requestAnimationFrame(() => {
      const layer = document.getElementById('pond-ripple-layer');
      if (layer) {
        const ring = document.createElement('div');
        ring.className = 'pond-ripple-ring';
        layer.appendChild(ring);
        setTimeout(() => ring.remove(), 900);
      }
    });
  }
}

function handleSetWater(count) {
  const me = getMe();
  const day = ensureMemberDay(me);
  const prev = day.waterGlasses;
  day.waterGlasses = Math.max(0, Math.min(25, count));
  const goal = me.waterGoalGlasses || 8;
  if (day.waterGlasses > prev) {
    playWaterDrop(me.soundEnabled);
    const hitGoal = prev < goal && day.waterGlasses >= goal;
    postWaterToChat(me, day.waterGlasses, goal, hitGoal);
    if (hitGoal) {
      launchConfetti(0.45);
      showToast('Hydration goal reached! 💧👑');
    }
  }
  commitAndRender();
  if (day.waterGlasses > prev && currentTab === 'water') {
    requestAnimationFrame(() => {
      const layer = document.getElementById('pond-ripple-layer');
      if (layer) {
        const ring = document.createElement('div');
        ring.className = 'pond-ripple-ring';
        layer.appendChild(ring);
        setTimeout(() => ring.remove(), 900);
      }
    });
  }
}

function handleSpinBonusMission() {
  const me = getMe();
  const mission = pickRandomMission(couple.sharedMissions, couple.recentMissionIds);
  couple.recentMissionIds = [
    mission.id,
    ...(couple.recentMissionIds || []).filter((id) => id !== mission.id)
  ].slice(0, 10);
  persistCouple();
  playPillPop(me.soundEnabled);
  openMissionModal({ mode: 'bonus', mission });
}

function handleCompleteBonusMission(missionId) {
  const me = getMe();
  const day = ensureMemberDay(me);
  const found = couple.sharedMissions.find((m) => m.id === missionId) || couple.sharedMissions[0];
  day.bonusMissionsDone = (day.bonusMissionsDone || 0) + 1;
  me.completedMissionHistory.unshift({
    id: found.id,
    title: found.title,
    emoji: found.emoji,
    category: found.category,
    dateKey: getDateKey(),
    time: formatTimeNow(),
    slotLabel: 'Bonus Mission'
  });
  me.completedMissionHistory = me.completedMissionHistory.slice(0, 60);

  playMissionFanfare(me.soundEnabled);
  launchConfetti(0.4);
  closeModal();
  commitAndRender();
  showToast('Bonus mission done! +5 pts 💖');
}

function openCheerModal() {
  const me = getMe();
  const partner = getPartner(couple, me.id);
  const partnerName = partner ? partner.name : 'your partner';
  const presets = [
    {
      emoji: '🌿',
      bg: 'rgba(64, 145, 108, 0.13)',
      color: '#2D6A4F',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/></svg>',
      text: 'So proud of your consistency today'
    },
    {
      emoji: '💧',
      bg: 'rgba(29, 138, 153, 0.13)',
      color: '#1D8A99',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
      text: 'Gentle hydration check-in'
    },
    {
      emoji: '☀️',
      bg: 'rgba(233, 168, 37, 0.15)',
      color: '#B0790B',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.5"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/></svg>',
      text: 'Sending calm & good energy'
    },
    {
      emoji: '🧘',
      bg: 'rgba(64, 145, 108, 0.13)',
      color: '#2D6A4F',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><path d="M5 10l4 1 3 3 3-3 4-1"/><path d="M12 14v3l-4 4"/><path d="M12 17l4 4"/></svg>',
      text: 'Enjoy your movement today'
    },
    {
      emoji: '🔔',
      bg: 'rgba(82, 121, 111, 0.14)',
      color: '#486B62',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
      text: 'Friendly daily ritual reminder'
    }
  ];

  const presetRowsHtml = presets
    .map(
      (p) => `
      <button
        type="button"
        class="cheer-row-btn"
        data-action="send-preset-cheer"
        data-emoji="${p.emoji}"
        data-text="${esc(p.text)}"
      >
        <div class="cheer-row-lead">
          <span class="cheer-icon-circle" style="background:${p.bg};color:${p.color};">${p.icon}</span>
          <span class="cheer-row-text">${esc(p.text)}</span>
        </div>
        <span style="color:var(--ink-muted);font-size:1rem;">›</span>
      </button>
    `
    )
    .join('');

  openModal(`
    <div class="modal-header" style="margin-bottom:8px;">
      <h3 class="modal-title" style="font-family:'Fraunces',Georgia,serif;font-size:1.2rem;">Cheer for ${esc(partnerName)}</h3>
      <button class="icon-btn" data-action="close-modal" aria-label="Close">✕</button>
    </div>
    <div class="cheer-list">${presetRowsHtml}</div>
    <form class="cheer-custom-bar" id="form-custom-cheer">
      <input type="text" name="text" placeholder="Write a personal note..." maxlength="120" required />
      <button type="submit" class="chat-send-btn" aria-label="Send cheer">
        <svg class="sf-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="19" x2="12" y2="5"/>
          <polyline points="5 12 12 5 19 12"/>
        </svg>
      </button>
    </form>
  `);
}

function sendCheerMessage(emoji, text) {
  const me = getMe();
  const cleanText = String(text || '').trim();
  if (!cleanText) return;

  couple.cheers = [
    {
      id: `ch_${Date.now()}`,
      fromId: me.id,
      fromName: me.name,
      emoji: emoji || '💕',
      text: cleanText,
      timestamp: Date.now()
    },
    ...(couple.cheers || [])
  ].slice(0, 15);

  couple.missionFeed = [
    {
      id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'pill-proof',
      fromId: me.id,
      fromName: me.name,
      fromAvatar: me.avatar || '🧑',
      missionTitle: 'Cheer',
      missionEmoji: emoji || '💕',
      proofType: 'message',
      text: cleanText,
      reactions: {},
      dateKey: getDateKey(),
      time: formatTimeNow(),
      timestamp: Date.now()
    },
    ...(couple.missionFeed || [])
  ].slice(0, 30);

  playPillPop(me.soundEnabled);
  launchConfetti(0.5);
  closeModal();
  commitAndRender();
  showToast(`Sent cheer: “${cleanText}” ${emoji || '💕'}`);
}

function handleSendCheer() {
  openCheerModal();
}

function handleAddDemoPartner() {
  const me = getMe();
  if (getPartner(couple, me.id)) {
    showToast('Partner already in this couple!');
    return;
  }
  const partnerTakesPills = !me.takesPills;
  const demoPartner = createMember({
    name: partnerTakesPills ? 'Alex' : 'Sam',
    avatar: partnerTakesPills ? '🧑' : '👩',
    takesPills: partnerTakesPills,
    theme: partnerTakesPills ? 'lagoon' : 'moss'
  });
  couple.members[demoPartner.id] = demoPartner;
  session = { userId: demoPartner.id, coupleCode: couple.code };
  saveSession(session);
  closeModal();
  commitAndRender();
  showToast(`Switched to ${demoPartner.name}!`);
}

async function handleEnableNotifications() {
  const me = getMe();
  if (!('Notification' in window)) {
    showToast('Use Calendar Export (.ics) for phone alerts 📅');
    return;
  }
  if (Notification.permission === 'granted') {
    new Notification('team-healthy Test Alert', {
      body: `Hey ${me.name}! Time for your daily flow & a fun mission`
    });
    showToast('Test notification sent! 🔔');
    return;
  }
  const res = await Notification.requestPermission();
  if (res === 'granted') {
    new Notification('team-healthy Reminders Active', {
      body: `We’ll remind ${me.name} on schedule`
    });
    openSettingsModal();
    showToast('Notifications enabled! 🔔');
  } else {
    showToast('Permission blocked — try Calendar Export 📅');
  }
}

function checkPillReminders() {
  const me = getMe();
  const doses = getScheduledDoses(me);
  if (!me || !doses.length) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const todayKey = getDateKey();
  const day = ensureMemberDay(me, todayKey);
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  for (const dose of doses) {
    if (day.doses?.[dose.doseKey]?.taken) continue;
    const slotKey = `${todayKey}_${dose.doseKey}`;
    if (me.notifiedSlots[slotKey]) continue;

    if (nowMins >= dose.sortMins && nowMins <= dose.sortMins + 15) {
      me.notifiedSlots[slotKey] = true;
      persistCouple();
      new Notification(`${dose.emoji} Time for ${dose.pillName}!`, {
        body: `Hey ${me.name}, take your ${dose.pillName}, snap a quick photo & unlock your mission in team-healthy!`
      });
    }
  }
}

/* ---------- GLOBAL EVENTS ---------- */

document.addEventListener('click', async (e) => {
  const tabBtn = e.target.closest('.tab-item');
  if (tabBtn) {
    currentTab = tabBtn.dataset.tab;
    renderApp();
    mainEl.scrollTop = 0;
    return;
  }

  if (e.target === modalBackdrop) {
    closeModal();
    return;
  }

  // Onboarding pickers
  const obAvatar = e.target.closest('[data-onboard-avatar]');
  if (obAvatar) {
    const savedName = document.getElementById('onboard-name')?.value || '';
    onboardingState.avatar = obAvatar.dataset.onboardAvatar;
    renderOnboarding();
    const el = document.getElementById('onboard-name');
    if (el) el.value = savedName;
    const leftEl = document.getElementById('shared-initial-left');
    if (leftEl) leftEl.textContent = savedName.trim()[0]?.toUpperCase() || 'Y';
    return;
  }

  const obFocus = e.target.closest('[data-onboard-focus]');
  if (obFocus) {
    const savedName = document.getElementById('onboard-name')?.value || '';
    const kind = obFocus.dataset.onboardFocus;
    if (kind === 'pills') {
      if (onboardingState.takesPills && !onboardingState.trackWellness) {
        showToast('Keep at least one focus selected');
        return;
      }
      onboardingState.takesPills = !onboardingState.takesPills;
    } else if (kind === 'wellness') {
      if (onboardingState.trackWellness && !onboardingState.takesPills) {
        showToast('Keep at least one focus selected');
        return;
      }
      onboardingState.trackWellness = !onboardingState.trackWellness;
    }
    renderOnboarding();
    const el = document.getElementById('onboard-name');
    if (el) el.value = savedName;
    const leftEl = document.getElementById('shared-initial-left');
    if (leftEl) leftEl.textContent = savedName.trim()[0]?.toUpperCase() || 'Y';
    return;
  }

  const obMode = e.target.closest('[data-onboard-mode]');
  if (obMode) {
    const savedName = document.getElementById('onboard-name')?.value || '';
    onboardingState.mode = obMode.dataset.onboardMode;
    renderOnboarding();
    const el = document.getElementById('onboard-name');
    if (el) el.value = savedName;
    const leftEl = document.getElementById('shared-initial-left');
    if (leftEl) leftEl.textContent = savedName.trim()[0]?.toUpperCase() || 'Y';
    return;
  }

  // Add Pill modal chip pickers
  const pillTypePick = e.target.closest('[data-pill-type-pick]');
  if (pillTypePick) {
    const form = document.getElementById('form-add-pill');
    const savedName = form?.querySelector('[name="name"]')?.value || '';
    const savedDose = form?.querySelector('[name="dosage"]')?.value || '';
    const ret = form?.dataset.returnSettings === '1';
    pillDraftState.type = pillTypePick.dataset.pillTypePick;
    openAddPillModal(ret);
    const nf = document.getElementById('form-add-pill');
    if (nf) {
      nf.querySelector('[name="name"]').value = savedName;
      nf.querySelector('[name="dosage"]').value = savedDose;
    }
    return;
  }

  const pillFreqPick = e.target.closest('[data-pill-freq]');
  if (pillFreqPick) {
    const form = document.getElementById('form-add-pill');
    const savedName = form?.querySelector('[name="name"]')?.value || '';
    const savedDose = form?.querySelector('[name="dosage"]')?.value || '';
    const ret = form?.dataset.returnSettings === '1';
    pillDraftState.freq = Number(pillFreqPick.dataset.pillFreq) || 1;
    openAddPillModal(ret);
    const nf = document.getElementById('form-add-pill');
    if (nf) {
      nf.querySelector('[name="name"]').value = savedName;
      nf.querySelector('[name="dosage"]').value = savedDose;
    }
    return;
  }

  // Modal chip selectors
  const sportChip = e.target.closest('[data-sport-pick]');
  if (sportChip) {
    document.querySelectorAll('#sport-type-chips .chip').forEach((c) => c.classList.remove('selected'));
    sportChip.classList.add('selected');
    const inp = document.getElementById('sport-type-input');
    if (inp) inp.value = sportChip.dataset.sportPick;
    return;
  }

  const minChip = e.target.closest('[data-min-pick]');
  if (minChip) {
    document.querySelectorAll('#sport-min-chips .chip').forEach((c) => c.classList.remove('selected'));
    minChip.classList.add('selected');
    const inp = document.getElementById('sport-min-input');
    if (inp) inp.value = minChip.dataset.minPick;
    return;
  }

  const emojiChip = e.target.closest('[data-emoji-pick]');
  if (emojiChip) {
    document.querySelectorAll('#mission-emoji-chips .chip').forEach((c) => c.classList.remove('selected'));
    emojiChip.classList.add('selected');
    const inp = document.getElementById('mission-emoji-input');
    if (inp) inp.value = emojiChip.dataset.emojiPick;
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;

  switch (action) {
    case 'open-breath-flow':
      openBreathFlowModal();
      break;
    case 'start-yoga-flow':
      openYogaFlowModal(actionEl.dataset.seq || 'neck');
      break;
    case 'take-pill':
      handleTakePill(actionEl.dataset.dose);
      break;
    case 'confirm-take-pill-with-photo':
      if (!pillTakeDraft) break;
      if (!pillTakeDraft.photoDataUrl) {
        document.getElementById('pill-proof-photo-input')?.click();
        showToast('Snap or pick a photo first');
        break;
      }
      finalizeTakePillGroup(pillTakeDraft.doseKeys || [pillTakeDraft.doseKey], pillTakeDraft.photoDataUrl);
      break;
    case 'confirm-take-pill-skip-photo':
      if (!pillTakeDraft) break;
      finalizeTakePillGroup(pillTakeDraft.doseKeys || [pillTakeDraft.doseKey], null);
      break;
    case 'snooze-dose-group': {
      const keys = String(actionEl.dataset.doses || '').split(',').filter(Boolean);
      const until = Date.now() + 15 * 60 * 1000;
      keys.forEach((k) => { snoozedDoses[k] = until; });
      renderApp();
      showToast('Snoozed for 15 minutes');
      break;
    }
    case 'snooze-dose': {
      const dk = actionEl.dataset.dose;
      snoozedDoses[dk] = Date.now() + 15 * 60 * 1000;
      renderApp();
      showToast('Reminder snoozed for 15 minutes ⏰');
      break;
    }
    case 'view-or-undo-pill': {
      const doseKey = actionEl.dataset.dose;
      const day = ensureMemberDay(getMe());
      const rec = day.doses?.[doseKey];
      if (rec?.mission) openMissionModal({ mode: 'pill', doseKey, mission: rec.mission });
      break;
    }
    case 'submit-mission-proof':
      handleSubmitMissionProof();
      break;
    case 'switch-proof-tab': {
      if (!missionDraft) break;
      const captionEl = document.getElementById('mission-caption-input');
      if (captionEl) missionDraft.text = captionEl.value.trim();
      openMissionModal({
        mode: missionDraft.mode,
        doseKey: missionDraft.doseKey,
        mission: missionDraft.mission,
        initialTab: actionEl.dataset.proofTab
      });
      break;
    }
    case 'toggle-voice-record':
      handleToggleVoiceRecord();
      break;
    case 'start-mini-game':
      handleStartMiniGame();
      break;
    case 'react-feed':
      expandedReactFeedId = null;
      handleReactFeed(actionEl.dataset.feedId, actionEl.dataset.emoji);
      break;
    case 'toggle-react-picker':
      expandedReactFeedId =
        expandedReactFeedId === actionEl.dataset.feedId ? null : actionEl.dataset.feedId;
      renderApp();
      break;
    case 'open-mission-stash':
      openMissionStashModal();
      break;
    case 'open-chat-voice': {
      const voiceMission = {
        id: `voice_chat_${Date.now()}`,
        title: 'Quick Voice Note',
        text: 'Record a voice message straight into your Couple Chat 🎙️',
        emoji: '🎙️',
        category: 'sweet',
        actionType: 'voice'
      };
      openMissionModal({ mode: 'bonus', mission: voiceMission, initialTab: 'voice' });
      break;
    }
    case 'play-game-challenge': {
      const gameMission =
        couple.sharedMissions.find((m) => m.actionType === 'game') || {
          id: 'game_bonus',
          title: 'Heart Catch Challenge!',
          text: 'Beat your partner’s high score in 12 seconds! 🎮💖',
          emoji: '🎮',
          category: 'silly',
          actionType: 'game'
        };
      openMissionModal({ mode: 'bonus', mission: gameMission, initialTab: 'game' });
      break;
    }
    case 'zoom-photo':
      openModal(`
        <div class="modal-header">
          <h3 class="modal-title">📸 Mission Photo</h3>
          <button class="icon-btn" data-action="close-modal">✕</button>
        </div>
        <img src="${actionEl.dataset.src}" alt="Mission photo" style="width:100%;border-radius:16px;display:block;" />
      `);
      break;
    case 'complete-pill-mission':
      handleCompletePillMission(actionEl.dataset.dose, false);
      break;
    case 'complete-pill-mission-modal':
      handleCompletePillMission(actionEl.dataset.dose, true);
      break;
    case 'reroll-pill-mission':
      handleRerollPillMission(actionEl.dataset.dose, false);
      break;
    case 'reroll-pill-mission-modal':
      handleRerollPillMission(actionEl.dataset.dose, true);
      break;
    case 'undo-pill':
      handleUndoPill(actionEl.dataset.dose);
      break;
    case 'open-add-pill':
      pillDraftState = { type: 'vitamin', freq: 1 };
      openAddPillModal(false);
      break;
    case 'open-add-pill-from-settings':
      pillDraftState = { type: 'vitamin', freq: 1 };
      openAddPillModal(true);
      break;
    case 'open-settings':
      openSettingsModal();
      break;
    case 'delete-pill-item': {
      const me = getMe();
      const id = actionEl.dataset.pillId;
      me.pillsConfig = (me.pillsConfig || []).filter((p) => p.id !== id);
      if (me.pillsConfig.length === 0) me.takesPills = false;
      commitAndRender();
      openSettingsModal();
      showToast('Pill removed from schedule');
      break;
    }
    case 'pick-theme': {
      const me = getMe();
      me.theme = actionEl.dataset.theme;
      applyTheme(me.theme);
      commitAndRender();
      openSettingsModal();
      break;
    }
    case 'add-water':
      handleAddWater(Number(actionEl.dataset.amount) || 1);
      break;
    case 'set-water-glasses':
      handleSetWater(Number(actionEl.dataset.count) || 0);
      break;
    case 'switch-tab':
      currentTab = actionEl.dataset.tab;
      renderApp();
      mainEl.scrollTop = 0;
      break;
    case 'open-score-breakdown':
      openScoreBreakdownModal();
      break;
    case 'open-log-sport':
      openLogSportModal(actionEl.dataset.sport || 'walk');
      break;
    case 'delete-workout': {
      const me = getMe();
      me.workouts = me.workouts.filter((w) => w.id !== actionEl.dataset.id);
      commitAndRender();
      showToast('Workout removed');
      break;
    }
    case 'spin-bonus-mission':
      handleSpinBonusMission();
      break;
    case 'complete-bonus-mission':
      handleCompleteBonusMission(actionEl.dataset.missionId);
      break;
    case 'open-add-mission':
      openAddMissionModal();
      break;
    case 'delete-mission':
      couple.sharedMissions = couple.sharedMissions.filter((m) => m.id !== actionEl.dataset.id);
      commitAndRender();
      showToast('Custom mission deleted');
      break;
    case 'send-cheer':
      handleSendCheer();
      break;
    case 'send-preset-cheer':
      sendCheerMessage(actionEl.dataset.emoji, actionEl.dataset.text);
      break;
    case 'open-couple-modal':
      openCoupleModal();
      break;
    case 'open-firebase-setup':
      openFirebaseSetupModal();
      break;
    case 'clear-firebase-config':
      saveFirebaseConfig(null);
      syncStatus = 'local';
      closeModal();
      await 

startSessionSync();
      showToast('Switched to Local Preview Mode');
      break;
    case 'copy-code':
      navigator.clipboard?.writeText(couple.code).catch(() => {});
      showToast(`Couple Code ${couple.code} copied! 📋`);
      break;
    case 'copy-invite': {
      const link = `${window.location.origin}${window.location.pathname}?couple=${couple.code}`;
      navigator.clipboard?.writeText(link).catch(() => {});
      showToast('Invite link copied! Send it to your partner 💌');
      break;
    }
    case 'add-demo-partner':
      handleAddDemoPartner();
      break;
    case 'switch-profile': {
      const uid = actionEl.dataset.userId;
      if (couple.members?.[uid]) {
        session = { userId: uid, coupleCode: couple.code };
        saveSession(session);
        closeModal();
        renderApp();
        showToast(`Switched to ${couple.members[uid].name}!`);
      }
      break;
    }
    case 'enable-notifications':
      handleEnableNotifications();
      break;
    case 'download-calendar': {
      const ok = downloadPillCalendar(getMe());
      showToast(ok ? 'Calendar file downloaded! Open it on your phone 📅' : 'Add at least 1 pill first');
      break;
    }
    case 'leave-session':
      stopCoupleSubscription();
      session = null;
      couple = null;
      saveSession(null);
      closeModal();
      renderApp();
      showToast('Signed out — create or join a couple anytime');
      break;
    case 'close-modal':
      closeModal();
      break;
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'onboard-name') {
    const ch = e.target.value.trim()[0];
    const leftEl = document.getElementById('shared-initial-left');
    if (leftEl) leftEl.textContent = ch ? ch.toUpperCase() : 'Y';
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'pill-proof-photo-input' && e.target.files?.[0] && pillTakeDraft) {
    try {
      const dataUrl = await compressImageFile(e.target.files[0]);
      pillTakeDraft.photoDataUrl = dataUrl;
      openTakePillModal(pillTakeDraft.doseKey);
      showToast('Pill photo ready! Tap Confirm to unlock your mission 📸');
    } catch {
      showToast('Could not read that photo — try again');
    }
    return;
  }

  if (e.target.id === 'chat-photo-input' && e.target.files?.[0]) {
    try {
      const me = getMe();
      const dataUrl = await compressImageFile(e.target.files[0]);
      couple.missionFeed = [
        {
          id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'chat',
          fromId: me.id,
          fromName: me.name,
          fromAvatar: me.avatar || '🧑',
          proofType: 'photo',
          photoDataUrl: dataUrl,
          text: '',
          reactions: {},
          dateKey: getDateKey(),
          time: formatTimeNow(),
          timestamp: Date.now()
        },
        ...(couple.missionFeed || [])
      ].slice(0, 30);
      playPillPop(me.soundEnabled);
      commitAndRender();
      showToast('Photo sent in chat! 📸');
    } catch {
      showToast('Could not send that photo');
    }
    return;
  }

  if (e.target.id === 'mission-photo-input' && e.target.files?.[0] && missionDraft) {
    try {
      const captionEl = document.getElementById('mission-caption-input');
      if (captionEl) missionDraft.text = captionEl.value.trim();
      const dataUrl = await compressImageFile(e.target.files[0]);
      missionDraft.photoDataUrl = dataUrl;
      openMissionModal({
        mode: missionDraft.mode,
        doseKey: missionDraft.doseKey,
        mission: missionDraft.mission,
        initialTab: 'photo'
      });
      showToast('Photo attached! 📸');
    } catch {
      showToast('Could not process that image — try another photo');
    }
    return;
  }

  const toggleMission = e.target.closest('[data-action="toggle-mission"]');
  if (toggleMission && couple) {
    const found = couple.sharedMissions.find((m) => m.id === toggleMission.dataset.id);
    if (found) {
      found.enabled = toggleMission.checked;
      commitAndRender();
    }
    return;
  }

  const togglePills = e.target.closest('[data-action="toggle-takes-pills"]');
  if (togglePills && couple) {
    const me = getMe();
    me.takesPills = togglePills.checked;
    if (me.takesPills && (!me.pillsConfig || me.pillsConfig.length === 0)) {
      me.pillsConfig = [createPillItem()];
    }
    commitAndRender();
    openSettingsModal();
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'form-custom-cheer') {
    e.preventDefault();
    const fd = new FormData(e.target);
    sendCheerMessage('🌿', String(fd.get('text') || ''));
    return;
  }

  if (e.target.id === 'form-chat-send') {
    e.preventDefault();
    const me = getMe();
    const fd = new FormData(e.target);
    const text = String(fd.get('message') || '').trim();
    if (!text) return;

    couple.missionFeed = [
      {
        id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'chat',
        fromId: me.id,
        fromName: me.name,
        fromAvatar: me.avatar || '🧑',
        proofType: 'message',
        text,
        reactions: {},
        dateKey: getDateKey(),
        time: formatTimeNow(),
        timestamp: Date.now()
      },
      ...(couple.missionFeed || [])
    ].slice(0, 30);

    playPillPop(me.soundEnabled);
    commitAndRender();
    return;
  }

  if (e.target.id === 'form-onboarding') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim() || 'Me';
    const member = createMember({
      name,
      avatar: onboardingState.avatar,
      takesPills: onboardingState.takesPills
    });

    if (onboardingState.mode === 'join') {
      const code = normalizeCoupleCode(fd.get('joinCode'));
      if (code.length < 4) {
        showToast('Please enter a valid Couple Code');
        return;
      }
      const existing = await fetchCoupleRoom(code);
      if (!existing) {
        showToast('Couple Code not found! Check the code or Firebase sync.');
        return;
      }
      couple = normalizeCoupleDoc(existing);
      couple.members[member.id] = member;
      session = { userId: member.id, coupleCode: code };
      saveSession(session);
      await persistCouple();
      await 

startSessionSync();
      launchConfetti(0.5);
      showToast(`Joined couple ${code}! 💕`);
    } else {
      const code = generateCoupleCode();
      couple = createCoupleDoc(code, member);
      session = { userId: member.id, coupleCode: code };
      saveSession(session);
      await persistCouple();
      await 

startSessionSync();
      launchConfetti(0.5);
      showToast(`Couple Code ${code} created! 🎉`);
    }
    return;
  }

  if (e.target.id === 'form-add-pill') {
    e.preventDefault();
    const me = getMe();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim() || 'Vitamin';
    const dosage = String(fd.get('dosage') || '').trim();
    const type = String(fd.get('type') || 'vitamin');
    const freq = Math.max(1, Math.min(3, Number(fd.get('freq')) || 1));
    const times = [];
    for (let i = 0; i < freq; i++) {
      times.push(String(fd.get(`time_${i}`) || '09:00'));
    }

    if (!Array.isArray(me.pillsConfig)) me.pillsConfig = [];
    me.pillsConfig.push(createPillItem({ name, type, dosage, times }));
    me.takesPills = true;

    const returnToSettings = e.target.dataset.returnSettings === '1';
    playPillPop(me.soundEnabled);
    commitAndRender();
    if (returnToSettings) openSettingsModal();
    else closeModal();
    showToast(`Added ${name} (${freq}×/day) 💊`);
    return;
  }

  if (e.target.id === 'form-firebase-config') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const raw = String(fd.get('configJson') || '').trim();
    try {
      const cleaned = raw
        .replace(/^const\s+\w+\s*=\s*/i, '')
        .replace(/;\s*$/, '')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
        .replace(/'/g, '"');
      const parsed = JSON.parse(cleaned);
      if (!parsed.apiKey || !parsed.projectId) {
        showToast('Config must include apiKey and projectId');
        return;
      }
      saveFirebaseConfig(parsed);
      closeModal();
      if (couple && session) {
        await persistCouple();
        await 

startSessionSync();
      } else {
        renderApp();
      }
      showToast('Firebase connected! Live sync enabled 🟢');
    } catch {
      showToast('Could not read JSON — paste the firebaseConfig { ... } block');
    }
    return;
  }

  if (e.target.id === 'form-log-sport') {
    e.preventDefault();
    const me = getMe();
    const fd = new FormData(e.target);
    const type = String(fd.get('type') || 'walk');
    const minutes = Math.max(5, Math.min(300, Number(fd.get('minutes')) || 30));
    const dateKey = String(fd.get('dateKey') || getDateKey());
    const note = String(fd.get('note') || '').trim();

    me.workouts.push({
      id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateKey,
      type,
      minutes,
      note,
      timestamp: Date.now()
    });

    const sp = SPORTS.find((s) => s.id === type) || SPORTS[0];
    const weekSummary = getWeeklySportSummary(me);
    const sportGoal = Math.max(1, me.weeklySportGoal || 4);
    couple.missionFeed = [
      {
        id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'sport-log',
        fromId: me.id,
        fromName: me.name,
        fromAvatar: me.avatar || '🧑',
        missionTitle: `${sp.label} · ${minutes} min`,
        missionEmoji: sp.emoji,
        proofType: 'message',
        text: `${note ? `${note} · ` : ''}${weekSummary.totalSessions}/${sportGoal} workouts this week 💪`,
        reactions: {},
        dateKey,
        time: formatTimeNow(),
        timestamp: Date.now()
      },
      ...(couple.missionFeed || [])
    ].slice(0, 35);

    playSportChime(me.soundEnabled);
    launchConfetti(0.5);
    closeModal();
    commitAndRender();
    showToast(`${sp.emoji} ${sp.label} (${minutes}m) logged! 💪`);
    return;
  }

  if (e.target.id === 'form-add-mission') {
    e.preventDefault();
    const me = getMe();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const text = String(fd.get('text') || '').trim();
    const category = String(fd.get('category') || 'sweet');
    const actionType = String(fd.get('actionType') || 'message');
    const emoji = String(fd.get('emoji') || '💌');
    if (!title || !text) return;

    couple.sharedMissions.unshift({
      id: `custom_${Date.now()}`,
      title,
      text,
      category,
      actionType,
      emoji,
      enabled: true,
      custom: true
    });

    playPillPop(me.soundEnabled);
    closeModal();
    commitAndRender();
    showToast('Added to Shared Mission Stash! 💌');
    return;
  }

  if (e.target.id === 'form-settings') {
    e.preventDefault();
    const me = getMe();
    const fd = new FormData(e.target);
    me.name = String(fd.get('name') || 'Me').trim() || 'Me';
    me.avatar = String(fd.get('avatar') || me.avatar);
    me.takesPills = fd.get('takesPills') === 'on' && (me.pillsConfig?.length || 0) > 0;
    if (me.takesPills) {
      me.requirePillPhoto = fd.get('requirePillPhoto') === 'on';
    }
    me.missionVibe = String(fd.get('missionVibe') || 'all');
    me.waterGoalGlasses = Math.max(3, Math.min(20, Number(fd.get('waterGoalGlasses')) || 8));
    me.glassMl = Number(fd.get('glassMl')) || 250;
    me.waterUnit = String(fd.get('waterUnit') || 'ml');
    me.weeklySportGoal = Math.max(1, Math.min(14, Number(fd.get('weeklySportGoal')) || 4));
    me.soundEnabled = fd.get('soundEnabled') === 'on';

    closeModal();
    commitAndRender();
    showToast('Settings saved! ✨');
  }
});

document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
document.getElementById('btn-open-couple').addEventListener('click', openCoupleModal);
document.getElementById('btn-streak-info').addEventListener('click', openScoreBreakdownModal);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

/* ---------- SLIDE-TO-CHECK-IN INTERACTION ---------- */
let activeSlider = null;

document.addEventListener('pointerdown', (e) => {
  const track = e.target.closest('.slide-track');
  if (!track) return;
  const rect = track.getBoundingClientRect();
  const handle = track.querySelector('.slide-handle');
  const fill = track.querySelector('.slide-fill');
  const label = track.querySelector('.slide-label');
  const maxX = Math.max(10, rect.width - 48);

  track.classList.remove('snapping');
  track.setPointerCapture?.(e.pointerId);
  activeSlider = {
    track,
    handle,
    fill,
    label,
    startX: e.clientX,
    maxX,
    currentX: 0,
    moved: false,
    doseKeys: track.dataset.slideDoses || ''
  };
});

document.addEventListener('pointermove', (e) => {
  if (!activeSlider) return;
  const dx = e.clientX - activeSlider.startX;
  const x = Math.max(0, Math.min(activeSlider.maxX, dx));
  if (Math.abs(dx) > 4) activeSlider.moved = true;
  activeSlider.currentX = x;
  if (activeSlider.handle) activeSlider.handle.style.transform = `translateX(${x}px)`;
  if (activeSlider.fill) activeSlider.fill.style.width = `${x + 48}px`;
  if (activeSlider.label) activeSlider.label.style.opacity = String(Math.max(0.15, 1 - x / (activeSlider.maxX * 0.7)));
});

function finishSlide() {
  if (!activeSlider) return;
  const { track, handle, fill, label, currentX, maxX, moved, doseKeys } = activeSlider;
  activeSlider = null;

  if (currentX >= maxX * 0.72) {
    track.classList.add('snapping');
    if (handle) handle.style.transform = `translateX(${maxX}px)`;
    if (fill) fill.style.width = `${maxX + 48}px`;
    if (label) label.style.opacity = '0';
    setTimeout(() => handleTakePillGroup(doseKeys), 120);
  } else {
    track.classList.add('snapping');
    if (handle) handle.style.transform = 'translateX(0px)';
    if (fill) fill.style.width = '48px';
    if (label) label.style.opacity = '1';
    if (!moved) {
      // Gentle hint on short tap
      showToast('Slide right to log & snap photo →');
    }
  }
}

document.addEventListener('pointerup', finishSlide);
document.addEventListener('pointercancel', finishSlide);

startSessionSync();
setInterval(() => {
  checkPillReminders();
  if (session && couple && currentTab === 'today') {
    const me = getMe();
    if (me) renderTodayTab(me);
  }
}, 60000);
