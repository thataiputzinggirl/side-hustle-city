// All audio is synthesized with Web Audio: an engine hum, a looping tune and
// short effects. Nothing is downloaded.
let ctx = null, master, musicBus, sfxBus, eng = null, tire = null, noiseBuf = null, timer = null;
let muted = false, step = 0, nextTime = 0;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// C, G, A minor, F: a bright four-chord loop.
const CHORDS = [[48, 52, 55, 60], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 53]];
const MELODY = [72, -1, 76, 74, 72, -1, 69, -1, 71, -1, 74, 71, 67, -1, -1, -1,
  69, -1, 72, 76, 74, -1, 72, -1, 72, 69, 65, -1, 67, -1, -1, -1];

function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function tone(freq, t, dur, type = 'square', vol = 0.15, bus = sfxBus, slideTo = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env(g, t, 0.01, vol, dur);
  o.connect(g).connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(t, dur, vol, freq = 1200, bus = sfxBus, type = 'lowpass') {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  env(g, t, 0.005, vol, dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t); src.stop(t + dur + 0.05);
}

function scheduleMusic() {
  const spb = 60 / 104 / 4; // sixteenth notes at 104 bpm
  while (nextTime < ctx.currentTime + 0.25) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, chord = CHORDS[bar], t = nextTime;
    if (s % 4 === 0) tone(midi(chord[0] - 12), t, 0.32, 'triangle', 0.22, musicBus);
    if (s % 2 === 0) tone(midi(chord[(s / 2) % 4] + 12), t, 0.12, 'square', 0.035, musicBus);
    const m = MELODY[step % 32];
    if (m > 0) tone(midi(m), t, 0.22, 'triangle', 0.07, musicBus);
    if (s === 0 || s === 8) tone(120, t, 0.18, 'sine', 0.3, musicBus, 45);
    if (s % 4 === 2) noise(t, 0.04, 0.05, 7000, musicBus, 'highpass');
    if (s === 4 || s === 12) noise(t, 0.12, 0.08, 2500, musicBus);
    step++; nextTime += spb;
  }
}

export const Sound = {
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Engine: two detuned oscillators through a lowpass filter.
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g).connect(sfxBus);
    o1.start(); o2.start();
    eng = { o1, o2, f, g };
    // Tires: a looping band of noise that only opens up in a slide.
    const ts = ctx.createBufferSource(), tf = ctx.createBiquadFilter(), tg = ctx.createGain();
    ts.buffer = noiseBuf; ts.loop = true; tf.type = 'bandpass'; tf.frequency.value = 1150; tf.Q.value = 5; tg.gain.value = 0;
    ts.connect(tf).connect(tg).connect(sfxBus); ts.start(); tire = tg;
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(scheduleMusic, 60);
  },
  suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
  resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
  get muted() { return muted; },
  setMuted(m) {
    muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
  },
  engine(speedFrac, throttle, on) {
    if (!eng) return;
    // Five gears: the pitch climbs, then drops back at each shift.
    const t = ctx.currentTime, pos = speedFrac * 5, gear = Math.min(4, Math.floor(pos)), f = 44 + (pos - gear) * (78 - gear * 6) + gear * 11 + throttle * 16;
    eng.o1.frequency.setTargetAtTime(f, t, 0.06);
    eng.o2.frequency.setTargetAtTime(f * 0.501, t, 0.06);
    eng.f.frequency.setTargetAtTime(380 + speedFrac * 1500 + throttle * 350, t, 0.08);
    eng.g.gain.setTargetAtTime(on ? 0.035 + throttle * 0.035 + speedFrac * 0.03 : 0, t, 0.1);
  },
  skid(v) { if (tire) tire.gain.setTargetAtTime(v * 0.16, ctx.currentTime, 0.05); },
  horn() { if (!ctx) return; const t = ctx.currentTime; for (const f of [392, 494]) tone(f, t, 0.28, 'sawtooth', 0.04); },
  pickup() { if (!ctx) return; const t = ctx.currentTime; tone(660, t, 0.1, 'square', 0.12); tone(990, t + 0.08, 0.18, 'square', 0.12); },
  start() { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784].forEach((f, k) => tone(f, t + k * 0.07, 0.12, 'triangle', 0.18)); },
  cash() { if (!ctx) return; const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, k) => tone(f, t + k * 0.06, 0.15, 'square', 0.1)); noise(t + 0.25, 0.08, 0.1, 6000, sfxBus, 'highpass'); },
  crash() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.35, 0.5, 900); tone(90, t, 0.25, 'sawtooth', 0.15, sfxBus, 40); },
  whistle() { if (!ctx) return; const t = ctx.currentTime; tone(2100, t, 0.12, 'sine', 0.16); tone(2100, t + 0.18, 0.28, 'sine', 0.16, sfxBus, 1900); },
  fail() { if (!ctx) return; const t = ctx.currentTime; [392, 330, 262].forEach((f, k) => tone(f, t + k * 0.14, 0.2, 'triangle', 0.16)); },
  click() { if (!ctx) return; tone(880, ctx.currentTime, 0.05, 'square', 0.06); },
  bump() { if (!ctx) return; noise(ctx.currentTime, 0.12, 0.15, 500); },
  fanfare() {
    if (!ctx) return; const t = ctx.currentTime;
    [523, 659, 784, 1047, 784, 1047].forEach((f, k) => tone(f, t + k * 0.12, k === 5 ? 0.6 : 0.14, 'square', 0.12));
  },
};
