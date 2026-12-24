import type { WeaponId } from '../shared/types';

class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;
  public volume = 0.55;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  private getGain(scale = 1): GainNode | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    const g = this.ctx.createGain();
    g.gain.value = this.volume * scale;
    g.connect(this.ctx.destination);
    return g;
  }

  public playShot(weaponId?: WeaponId): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const master = this.getGain(0.45);
    if (!master) return;

    // Noise burst component
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = weaponId === 'SHOTGUN' ? 'lowpass' : 'bandpass';
      filter.frequency.value =
        weaponId === 'SHOTGUN' ? 620 : weaponId === 'SNIPER' ? 950 : weaponId === 'SMG' ? 1800 : 1200;
      const ng = this.ctx.createGain();
      const dur = weaponId === 'SHOTGUN' ? 0.22 : weaponId === 'SNIPER' ? 0.28 : 0.09;
      ng.gain.setValueAtTime(weaponId === 'SMG' ? 0.4 : 0.7, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      n.connect(filter).connect(ng).connect(master);
      n.start(now);
      n.stop(now + dur);
    }

    // Oscillator punch
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    if (weaponId === 'RAILGUN') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.35);
      og.gain.setValueAtTime(0.6, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    } else if (weaponId === 'DIMENSION_RIFLE') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.22);
      og.gain.setValueAtTime(0.42, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    } else if (weaponId === 'PORTAL_GUN') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.18);
      og.gain.setValueAtTime(0.35, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (weaponId === 'BOOMERANG_GUN') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.14);
      og.gain.setValueAtTime(0.38, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (weaponId === 'GRAPPLE_GUN') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1100, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
      og.gain.setValueAtTime(0.22, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else {
      osc.type = weaponId === 'SNIPER' || weaponId === 'REVOLVER' ? 'sawtooth' : 'triangle';
      const base = weaponId === 'SHOTGUN' ? 140 : weaponId === 'SNIPER' ? 240 : weaponId === 'SMG' ? 320 : 210;
      osc.frequency.setValueAtTime(base * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      og.gain.setValueAtTime(0.55, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    }
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playShift(to3D: boolean): void {
    const master = this.getGain(0.55);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    if (to3D) {
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.28);
      osc2.frequency.setValueAtTime(220, now);
      osc2.frequency.exponentialRampToValueAtTime(880, now + 0.28);
    } else {
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.26);
      osc2.frequency.setValueAtTime(720, now);
      osc2.frequency.exponentialRampToValueAtTime(190, now + 0.26);
    }
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(og);
    osc2.connect(og);
    og.connect(master);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.34);
    osc2.stop(now + 0.34);
  }

  public playCrush(): void {
    const master = this.getGain(0.6);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.38);
    og.gain.setValueAtTime(0.9, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  public playSteal(): void {
    const master = this.getGain(0.5);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.12);
    og.gain.setValueAtTime(0.5, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playHit(): void {
    const master = this.getGain(0.3);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
    og.gain.setValueAtTime(0.35, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playParry(): void {
    const master = this.getGain(0.5);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.24);
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playKo(): void {
    const master = this.getGain(0.55);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      og.gain.setValueAtTime(0.32, now + idx * 0.06);
      og.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.28);
      osc.connect(og).connect(master);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.3);
    });
  }

  public playDodge(): void {
    const master = this.getGain(0.45);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(700, now);
    osc.frequency.exponentialRampToValueAtTime(1600, now + 0.18);
    og.gain.setValueAtTime(0.4, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playReload(): void {
    const master = this.getGain(0.28);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.setValueAtTime(640, now + 0.06);
    og.gain.setValueAtTime(0.25, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playUiClick(): void {
    const master = this.getGain(0.2);
    if (!master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
    og.gain.setValueAtTime(0.3, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(og).connect(master);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const gameAudio = new ProceduralAudio();
