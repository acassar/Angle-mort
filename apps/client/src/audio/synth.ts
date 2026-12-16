/** Attaque linéaire puis extinction exponentielle (naturelle à l'oreille). */
export function envelope(p: AudioParam, at: number, attack: number, dur: number, peak: number): void {
  p.setValueAtTime(0.0001, at);
  p.linearRampToValueAtTime(peak, at + attack);
  p.exponentialRampToValueAtTime(0.0001, at + Math.max(dur, attack + 0.01));
}
