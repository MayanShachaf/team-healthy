export const MISSION_CATEGORIES = {
  sweet: { label: 'Sweet', emoji: '💌', color: '#FF6B8B', bg: '#FFF0F4' },
  silly: { label: 'Silly', emoji: '😜', color: '#F59E0B', bg: '#FFF8E6' },
  flirty: { label: 'Flirty', emoji: '😘', color: '#9B72FF', bg: '#F4F0FF' },
  cozy: { label: 'Together', emoji: '💑', color: '#2EC4B6', bg: '#EBFAF8' }
};

export const ACTION_TYPES = {
  message: { id: 'message', label: 'Message', emoji: '💬' },
  photo: { id: 'photo', label: 'Photo / Screenshot', emoji: '📸' },
  voice: { id: 'voice', label: 'Voice Note', emoji: '🎙️' },
  game: { id: 'game', label: 'Mini-Game', emoji: '🎮' }
};

export const DEFAULT_MISSIONS = [
  {
    id: 'm1',
    category: 'silly',
    actionType: 'photo',
    title: 'Pill-Pop Selfie!',
    text: 'Snap a goofy selfie right here showing your best "I took my dose like a champ" face 🤳',
    emoji: '🤳'
  },
  {
    id: 'm2',
    category: 'sweet',
    actionType: 'voice',
    title: '10-Second Voice Note',
    text: 'Record a quick voice note telling your partner one thing you are looking forward to today 🎙️',
    emoji: '🎙️'
  },
  {
    id: 'm3',
    category: 'sweet',
    actionType: 'message',
    title: '3 Little Things',
    text: 'Write 3 things you love about us right here — bonus love if they are super specific 💕',
    emoji: '💕'
  },
  {
    id: 'm4',
    category: 'silly',
    actionType: 'game',
    title: 'Heart Catch Challenge!',
    text: 'Play the 12-second Heart Catch mini-game right here and send your high score to your partner 🎮💖',
    emoji: '🎮'
  },
  {
    id: 'm5',
    category: 'flirty',
    actionType: 'photo',
    title: 'Doctor’s Orders Smile',
    text: 'Send your partner your cutest smile photo right here — strict medical prescription 😍',
    emoji: '😍'
  },
  {
    id: 'm6',
    category: 'silly',
    actionType: 'message',
    title: 'Terrible Dad Joke',
    text: 'Drop the corniest dad joke or pun you can think of. Bonus points if it makes them groan 😂',
    emoji: '😂'
  },
  {
    id: 'm7',
    category: 'cozy',
    actionType: 'message',
    title: 'Mini Date Planner',
    text: 'Pitch our next cozy date idea in one sentence right here 🍿✨',
    emoji: '🍿'
  },
  {
    id: 'm8',
    category: 'flirty',
    actionType: 'voice',
    title: 'Sweet Whisper Note',
    text: 'Record a quick 5-second voice note saying something sweet to make your partner smile 😘',
    emoji: '😘'
  },
  {
    id: 'm9',
    category: 'sweet',
    actionType: 'message',
    title: 'Favorite Memory',
    text: 'Write one random memory of us that always makes you smile 🥹',
    emoji: '🥹'
  },
  {
    id: 'm10',
    category: 'silly',
    actionType: 'photo',
    title: 'POV Drama Photo',
    text: 'Snap a photo or screenshot of whatever is right in front of you and add a dramatic caption 📸',
    emoji: '📸'
  },
  {
    id: 'm11',
    category: 'cozy',
    actionType: 'message',
    title: 'Next Meal Vote',
    text: 'Decide what delicious food we should eat next time we hang out 🍕🍣',
    emoji: '🍕'
  },
  {
    id: 'm12',
    category: 'sweet',
    actionType: 'message',
    title: 'Vibe Heart Color',
    text: 'Pick a heart color that matches your mood right now and explain why 💛💙💜',
    emoji: '💛'
  },
  {
    id: 'm13',
    category: 'silly',
    actionType: 'game',
    title: 'Pill-Pop Reflex Dash!',
    text: 'Beat a score of 10+ in the Heart & Pill Catch mini-game to prove your reflexes are unstoppable ⚡🎮',
    emoji: '⚡'
  },
  {
    id: 'm14',
    category: 'flirty',
    actionType: 'message',
    title: 'Hug IOU Coupon',
    text: 'Write an official IOU coupon for 2 extra-long surprise hugs next time we meet 🤗',
    emoji: '🤗'
  },
  {
    id: 'm15',
    category: 'cozy',
    actionType: 'photo',
    title: 'Screenshot of Your Vibe',
    text: 'Upload a screenshot of the song you are listening to, your wallpaper, or a funny meme 📱✨',
    emoji: '📱'
  },
  {
    id: 'm16',
    category: 'sweet',
    actionType: 'message',
    title: 'Mood Forecast',
    text: 'Rate your day 1–10 and write one tiny thing that would make it a 10/10 🌤️',
    emoji: '🌤️'
  },
  {
    id: 'm17',
    category: 'flirty',
    actionType: 'message',
    title: 'Compliment Drop',
    text: 'Send an unexpected compliment right here to make your partner blush 🌸',
    emoji: '🌸'
  },
  {
    id: 'm18',
    category: 'cozy',
    actionType: 'message',
    title: 'Psychic Guess',
    text: 'Type your best guess of what your partner is doing right this second — if you nail it, you win a treat! 🔮',
    emoji: '🔮'
  },
  {
    id: 'm19',
    category: 'sweet',
    actionType: 'voice',
    title: 'Cute Nickname Drop',
    text: 'Record a voice note inventing a brand-new ridiculously cute nickname for your partner 🧸',
    emoji: '🧸'
  },
  {
    id: 'm20',
    category: 'silly',
    actionType: 'photo',
    title: 'Hydrated Champ Proof',
    text: 'Take a photo of your water glass or bottle — hydrated & healthy proof! 💧👑',
    emoji: '💧'
  },
  {
    id: 'm21',
    category: 'cozy',
    actionType: 'message',
    title: 'Weekend Wishlist',
    text: 'Write one relaxing thing and one fun thing we should do together soon 🛋️🎡',
    emoji: '🎡'
  },
  {
    id: 'm22',
    category: 'flirty',
    actionType: 'message',
    title: 'Secret Emoji Code',
    text: 'Send 3 emojis describing how much you miss your partner — they have to decode them! 💬💘',
    emoji: '💘'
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
