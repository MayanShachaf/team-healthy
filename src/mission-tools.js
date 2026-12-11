import { playPillPop, playMissionFanfare } from './sound.js';

/**
 * Compress a selected photo/selfie/screenshot into a lightweight JPEG data URL
 * so it syncs quickly over Firebase Firestore and localStorage.
 */
export function compressImageFile(file, maxDim = 460, quality = 0.68) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height / width) * maxDim);
            width = maxDim;
          } else {
            width = Math.round((width / height) * maxDim);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * In-app Voice Note recorder (max 15 seconds to keep Firestore docs compact).
 */
export class VoiceNoteRecorder {
  constructor({ maxSeconds = 15, onTick, onComplete, onError }) {
    this.maxSeconds = maxSeconds;
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.onError = onError;
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.seconds = 0;
    this.timer = null;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.onError?.('Voice recording is not supported in this browser — try Message or Photo!');
      return false;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      this.mediaRecorder = new MediaRecorder(
        this.stream,
        mimeType ? { mimeType, audioBitsPerSecond: 24000 } : undefined
      );
      this.chunks = [];
      this.seconds = 0;

      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };

      this.mediaRecorder.onstop = () => {
        clearInterval(this.timer);
        this.stopStream();
        const blob = new Blob(this.chunks, {
          type: this.mediaRecorder.mimeType || 'audio/webm'
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          this.onComplete?.({
            audioDataUrl: reader.result,
            durationSec: Math.max(1, this.seconds)
          });
        };
        reader.readAsDataURL(blob);
      };

      this.mediaRecorder.start();
      this.onTick?.(0, this.maxSeconds);
      this.timer = setInterval(() => {
        this.seconds += 1;
        this.onTick?.(this.seconds, this.maxSeconds);
        if (this.seconds >= this.maxSeconds) {
          this.stop();
        }
      }, 1000);
      return true;
    } catch {
      this.stopStream();
      this.onError?.('Microphone permission denied — allow mic access or send a Message/Photo!');
      return false;
    }
  }

  stop() {
    clearInterval(this.timer);
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this.stopStream();
    }
  }

  stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }
}

/**
 * Playable 12-second "Heart & Pill Catch!" mini-game inside the Mission modal.
 */
export class HeartCatchGame {
  constructor({ arenaEl, scoreEl, timeEl, soundEnabled = true, onFinish }) {
    this.arenaEl = arenaEl;
    this.scoreEl = scoreEl;
    this.timeEl = timeEl;
    this.soundEnabled = soundEnabled;
    this.onFinish = onFinish;
    this.score = 0;
    this.timeLeft = 12;
    this.running = false;
    this.countdownTimer = null;
    this.spawnTimer = null;
  }

  start() {
    this.stop();
    this.score = 0;
    this.timeLeft = 12;
    this.running = true;
    this.arenaEl.innerHTML = '';
    this.updateHud();

    this.spawnItem();
    this.spawnTimer = setInterval(() => {
      if (!this.running) return;
      this.spawnItem();
    }, 520);

    this.countdownTimer = setInterval(() => {
      this.timeLeft -= 1;
      this.updateHud();
      if (this.timeLeft <= 0) {
        this.finish();
      }
    }, 1000);
  }

  updateHud() {
    if (this.scoreEl) this.scoreEl.textContent = String(this.score);
    if (this.timeEl) this.timeEl.textContent = `${this.timeLeft}s`;
  }

  spawnItem() {
    if (!this.arenaEl || !this.running) return;
    const roll = Math.random();
    const item =
      roll < 0.16
        ? { emoji: '🌟', pts: 3, size: 42 }
        : roll < 0.52
        ? { emoji: '💖', pts: 2, size: 40 }
        : { emoji: '💊', pts: 1, size: 38 };

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'game-target';
    btn.textContent = item.emoji;
    const leftPct = 10 + Math.random() * 76;
    const topPct = 14 + Math.random() * 68;
    btn.style.left = `${leftPct}%`;
    btn.style.top = `${topPct}%`;
    btn.style.width = `${item.size}px`;
    btn.style.height = `${item.size}px`;

    const hit = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.running || btn.dataset.hit) return;
      btn.dataset.hit = '1';
      this.score += item.pts;
      this.updateHud();
      playPillPop(this.soundEnabled);
      btn.classList.add('popped');
      setTimeout(() => btn.remove(), 180);
    };

    btn.addEventListener('pointerdown', hit);
    this.arenaEl.appendChild(btn);

    setTimeout(() => {
      if (btn.parentNode && !btn.dataset.hit) {
        btn.remove();
      }
    }, 1450);
  }

  finish() {
    this.stop();
    playMissionFanfare(this.soundEnabled);
    this.onFinish?.(this.score);
  }

  stop() {
    this.running = false;
    clearInterval(this.countdownTimer);
    clearInterval(this.spawnTimer);
  }
}
