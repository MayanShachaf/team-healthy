export const MISSION_CATEGORIES = {
  mindful: { label: 'Mindful', emoji: '🌿', color: '#2D6A4F', bg: 'rgba(64, 145, 108, 0.12)' },
  move: { label: 'Move', emoji: '🧘', color: '#1D7874', bg: 'rgba(29, 120, 116, 0.12)' },
  connect: { label: 'Connect', emoji: '☀️', color: '#4F772D', bg: 'rgba(112, 159, 67, 0.13)' },
  play: { label: 'Play', emoji: '✨', color: '#B0790B', bg: 'rgba(233, 168, 37, 0.14)' }
};

export const ACTION_TYPES = {
  message: { id: 'message', label: 'Note', emoji: '💬' },
  photo: { id: 'photo', label: 'Photo', emoji: '📸' },
  voice: { id: 'voice', label: 'Voice', emoji: '🎙️' },
  game: { id: 'game', label: 'Flow Game', emoji: '🎮' }
};

export const DEFAULT_MISSIONS = [
  {
    id: 'm1',
    category: 'mindful',
    actionType: 'photo',
    title: 'Notice Something Calm',
    text: 'Capture a glimpse of natural light, a plant, or a quiet corner around you right now.',
    emoji: '🌿'
  },
  {
    id: 'm2',
    category: 'mindful',
    actionType: 'message',
    title: 'One Small Joy Today',
    text: 'Write down one simple thing that brought you a bit of peace or joy today.',
    emoji: '☀️'
  },
  {
    id: 'm3',
    category: 'move',
    actionType: 'message',
    title: '30-Second Shoulder Reset',
    text: 'Roll your shoulders back, take three slow breaths, and share how your body feels.',
    emoji: '🧘'
  },
  {
    id: 'm4',
    category: 'play',
    actionType: 'game',
    title: '12-Second Flow Catch',
    text: 'Play a quick round of Flow Catch and share your score with your partner.',
    emoji: '✨'
  },
  {
    id: 'm5',
    category: 'connect',
    actionType: 'voice',
    title: '10-Second Check-In',
    text: 'Record a brief voice note sharing one thing you are looking forward to today.',
    emoji: '🎙️'
  },
  {
    id: 'm6',
    category: 'mindful',
    actionType: 'photo',
    title: 'Step Outside View',
    text: 'Snap a photo of the sky, trees, or view outside your nearest window.',
    emoji: '🍃'
  },
  {
    id: 'm7',
    category: 'move',
    actionType: 'message',
    title: 'Plan a Walk or Stretch',
    text: 'Pick a time or place for your next walk, yoga flow, or workout this week.',
    emoji: '🚶'
  },
  {
    id: 'm8',
    category: 'connect',
    actionType: 'message',
    title: 'Appreciation Note',
    text: 'Share one specific thing you appreciate about your partner or team today.',
    emoji: '💚'
  },
  {
    id: 'm9',
    category: 'mindful',
    actionType: 'message',
    title: 'Energy Check (1–10)',
    text: 'Rate your energy from 1 to 10 and note one gentle habit that would lift it.',
    emoji: '⚖️'
  },
  {
    id: 'm10',
    category: 'play',
    actionType: 'photo',
    title: 'Soundtrack of the Moment',
    text: 'Share a screenshot of the song, podcast, or playlist giving you good energy.',
    emoji: '🎵'
  },
  {
    id: 'm11',
    category: 'connect',
    actionType: 'message',
    title: 'Nourishing Meal Idea',
    text: 'Suggest a fresh, delicious meal or snack you would love to make or share soon.',
    emoji: '🥗'
  },
  {
    id: 'm12',
    category: 'mindful',
    actionType: 'photo',
    title: 'Hydration Snapshot',
    text: 'Take a quick photo of your water glass, bottle, or cup of tea.',
    emoji: '💧'
  },
  {
    id: 'm13',
    category: 'move',
    actionType: 'message',
    title: 'Posture & Breath Pause',
    text: 'Sit tall, soften your jaw, exhale fully, and drop a quick word for how you feel.',
    emoji: '🌬️'
  },
  {
    id: 'm14',
    category: 'connect',
    actionType: 'voice',
    title: 'Favorite Moment Audio',
    text: 'Send a short voice note recounting the best moment of your day so far.',
    emoji: '🎧'
  },
  {
    id: 'm15',
    category: 'play',
    actionType: 'game',
    title: 'Reflex Flow Sprint',
    text: 'Beat a score of 10+ in the 12-second Flow Catch game and post your result.',
    emoji: '⚡'
  },
  {
    id: 'm16',
    category: 'mindful',
    actionType: 'message',
    title: 'Evening Unwind Wish',
    text: 'Write one screen-free thing that will help you rest well tonight.',
    emoji: '🌙'
  },
  {
    id: 'm17',
    category: 'connect',
    actionType: 'message',
    title: 'Shared Weekend Plan',
    text: 'Suggest one restorative activity and one fun outing to do together soon.',
    emoji: '🌲'
  },
  {
    id: 'm18',
    category: 'play',
    actionType: 'message',
    title: 'Lighten the Day',
    text: 'Share a clean joke, fun fact, or tiny story that made you smile recently.',
    emoji: '😄'
  },
  {
    id: 'm19',
    category: 'move',
    actionType: 'photo',
    title: 'Movement Space Check',
    text: 'Share a photo of your walking shoes, yoga mat, gym bag, or favorite park.',
    emoji: '👟'
  },
  {
    id: 'm20',
    category: 'mindful',
    actionType: 'message',
    title: 'Intention for the Hours Ahead',
    text: 'Choose one word to guide the rest of your day (e.g., calm, steady, curious).',
    emoji: '🧭'
  },
  {
    id: 'm21',
    category: 'connect',
    actionType: 'message',
    title: 'Kind Encouragement',
    text: 'Leave a supportive line your partner can come back to whenever they need a boost.',
    emoji: '🤝'
  },
  {
    id: 'm22',
    category: 'play',
    actionType: 'message',
    title: 'Three-Emoji Mood',
    text: 'Describe your current flow in exactly three emojis — let your partner guess why.',
    emoji: '🎨'
  }
];

export function pickRandomMission(allMissions, recentIds = [], excludeId = null) {
  const active = allMissions.filter((m) => m.enabled !== false);
  if (!active.length) return DEFAULT_MISSIONS[0];

  let pool = active.filter((m) => m.id !== excludeId && !recentIds.includes(m.id));
  if (!pool.length) {
    pool = active.filter((m) => m.id !== excludeId);
  }
  if (!pool.length) {
    pool = active;
  }

  return pool[Math.floor(Math.random() * pool.length)];
}
