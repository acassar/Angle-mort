import { envelope } from "./synth";

/** Un tour de balayage du radar, en secondes (la moitié quand la musique se tend). */
export const SWEEP = 4;
/** Accords de la nappe (fondamentale en Hz) : la mineur, fa, do, sol, deux tours de balayage chacun. */
export const CHORDS = [55, 43.65, 65.41, 49] as const;
/** Notes des pings, prises dans la gamme pentatonique de la mineur. */
export const PING_NOTES = [880, 880, 659.25, 783.99, 880, 1046.5, 783.99, 659.25] as const;
const SWEEPS_PER_CHORD = 2;
const LOOKAHEAD = 0.5;

/**
 * Musique d'ambiance « salle radar », générée en continu : une nappe grave qui suit une grille de
 * quatre accords, un souffle qui enfle à chaque passage du balayage, un ping de sonar à chaque tour
 * et, au hasard, de faibles échos de contacts à gauche ou à droite. Pas de boucle audible.
 */
export class RadarMusic {
  private readonly out: GainNode;
  /** Oscillateurs de la nappe et leur rapport à la fondamentale. */
  private readonly drone: { osc: OscillatorNode; ratio: number }[] = [];
  private readonly hissGain: GainNode;
  private readonly pingIn: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextSweep = 0;
  private nextPulse = 0;
  private sweepIndex = 0;
  private tension = false;

  constructor(
    private readonly ctx: AudioContext,
    dest: AudioNode,
    noise: AudioBuffer,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);

    // Nappe : fondamentale, quinte et octave légèrement désaccordées, sous un passe-bas qui respire.
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 520;
    droneFilter.Q.value = 2;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.11;
    droneFilter.connect(droneGain).connect(this.out);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 140;
    lfo.connect(lfoDepth).connect(droneFilter.frequency);
    this.sources.push(lfo);
    // Les haut-parleurs de téléphone ne rendent rien sous 150 Hz : la fondamentale reste discrète,
    // ce sont l'octave, la quinte et la double octave qui portent la nappe.
    for (const [ratio, type, detune, level] of [
      [1, "sine", 0, 0.35],
      [2, "sine", 4, 0.7],
      [3, "sine", -5, 0.4],
      [4, "triangle", 7, 0.22],
      [2, "sawtooth", -9, 0.05],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = CHORDS[0] * ratio;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(droneFilter);
      this.drone.push({ osc: o, ratio });
      this.sources.push(o);
    }

    // Souffle du balayage : bruit filtré, presque inaudible entre deux passages.
    const hiss = ctx.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = "bandpass";
    hissFilter.frequency.value = 1600;
    hissFilter.Q.value = 0.7;
    this.hissGain = ctx.createGain();
    this.hissGain.gain.value = 0.008;
    hiss.connect(hissFilter).connect(this.hissGain).connect(this.out);
    this.sources.push(hiss);

    // Écho long des pings : le sonar qui revient des profondeurs.
    this.pingIn = ctx.createGain();
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.5;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 1700;
    this.pingIn.connect(this.out);
    this.pingIn.connect(delay).connect(damp).connect(fb).connect(delay);
    damp.connect(this.out);
  }

  start(): void {
    const now = this.ctx.currentTime;
    for (const s of this.sources) s.start(now);
    this.out.gain.setValueAtTime(0, now);
    this.out.gain.linearRampToValueAtTime(1, now + 2.5);
    this.nextSweep = now + 0.6;
    this.nextPulse = now + 0.6;
    this.timer = setInterval(() => this.schedule(), 120);
    this.schedule();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + 0.8);
    for (const s of this.sources) s.stop(now + 0.9);
    setTimeout(() => this.out.disconnect(), 1200);
  }

  setTension(on: boolean): void {
    if (on === this.tension) return;
    this.tension = on;
    // On repart du temps présent pour que le tempo change aussitôt.
    const now = this.ctx.currentTime;
    if (on) this.nextPulse = now + 0.05;
    this.nextSweep = Math.min(this.nextSweep, now + (on ? SWEEP / 2 : SWEEP));
  }

  private schedule(): void {
    const horizon = this.ctx.currentTime + LOOKAHEAD;
    while (this.nextSweep < horizon) {
      this.sweep(this.nextSweep, this.sweepIndex++);
      this.nextSweep += this.tension ? SWEEP / 2 : SWEEP;
    }
    if (this.tension) {
      while (this.nextPulse < horizon) {
        this.pulse(this.nextPulse);
        this.nextPulse += 1;
      }
    } else this.nextPulse = horizon;
  }

  private sweep(at: number, i: number): void {
    const ctx = this.ctx;
    // Changement d'accord : la nappe glisse doucement vers la nouvelle fondamentale.
    if (i % SWEEPS_PER_CHORD === 0) {
      const root = CHORDS[Math.floor(i / SWEEPS_PER_CHORD) % CHORDS.length]!;
      for (const { osc, ratio } of this.drone) osc.frequency.setTargetAtTime(root * ratio, at, 0.8);
    }

    // Le balayage passe : le souffle enfle puis retombe.
    const h = this.hissGain.gain;
    h.setValueAtTime(0.008, at);
    h.linearRampToValueAtTime(0.03, at + 0.25);
    h.exponentialRampToValueAtTime(0.008, at + 1.8);

    // Ping de sonar.
    const note = PING_NOTES[i % PING_NOTES.length]!;
    this.voice(note, at + 0.05, 2.2, 0.07, "sine", 0, this.pingIn);
    this.voice(note * 2, at + 0.05, 0.4, 0.012, "sine", 0, this.pingIn);

    // Contacts lointains : un ou deux échos furtifs, placés au hasard dans l'espace stéréo.
    if (Math.random() < 0.45) {
      const period = this.tension ? SWEEP / 2 : SWEEP;
      const when = at + 0.6 + Math.random() * (period - 1);
      const pan = Math.random() * 1.6 - 0.8;
      const f = [1975.5, 2349.3, 2637][Math.floor(Math.random() * 3)]!;
      this.voice(f, when, 0.18, 0.018, "sine", pan, this.pingIn);
      if (Math.random() < 0.5) this.voice(f, when + 0.12, 0.12, 0.01, "sine", pan, this.pingIn);
    }
  }

  /** Pulsation sourde en double battement, comme un cœur qui s'accélère. */
  private pulse(at: number): void {
    // Triangle plutôt que sinus : ses harmoniques gardent le battement audible sur un petit haut-parleur.
    this.voice(130, at, 0.24, 0.16, "triangle", 0, this.out, 55);
    this.voice(130, at + 0.2, 0.2, 0.09, "triangle", 0, this.out, 55);
  }

  private voice(freq: number, at: number, dur: number, gain: number, type: OscillatorType, pan: number, dest: AudioNode, to?: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    envelope(g.gain, at, 0.006, dur, gain);
    let node: AudioNode = o.connect(g);
    if (pan !== 0 && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      node = node.connect(p);
    }
    node.connect(dest);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
}
