/**
 * Synthesizes subtle, realistic paper-turning sounds using the Web Audio API.
 * Fully guarded with try/catch so strict mobile WebViews never throw errors.
 */
export class PageSoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureContext() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
  }

  playFlip(isHardcover = false) {
    if (!this.enabled) return;
    try {
      const ctx = this._ensureContext();
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const duration = isHardcover ? 0.3 : 0.24;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        const t = i / bufferSize;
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
      gain.gain.linearRampToValueAtTime(isHardcover ? 0.14 : 0.09, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + duration);
    } catch {
      // Never let Web Audio interrupt page navigation on mobile browsers
    }
  }
}
