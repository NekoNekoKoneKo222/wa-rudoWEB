class ChalkAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playNoise(duration: number, filterFreq: number, q: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  public click(): void {
    this.playTone(540, 680, 0.05, 'triangle', 0.06);
  }

  public jump(): void {
    this.playTone(220, 440, 0.11, 'sine', 0.07);
  }

  public dash(): void {
    this.playNoise(0.12, 1600, 1.2, 0.08);
  }

  public attackSwing(): void {
    this.playNoise(0.14, 1200, 0.9, 0.11);
    this.playTone(320, 150, 0.1, 'triangle', 0.05);
  }

  public drawChalk(): void {
    this.playNoise(0.16, 2600, 2.2, 0.08);
  }

  public erase(): void {
    this.playNoise(0.24, 650, 0.7, 0.14);
  }

  public hit(): void {
    this.playTone(170, 72, 0.09, 'sawtooth', 0.09);
    this.playNoise(0.06, 900, 1.0, 0.08);
  }

  public ko(): void {
    this.playTone(360, 80, 0.34, 'sawtooth', 0.12);
    this.playNoise(0.32, 1500, 0.8, 0.14);
  }

  public spring(): void {
    this.playTone(240, 720, 0.22, 'sine', 0.12);
  }

  public explosion(): void {
    this.playNoise(0.35, 380, 0.6, 0.18);
    this.playTone(120, 40, 0.28, 'triangle', 0.14);
  }

  public heal(): void {
    this.playTone(440, 660, 0.16, 'sine', 0.08);
    setTimeout(() => this.playTone(554, 880, 0.2, 'sine', 0.08), 80);
  }

  public spark(): void {
    this.playTone(980, 220, 0.14, 'square', 0.07);
  }

  public eventChime(): void {
    this.playTone(523, 523, 0.12, 'triangle', 0.1);
    setTimeout(() => this.playTone(659, 659, 0.14, 'triangle', 0.1), 110);
    setTimeout(() => this.playTone(784, 784, 0.26, 'triangle', 0.1), 220);
  }

  public victory(): void {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, f * 1.01, 0.25, 'triangle', 0.1), idx * 110);
    });
  }
}

export const chalkAudio = new ChalkAudio();
