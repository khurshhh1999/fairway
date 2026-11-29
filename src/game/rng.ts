// Tiny seeded RNG (mulberry32) with explicit state so the engine stays pure.

/** Returns [random in [0,1), nextState]. */
export function nextRandom(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) | 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

/** Fisher-Yates shuffle returning a new array and the advanced RNG state. */
export function shuffle<T>(items: readonly T[], state: number): [T[], number] {
  const arr = items.slice();
  let s = state;
  for (let i = arr.length - 1; i > 0; i--) {
    const [r, ns] = nextRandom(s);
    s = ns;
    const j = Math.floor(r * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return [arr, s];
}

/** Convenience: a stateful () => number generator from a seed (useful for tests / AI). */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    const [r, ns] = nextRandom(s);
    s = ns;
    return r;
  };
}
