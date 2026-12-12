import { DEFAULT_MISSIONS, pickRandomMission } from './missions.js';

const SESSION_KEY = 'pillpop_session_v2';

export const PILL_TYPES = [
  { id: 'prescription', label: 'Prescription', emoji: '💊', color: '#FF6B8B', bg: '#FFF0F4' },
  { id: 'vitamin', label: 'Vitamin', emoji: '☀️', color: '#F59E0B', bg: '#FFF8E1' },
  { id: 'supplement', label: 'Supplement', emoji: '🌿', color: '#2EC4B6', bg: '#E8FAF8' },
  { id: 'gummy', label: 'Gummy', emoji: '🍬', color: '#9B72FF', bg: '#F3EEFF' },
  { id: 'drops', label: 'Drops / Liquid', emoji: '💧', color: '#38BDF8', bg: '#EAF7FE' },
  { id: 'other', label: 'Other', emoji: '✨', color: '#FB7185', bg: '#FFF1F2' }
];

export const SPORTS = [
  { id: 'walk', label: 'Walk', emoji: '🚶', color: '#2EC4B6', bg: '#E6F9F6' },
  { id: 'gym', label: 'Gym', emoji: '🏋️', color: '#FF6B8B', bg: '#FFEBF0' },
  { id: 'yoga', label: 'Yoga', emoji: '🧘', color: '#9B72FF', bg: '#F2ECFF' },
  { id: 'pilates', label: 'Pilates', emoji: '🤸', color: '#F59E0B', bg: '#FFF6E0' },
  { id: 'run', label: 'Run', emoji: '🏃', color: '#FB7185', bg: '#FFF1F2' },
  { id: 'cycle', label: 'Cycle', emoji: '🚴', color: '#0EA5E9', bg: '#E8F7FE' },
  { id: 'swim', label: 'Swim', emoji: '🏊', color: '#06B6D4', bg: '#ECFEFF' },
  { id: 'other', label: 'Other', emoji: '⚡', color: '#8B5CF6', bg: '#F5F3FF' }
];

export const THEMES = [
  { id: 'moss', label: 'Moss', primary: '#2D6A4F', mid: '#40916C', dark: '#1B4332', soft: 'rgba(64, 145, 108, 0.14)', glow: 'rgba(82, 183, 136, 0.34)' },
  { id: 'sage', label: 'Sage', primary: '#486B62', mid: '#6B9080', dark: '#2F4842', soft: 'rgba(107, 144, 128, 0.16)', glow: 'rgba(107, 144, 128, 0.32)' },
  { id: 'matcha', label: 'Matcha', primary: '#4F772D', mid: '#709F43', dark: '#31572C', soft: 'rgba(112, 159, 67, 0.15)', glow: 'rgba(112, 159, 67, 0.32)' },
  { id: 'lagoon', label: 'Lagoon', primary: '#1D7874', mid: '#38A3A5', dark: '#114B49', soft: 'rgba(56, 163, 165, 0.15)', glow: 'rgba(56, 163, 165, 0.32)' }
];

export const AVATARS = ['👩', '🧑', '👨', '🐻', '🐰', '🌸', '⚡', '🦊', '🐱', '🐼', '🦋', '🌟'];

export const RANKS = [
  { level: 1, minXp: 0, title: 'Wellness Rookie', emoji: '🌱' },
  { level: 2, minXp: 150, title: 'Hydration Hero', emoji: '💧' },
  { level: 3, minXp: 350, title: 'Mission Charmer', emoji: '💌' },
  { level: 4, minXp: 650, title: 'Health Champ', emoji: '🏆' },
  { level: 5, minXp: 1050, title: 'Power Partner', emoji: '🦸' },
  { level: 6, minXp: 1600, title: 'Wellness Legend', emoji: '👑' }
];

export function getDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekDates(referenceDate = new Date()) {
  const d = new Date(referenceDate);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMon);

  const days = [];
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    days.push({
      key: getDateKey(cur),
      label: labels[i],
      dayNum: cur.getDate(),
      isToday: getDateKey(cur) === getDateKey(new Date())
    });
  }
  return days;
}

export function getLast7Days() {
  const days = [];
  const shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    days.push({
      key: getDateKey(d),
      label: shortDays[d.getDay()],
      dayNum: d.getDate(),
      isToday: i === 0
    });
  }
  return days;
}

export function createPillItem({
  id,
  name = 'Daily Pill',
  type = 'prescription',
  dosage = '1 pill',
  times = ['09:00', '21:00']
} = {}) {
  const cleanTimes = Array.isArray(times) && times.length ? times : ['09:00'];
  return {
    id: id || `pill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    type,
    dosage,
    times: cleanTimes
  };
}

export function createEmptyDay() {
  return {
    doses: {}, // { [doseKey]: { taken: true, time: '09:12 AM', mission: {...}, missionDone: false, pillName, pillType } }
    waterGlasses: 0,
    bonusMissionsDone: 0
  };
}

export function createMember({
  id,
  name,
  avatar = '🧑',
  takesPills = true,
  pillsConfig = null,
  theme = 'moss'
}) {
  const defaultPills = takesPills
    ? pillsConfig || [
        createPillItem({
          id: 'pill_default',
          name: 'Daily Pill',
          type: 'prescription',
          dosage: '1 pill',
          times: ['09:00', '21:00']
        })
      ]
    : [];

  return {
    id: id || `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name || 'Me',
    avatar,
    theme,
    takesPills: Boolean(takesPills && defaultPills.length > 0),
    pillsConfig: defaultPills,
    requirePillPhoto: true,
    missionVibe: 'all', // 'all' | 'sweet' | 'silly' | 'flirty' | 'cozy'
    waterGoalGlasses: 8,
    glassMl: 250,
    waterUnit: 'ml', // 'ml' | 'oz'
    weeklySportGoal: 4,
    soundEnabled: true,
    days: {},
    workouts: [],
    completedMissionHistory: [],
    notifiedSlots: {},
    lastActiveAt: Date.now()
  };
}

export function createCoupleDoc(code, firstMember) {
  return {
    code,
    members: {
      [firstMember.id]: firstMember
    },
    sharedMissions: DEFAULT_MISSIONS.map((m) => ({ ...m, enabled: true, custom: false })),
    recentMissionIds: [],
    missionFeed: [], // { id, fromId, fromName, fromAvatar, missionTitle, missionEmoji, slotLabel, proofType, text, photoDataUrl, audioDataUrl, audioDuration, gameScore, reactions, dateKey, time, timestamp }
    cheers: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

// Migrate legacy morning/evening pills format seamlessly to flexible pillsConfig + doses map
function migrateMember(m) {
  if (!m.days) m.days = {};
  if (!Array.isArray(m.workouts)) m.workouts = [];
  if (!Array.isArray(m.completedMissionHistory)) m.completedMissionHistory = [];
  if (!m.notifiedSlots) m.notifiedSlots = {};
  if (typeof m.waterGoalGlasses !== 'number') m.waterGoalGlasses = 8;
  if (typeof m.glassMl !== 'number') m.glassMl = 250;
  if (!m.waterUnit) m.waterUnit = 'ml';
  if (typeof m.weeklySportGoal !== 'number') m.weeklySportGoal = 4;
  if (typeof m.soundEnabled !== 'boolean') m.soundEnabled = true;
  if (!m.theme || ['blue', 'coral', 'mint', 'lavender', 'sunset'].includes(m.theme)) m.theme = 'moss';
  if (!m.missionVibe) m.missionVibe = 'all';
  if (typeof m.requirePillPhoto !== 'boolean') m.requirePillPhoto = true;

  if (!Array.isArray(m.pillsConfig)) {
    if (m.takesPills) {
      m.pillsConfig = [
        createPillItem({
          id: 'pill_default',
          name: m.pillName || 'Daily Pill',
          type: 'prescription',
          dosage: '1 pill',
          times: [m.morningTime || '09:00', m.eveningTime || '21:00']
        })
      ];
    } else {
      m.pillsConfig = [];
    }
  }

  // Migrate legacy day.pills.morning/evening into day.doses
  const firstPillId = m.pillsConfig[0]?.id || 'pill_default';
  const legacyCats = new Set(['sweet', 'silly', 'flirty', 'cozy']);
  for (const dk of Object.keys(m.days)) {
    const day = m.days[dk];
    if (!day.doses) day.doses = {};
    if (day.pills) {
      if (day.pills.morning?.taken && !day.doses[`${firstPillId}_0`]) {
        day.doses[`${firstPillId}_0`] = {
          ...day.pills.morning,
          pillName: m.pillsConfig[0]?.name || 'Daily Pill',
          pillType: m.pillsConfig[0]?.type || 'prescription'
        };
      }
      if (day.pills.evening?.taken && !day.doses[`${firstPillId}_1`]) {
        day.doses[`${firstPillId}_1`] = {
          ...day.pills.evening,
          pillName: m.pillsConfig[0]?.name || 'Daily Pill',
          pillType: m.pillsConfig[0]?.type || 'prescription'
        };
      }
    }
    // Auto-upgrade any unfinished legacy prompt (e.g. "Doctor's Orders Smile") to a fresh Moment
    for (const doseKey of Object.keys(day.doses)) {
      const rec = day.doses[doseKey];
      if (rec?.mission && !rec.missionDone && legacyCats.has(rec.mission.category)) {
        const fresh = DEFAULT_MISSIONS[Math.floor(Math.random() * DEFAULT_MISSIONS.length)];
        rec.mission = {
          id: fresh.id,
          title: fresh.title,
          text: fresh.text,
          emoji: fresh.emoji,
          category: fresh.category,
          actionType: fresh.actionType || 'message'
        };
      }
    }
  }

  m.takesPills = Boolean(m.takesPills && m.pillsConfig.length > 0);
  return m;
}

export function normalizeCoupleDoc(doc) {
  if (!doc) return null;
  const members = doc.members || {};
  for (const id of Object.keys(members)) {
    migrateMember(members[id]);
  }
  // Migrate legacy missions (sweet/silly/flirty/cozy) to the new team-healthy Moments catalog while keeping custom entries
  const hasLegacyDefaults =
    Array.isArray(doc.sharedMissions) &&
    doc.sharedMissions.some((m) => !m.custom && ['sweet', 'silly', 'flirty', 'cozy'].includes(m.category));
  const customOnly = Array.isArray(doc.sharedMissions)
    ? doc.sharedMissions.filter((m) => m.custom)
    : [];
  const freshMissions = [
    ...customOnly,
    ...DEFAULT_MISSIONS.map((m) => ({ ...m, enabled: true, custom: false }))
  ];

  return {
    ...doc,
    members,
    sharedMissions:
      Array.isArray(doc.sharedMissions) && doc.sharedMissions.length && !hasLegacyDefaults
        ? doc.sharedMissions
        : freshMissions,
    recentMissionIds: Array.isArray(doc.recentMissionIds) ? doc.recentMissionIds : [],
    missionFeed: Array.isArray(doc.missionFeed) ? doc.missionFeed : [],
    cheers: Array.isArray(doc.cheers) ? doc.cheers : []
  };
}

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.userId && parsed.coupleCode) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getPartner(couple, myUserId) {
  if (!couple || !couple.members) return null;
  const ids = Object.keys(couple.members).filter((id) => id !== myUserId);
  return ids.length ? couple.members[ids[0]] : null;
}

export function ensureMemberDay(member, dateKey = getDateKey()) {
  if (!member.days) member.days = {};
  if (!member.days[dateKey]) {
    member.days[dateKey] = createEmptyDay();
  }
  const day = member.days[dateKey];
  if (!day.doses) day.doses = {};
  if (typeof day.waterGlasses !== 'number') day.waterGlasses = 0;
  if (typeof day.bonusMissionsDone !== 'number') day.bonusMissionsDone = 0;
  return day;
}

// Flatten a member's pillsConfig into chronologically sorted scheduled doses for today
export function getScheduledDoses(member) {
  if (!member || !member.takesPills || !Array.isArray(member.pillsConfig)) return [];
  const list = [];
  for (const pill of member.pillsConfig) {
    const typeInfo = PILL_TYPES.find((t) => t.id === pill.type) || PILL_TYPES[0];
    const times = Array.isArray(pill.times) && pill.times.length ? pill.times : ['09:00'];
    times.forEach((timeStr, idx) => {
      list.push({
        doseKey: `${pill.id}_${idx}`,
        pillId: pill.id,
        pillName: pill.name,
        pillType: pill.type,
        dosage: pill.dosage || '',
        emoji: typeInfo.emoji,
        typeLabel: typeInfo.label,
        color: typeInfo.color,
        bg: typeInfo.bg,
        scheduledTime: timeStr,
        sortMins: parseTimeToMinutes(timeStr)
      });
    });
  }
  return list.sort((a, b) => a.sortMins - b.sortMins);
}

export function getMemberScoreBreakdown(member, dateKey = getDateKey()) {
  if (!member) {
    return { totalScore: 0, baseScore: 0, waterPts: 0, sportBonusPts: 0 };
  }
  const day = member.days?.[dateKey] || createEmptyDay();
  const waterGoal = Math.max(1, member.waterGoalGlasses || 8);
  const waterRatio = Math.min(1, (day.waterGlasses || 0) / waterGoal);
  const dayWorkouts = (member.workouts || []).filter((w) => w.dateKey === dateKey);
  const extraMissionPts = Math.min(2, day.bonusMissionsDone || 0) * 5;
  const scheduled = getScheduledDoses(member);

  if (scheduled.length > 0) {
    const takenCount = scheduled.filter((s) => day.doses?.[s.doseKey]?.taken).length;
    const missionsDoneCount = scheduled.filter((s) => day.doses?.[s.doseKey]?.missionDone).length;

    // Scales cleanly to 50 pts for all scheduled pills + 30 pts for missions + 20 pts water = 100 base!
    const pillsPts = Math.round((takenCount / scheduled.length) * 50);
    const missionsPts = Math.round((missionsDoneCount / scheduled.length) * 30);
    const waterPts = Math.round(waterRatio * 20);
    const sportBonusPts = dayWorkouts.length > 0 ? 15 : 0;
    const baseScore = pillsPts + missionsPts + waterPts;

    return {
      takesPills: true,
      scheduledCount: scheduled.length,
      takenCount,
      missionsDoneCount,
      pillsPts,
      missionsPts,
      waterPts,
      waterMax: 20,
      sportBonusPts,
      sportMax: 15,
      extraMissionPts,
      baseScore,
      totalScore: baseScore + sportBonusPts + extraMissionPts
    };
  }

  // No pills configured: Water (50 pts) + Sport today (50 pts) + Bonus missions
  const waterPts = Math.round(waterRatio * 50);
  const sportBonusPts = dayWorkouts.length > 0 ? 50 : 0;
  const baseScore = waterPts + sportBonusPts;
  return {
    takesPills: false,
    scheduledCount: 0,
    takenCount: 0,
    missionsDoneCount: 0,
    pillsPts: 0,
    missionsPts: 0,
    waterPts,
    waterMax: 50,
    sportBonusPts,
    sportMax: 50,
    extraMissionPts,
    baseScore,
    totalScore: baseScore + extraMissionPts
  };
}

export function getMemberTotalXp(member) {
  if (!member) return 0;
  const dateKeys = new Set([
    ...Object.keys(member.days || {}),
    ...(member.workouts || []).map((w) => w.dateKey)
  ]);
  let total = 0;
  for (const key of dateKeys) {
    total += getMemberScoreBreakdown(member, key).totalScore;
  }
  return total;
}

export function getRankInfo(totalXp) {
  let current = RANKS[0];
  let next = RANKS[1] || null;
  for (let i = 0; i < RANKS.length; i++) {
    if (totalXp >= RANKS[i].minXp) {
      current = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  const progress = next
    ? Math.min(1, (totalXp - current.minXp) / (next.minXp - current.minXp))
    : 1;
  return { current, next, totalXp, progress };
}

export function getMemberStreak(member) {
  if (!member) return 0;
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  let streak = 0;
  const scheduled = getScheduledDoses(member);

  const isDayComplete = (key) => {
    const d = member.days?.[key];
    if (scheduled.length > 0) {
      return scheduled.every((s) => d?.doses?.[s.doseKey]?.taken);
    }
    const goal = Math.max(1, member.waterGoalGlasses || 8);
    const hasWater = (d?.waterGlasses || 0) >= goal;
    const hasSport = (member.workouts || []).some((w) => w.dateKey === key);
    return hasWater || hasSport;
  };

  const todayKey = getDateKey(now);
  let cursor = new Date(now);
  if (isDayComplete(todayKey)) {
    streak = 1;
    cursor.setDate(cursor.getDate() - 1);
  } else {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    if (isDayComplete(getDateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function getWeeklySportSummary(member, referenceDate = new Date()) {
  const weekDays = getWeekDates(referenceDate);
  const weekKeys = new Set(weekDays.map((d) => d.key));
  const weekWorkouts = (member?.workouts || []).filter((w) => weekKeys.has(w.dateKey));

  const byType = {};
  for (const s of SPORTS) {
    byType[s.id] = { count: 0, minutes: 0 };
  }

  let totalMinutes = 0;
  for (const w of weekWorkouts) {
    const type = byType[w.type] ? w.type : 'other';
    byType[type].count += 1;
    byType[type].minutes += Number(w.minutes) || 0;
    totalMinutes += Number(w.minutes) || 0;
  }

  const byDay = weekDays.map((d) => ({
    ...d,
    workouts: weekWorkouts.filter((w) => w.dateKey === d.key)
  }));

  return {
    weekDays: byDay,
    workouts: weekWorkouts,
    totalSessions: weekWorkouts.length,
    totalMinutes,
    byType
  };
}

export function assignMissionToDose(couple, member, doseKey, excludeId = null) {
  const day = ensureMemberDay(member);
  const vibe = member.missionVibe || 'all';
  const pool =
    vibe === 'all'
      ? couple.sharedMissions
      : couple.sharedMissions.filter((m) => m.category === vibe || m.custom);
  const picked = pickRandomMission(
    pool.length ? pool : couple.sharedMissions,
    couple.recentMissionIds,
    excludeId
  );
  if (!day.doses[doseKey]) day.doses[doseKey] = {};
  day.doses[doseKey].mission = {
    id: picked.id,
    title: picked.title,
    text: picked.text,
    emoji: picked.emoji,
    category: picked.category,
    actionType: picked.actionType || 'message'
  };
  couple.recentMissionIds = [
    picked.id,
    ...(couple.recentMissionIds || []).filter((id) => id !== picked.id)
  ].slice(0, 10);
  return day.doses[doseKey].mission;
}

export function formatWaterVolume(glasses, glassMl = 250, unit = 'ml') {
  const totalMl = (glasses || 0) * (glassMl || 250);
  if (unit === 'oz') {
    const oz = Math.round(totalMl / 29.5735);
    return `${oz} oz`;
  }
  return `${(totalMl / 1000).toFixed(2)} L`;
}

export function formatTimeNow() {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function parseTimeToMinutes(hhmm) {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function getCountdownText(hhmm) {
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const targetMins = parseTimeToMinutes(hhmm);
  const diff = targetMins - nowMins;
  if (diff <= 0 && diff >= -120) {
    return { status: 'due', text: 'Time to take it! 🔔' };
  }
  if (diff < -120) {
    return { status: 'overdue', text: 'Don’t forget! ⏰' };
  }
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h === 0) return { status: 'upcoming', text: `In ${m}m` };
  return { status: 'upcoming', text: `In ${h}h ${m}m` };
}
