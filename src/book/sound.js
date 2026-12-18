/**
 * Synthesizes subtle, realistic paper-turning sounds using the Web Audio API.
 * No external audio files required.
 */
export class PageSoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
  }

  playFlip(isHardcover = false) {
    if (!this.enabled) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = isHardcover ? 0.34 : 0.28;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered pink-ish noise burst for crisp paper swoosh
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      const t = i / bufferSize;
      // Smooth envelope peaking around 35% of the turn
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      data[i] = (b0 + b1 + b2 + white * 0.14) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isHardcover ? 520 : 1200, now);
    filter.frequency.exponentialRampToValueAtTime(isHardcover ? 260 : 680, now + duration);
    filter.Q.value = isHardcover ? 1.1 : 1.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isHardcover ? 0.16 : 0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + duration);

    // Soft muted thump for hardcover settling
    if (isHardcover) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.30);

      oscGain.gain.setValueAtTime(0.001, now + 0.14);
      oscGain.gain.linearRampToValueAtTime(0.08, now + 0.17);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now + 0.14);
      osc.stop(now + 0.33);
    }
  }
}
