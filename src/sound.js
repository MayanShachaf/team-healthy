let audioCtx = null;

function getCtx() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, startOffset, duration, type = 'sine', volume = 0.14, freqEnd = null) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
  }
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPillPop(enabled = true) {
  if (!enabled) return;
  playTone(360, 0, 0.09, 'sine', 0.16, 720);
  playTone(587.33, 0.07, 0.14, 'triangle', 0.14);
  playTone(880, 0.16, 0.22, 'sine', 0.15);
  if (navigator.vibrate) navigator.vibrate([25, 30, 40]);
}

export function playMissionFanfare(enabled = true) {
  if (!enabled) return;
  playTone(523.25, 0, 0.14, 'triangle', 0.15);
  playTone(659.25, 0.1, 0.14, 'triangle', 0.15);
  playTone(783.99, 0.2, 0.16, 'triangle', 0.16);
  playTone(1046.5, 0.31, 0.35, 'sine', 0.18);
  if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
}

export function playWaterDrop(enabled = true) {
  if (!enabled) return;
  playTone(420, 0, 0.08, 'sine', 0.14, 900);
  playTone(700, 0.06, 0.09, 'sine', 0.1, 1150);
  if (navigator.vibrate) navigator.vibrate(15);
}

export function playSportChime(enabled = true) {
  if (!enabled) return;
  playTone(440, 0, 0.12, 'triangle', 0.14);
  playTone(554.37, 0.09, 0.12, 'triangle', 0.14);
  playTone(659.25, 0.18, 0.24, 'sine', 0.16);
  if (navigator.vibrate) navigator.vibrate([20, 25, 35]);
}
