// เสียงทั้งหมดสังเคราะห์สดด้วย Web Audio ไม่มีไฟล์เสียง
export class Sound {
  constructor() { this.muted = false; }
  /** เสียงเป็นของเสริม ถ้าเปิดไม่ได้เกมต้องเล่นต่อได้ */
  start() {
    try { this.open(); } catch (err) { console.warn('เปิดเสียงไม่ได้ เล่นแบบไม่มีเสียง', err); this.ctx = null; }
  }
  /** หยุดหรือเล่นเสียงทั้งหมด ใช้ตอนเปิดสมุดหรือสลับแท็บ */
  setPaused(p) { if (this.ctx) (p ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
  open() {
    if (this.ctx) { this.setPaused(false); return; }
    const A = window.AudioContext ?? window.webkitAudioContext;
    if (!A) return;
    const c = this.ctx = new A(), s = c.sampleRate;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination);
    const ir = c.createBuffer(2, s * 2.6, s);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.8); }
    const rev = c.createConvolver(); rev.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.5; rev.connect(wet).connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.42; this.music.connect(this.master); this.music.connect(rev);
    this.noise = c.createBuffer(1, s * 3, s); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    this.beds = { wind: this.bed('lowpass', 420, 0.6), river: this.bed('bandpass', 1100, 0.5), cicada: this.bed('bandpass', 5200, 9), train: this.bed('lowpass', 170, 0.8) };
    const lfo = c.createOscillator(), am = c.createGain(); lfo.frequency.value = 13; am.gain.value = 0.5; this.cicadaAm = c.createGain(); this.cicadaAm.gain.value = 0.5; lfo.connect(am).connect(this.cicadaAm.gain); lfo.start();
    this.beds.cicada.disconnect(); this.beds.cicada.connect(this.cicadaAm).connect(this.master);
    this.next = c.currentTime + 0.4; this.beat = 0; this.bellAt = 0; this.cricketAt = 0;
  }
  bed(type, f, q) {
    const c = this.ctx, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; src.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; src.connect(fl).connect(g).connect(this.master); src.start();
    return g;
  }
  setMuted(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.1); }
  tone(f, t, { type = 'sine', dur = 0.3, vol = 0.2, to, attack = 0.005, out = this.master } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  puff(f, dur, vol, q = 0.8, t = this.ctx.currentTime) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.master); s.start(t, Math.random() * 2); s.stop(t + dur);
  }
  piano(midi, t, vol) {
    const f = 440 * 2 ** ((midi - 69) / 12);
    this.tone(f, t, { type: 'triangle', dur: 2.2, vol, out: this.music }); this.tone(f * 2, t, { dur: 1.1, vol: vol * 0.32, out: this.music }); this.tone(f * 3.01, t, { dur: 0.4, vol: vol * 0.1, out: this.music });
  }
  play(name) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (name === 'bark') for (const d of [0, 0.17]) { this.tone(520, t + d, { type: 'sawtooth', to: 260, dur: 0.11, vol: 0.13 }); this.tone(980, t + d, { type: 'square', to: 420, dur: 0.08, vol: 0.045 }); this.puff(1500, 0.07, 0.2, 1.2, t + d); }
    if (name === 'step') this.puff(500 + Math.random() * 400, 0.05, 0.07);
    if (name === 'splash') this.puff(1400 + Math.random() * 900, 0.18, 0.14);
    if (name === 'jump') this.tone(300, t, { to: 620, dur: 0.14, vol: 0.06 });
    if (name === 'land') this.puff(240, 0.1, 0.25);
    if (name === 'egg') [76, 81, 88].forEach((m, i) => this.piano(m, t + i * 0.09, 0.3));
    if (name === 'place') [62, 69, 74, 78, 81].forEach((m, i) => this.piano(m, t + i * 0.11, 0.26));
    if (name === 'talk') for (let i = 0; i < 4; i++) this.tone(330 + Math.random() * 180, t + i * 0.08, { type: 'triangle', dur: 0.07, vol: 0.07 });
    if (name === 'meow') this.tone(620, t, { type: 'sawtooth', to: 400, dur: 0.42, vol: 0.05, attack: 0.1 });
    if (name === 'sniff') for (let i = 0; i < 4; i++) this.puff(2600, 0.07, 0.09, 2, t + i * 0.13);
    if (name === 'launch') this.tone(700, t, { to: 1900, dur: 1.1, vol: 0.02 });
    if (name === 'boom') { this.puff(110, 0.9, 0.9, 0.6); this.puff(3000, 0.7, 0.05, 0.5, t + 0.15); }
  }
  /** env = {wind, river, cicada, train, bell, night} ค่า 0..1 */
  update(env) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, t, 0.4);
    set(this.beds.wind, 0.05 + env.wind * 0.07); set(this.beds.river, env.river * 0.13); set(this.beds.cicada, env.cicada * 0.09); set(this.beds.train, env.train * 0.9);
    if (env.bell > 0.02 && t > this.bellAt) { this.bellAt = t + 0.42; this.high = !this.high; this.tone(this.high ? 1180 : 1020, t, { type: 'triangle', dur: 0.36, vol: env.bell * 0.11 }); }
    if (env.night > 0.6 && t > this.cricketAt) { this.cricketAt = t + 0.7 + Math.random() * 0.9; for (let i = 0; i < 4; i++) this.tone(4300, t + i * 0.055, { dur: 0.04, vol: 0.012 }); }
    // ดนตรี: เปียโนช้า ๆ เดินคอร์ดวน ทำนองสุ่มเดินบนสเกลเพนทาโทนิก
    const beat = env.night > 0.6 ? 0.62 : 0.5, chords = [[50, 57, 66], [47, 54, 62], [43, 55, 59], [45, 52, 61], [50, 57, 66], [42, 57, 61], [43, 50, 59], [45, 57, 64]], scale = [74, 76, 78, 81, 83, 86, 88, 90];
    if (this.next < t - 1) this.next = t + 0.1;
    while (this.next < t + 0.3) {
      const b = this.beat % 64, ch = chords[Math.floor(b / 8)], k = b % 8, at = this.next + Math.random() * 0.012;
      if (k === 0) this.piano(ch[0], at, 0.2); if (k === 2 || k === 5) this.piano(ch[1], at, 0.1); if (k === 3 || k === 6) this.piano(ch[2], at, 0.09);
      const rest = Math.floor(this.beat / 64) % 3 === 2 || b % 32 > 26;
      if (!rest && (k % 2 === 0 ? Math.random() < 0.72 : Math.random() < 0.2)) {
        this.note = Math.max(0, Math.min(7, (this.note ?? 3) + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        this.piano(scale[this.note], at, 0.17 + Math.random() * 0.06);
      }
      this.beat++; this.next += beat;
    }
  }
}
