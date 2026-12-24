import { WeaponId } from '../shared/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  volume = 0.65;
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
    }
  }

  private getGain(scale = 1): GainNode | null {
    if (this.muted || this.volume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return null;
    const g = this.ctx.createGain();
    g.gain.value = Math.min(1, this.volume * scale * 0.25);
    g.connect(this.ctx.destination);
    return g;
  }

  playShoot(weapon: WeaponId): void {
    const g = this.getGain(0.55);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const baseFreq = weapon === WeaponId.PAINT_CANNON ? 140 : weapon === WeaponId.BOUNCE_HAMMER ? 190 : 380;
    osc.type = weapon === WeaponId.INK_BLADE ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playSplat(intensity = 0.6): void {
    const g = this.getGain(0.35 * intensity);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playHit(power = 400, combo = 1): void {
    const g = this.getGain(Math.min(1.2, 0.55 + power / 1400));
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    const pitch = 190 + Math.min(480, combo * 55);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playBounce(power = 500): void {
    const g = this.getGain(Math.min(1, power / 950));
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playExplode(): void {
    const g = this.getGain(1.1);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bufSize = this.ctx.sampleRate * 0.25;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.3));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.22);
    src.connect(filter);
    filter.connect(g);
    src.start(now);
  }

  playKO(): void {
    const g = this.getGain(1.0);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    [220, 330, 440].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      osc.frequency.exponentialRampToValueAtTime(f * 1.5, now + idx * 0.045 + 0.18);
      osc.connect(g);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.22);
    });
  }

  playCountdown(step: number): void {
    const g = this.getGain(0.8);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(step <= 0 ? 784 : 440, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (step <= 0 ? 0.35 : 0.15));
    osc.connect(g);
    osc.start(now);
    osc.stop(now + (step <= 0 ? 0.36 : 0.16));
  }

  playMatchEnd(): void {
    const g = this.getGain(0.95);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 784].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      osc.connect(g);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.38);
    });
  }

  playTech(): void {
    const g = this.getGain(0.7);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playRope(): void {
    const g = this.getGain(0.6);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playReaction(): void {
    const g = this.getGain(0.8);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    [330, 495, 660].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + i * 0.04 + 0.14);
      osc.connect(g);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.16);
    });
  }

  playSpecialCombo(): void {
    const g = this.getGain(0.95);
    if (!g || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      osc.connect(g);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }
}
