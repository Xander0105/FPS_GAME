export class AudioSystem {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;

  resume() {
    this.ensure();
    void this.context?.resume();
  }

  shoot(weapon: "pistol" | "rifle" | "sniper" | "bot") {
    const ctx = this.ensure();
    const base = weapon === "sniper" ? 82 : weapon === "rifle" ? 132 : weapon === "bot" ? 170 : 150;
    const duration = weapon === "sniper" ? 0.22 : 0.1;
    this.noise(duration, weapon === "sniper" ? 0.28 : 0.16);
    this.tone(base, base * 0.45, duration, "sawtooth", weapon === "bot" ? 0.08 : 0.12);
    if (weapon === "sniper") this.tone(44, 28, 0.35, "triangle", 0.12);
    ctx.resume().catch(() => undefined);
  }

  reload() {
    this.tone(360, 210, 0.09, "triangle", 0.1);
    window.setTimeout(() => this.tone(190, 310, 0.12, "square", 0.075), 170);
  }

  hit(headshot = false) {
    this.tone(headshot ? 920 : 620, headshot ? 1280 : 740, 0.08, "sine", headshot ? 0.16 : 0.1);
  }

  ability(kind: "smoke" | "flash" | "scan" | "dash") {
    if (kind === "dash") {
      this.tone(180, 520, 0.18, "sawtooth", 0.14);
      return;
    }
    if (kind === "flash") {
      this.tone(720, 1560, 0.18, "sine", 0.13);
      return;
    }
    if (kind === "scan") {
      this.tone(240, 780, 0.3, "triangle", 0.13);
      return;
    }
    this.noise(0.4, 0.09);
    this.tone(160, 90, 0.32, "sine", 0.08);
  }

  round(win: boolean) {
    if (win) {
      this.tone(420, 680, 0.15, "triangle", 0.12);
      window.setTimeout(() => this.tone(680, 980, 0.19, "triangle", 0.12), 150);
      return;
    }
    this.tone(260, 130, 0.4, "sawtooth", 0.13);
  }

  damage() {
    this.tone(120, 72, 0.11, "sawtooth", 0.11);
  }

  private ensure() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.context.destination);
    }
    return this.context;
  }

  private tone(startFreq: number, endFreq: number, duration: number, type: OscillatorType, volume: number) {
    const ctx = this.ensure();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFreq, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(this.master!);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }

  private noise(duration: number, volume: number) {
    const ctx = this.ensure();
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      channel[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    filter.type = "highpass";
    filter.frequency.value = 520;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    source.start();
  }
}
