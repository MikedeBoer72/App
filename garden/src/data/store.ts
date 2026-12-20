// App state, persistence, and everything derived from it (wins, streaks, inventory).

import {
  ALL_EXERCISES,
  AUTO_PLACED,
  ItemKind,
  LandmarkKind,
  Split,
  TASKS,
  TaskId,
  FlowerSpecies,
  landmarkForWin,
  tasksFor,
} from './config';
import { addDays, todayKey } from './dates';
import { rollPacket, type PacketResult, type Rarity } from './rewards';
import { TBA_SLOTS, challengeRewards, kzbbDaily } from './challenge';
import { DEFAULT_KCAL, DEFAULT_PROTEIN, FOOD_SINCE, isClean, sum, type Food, type FoodLog, type SavedMeal } from './food';

export interface SetEntry {
  reps: number | null;
  weight: number | null;
}

export interface Session {
  split: Split;
  /** exerciseId -> sets */
  sets: Record<string, SetEntry[]>;
  finished: boolean;
}

export interface DayEntry {
  done: Partial<Record<TaskId, boolean>>;
  reflection?: string;
  /** KZBB sales closed that day */
  kzbb?: number;
  /** urgent callback slots filled, one per morning slot */
  tba?: boolean[];
  /** food eaten that day */
  food?: FoodLog[];
  /** morning weigh-in, kg */
  weight?: number;
}

export interface Placed {
  token: string;
  kind: ItemKind;
  species?: FlowerSpecies;
  x: number;
  z: number;
  rot: number;
  seed: number;
  at: number; // timestamp placed
  rarity?: Rarity;
}

export type TimeOfDay = 'live' | 'morning' | 'day' | 'evening' | 'night';
export type SeasonSetting = 'live' | 'spring' | 'summer' | 'autumn' | 'winter';

export interface State {
  version: 1;
  startDate: string;
  days: Record<string, DayEntry>;
  sessions: Record<string, Session>;
  placed: Placed[];
  /** Seed-packet tokens that have been opened. */
  opened: string[];
  /** your own foods: quick adds you saved and scanned products */
  foods: Food[];
  savedMeals: SavedMeal[];
  settings: {
    timeOfDay: TimeOfDay;
    quality: 'high' | 'battery';
    season: SeasonSetting;
    sound: boolean;
    kcal: number;
    protein: number;
    view: 'first' | 'third';
    skin: string;
  };
}

const KEY = 'bloom-garden/v1';

function fresh(): State {
  return {
    version: 1,
    startDate: todayKey(),
    days: {},
    sessions: {},
    placed: [],
    opened: [],
    foods: [],
    savedMeals: [],
    settings: { timeOfDay: 'live', quality: 'high', season: 'live', sound: true, kcal: DEFAULT_KCAL, protein: DEFAULT_PROTEIN, view: 'first', skin: 'gardener' },
  };
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as State;
      const f = fresh();
      return { ...f, ...s, opened: s.opened ?? [], foods: s.foods ?? [], savedMeals: s.savedMeals ?? [], settings: { ...f.settings, ...s.settings } };
    }
  } catch {
    /* storage blocked or corrupt: start fresh */
  }
  return fresh();
}

type Listener = (s: State) => void;

class Store {
  state: State = load();
  private listeners = new Set<Listener>();
  private saveTimer = 0;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  update(mut: (s: State) => void) {
    mut(this.state);
    this.persist();
    this.listeners.forEach((l) => l(this.state));
  }

  private persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveNow(), 150);
  }

  saveNow() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      /* ignore */
    }
  }

  replace(s: State) {
    this.state = s;
    this.saveNow();
    this.listeners.forEach((l) => l(this.state));
  }

  // ----- Tasks -----

  day(key: string): DayEntry {
    return this.state.days[key] ?? { done: {} };
  }

  setTask(key: string, id: TaskId, value: boolean) {
    this.update((s) => {
      const d = (s.days[key] ??= { done: {} });
      d.done[id] = value;
    });
  }

  /** Set the KZBB count; the task ticks itself once the day's target is reached. */
  setKzbb(key: string, n: number) {
    this.update((s) => {
      const d = (s.days[key] ??= { done: {} });
      d.kzbb = Math.max(0, Math.min(99, n));
      d.done.kzbb = d.kzbb >= kzbbDaily(key);
    });
  }

  toggleTba(key: string, i: number) {
    this.update((s) => {
      const d = (s.days[key] ??= { done: {} });
      const arr = (d.tba ??= TBA_SLOTS.map(() => false));
      arr[i] = !arr[i];
    });
  }

  // ----- Food -----

  /** Change a day's food log; "Ate clean" follows it from FOOD_SINCE on. */
  editFood(key: string, mut: (log: FoodLog[], s: State) => void) {
    this.update((s) => {
      const d = (s.days[key] ??= { done: {} });
      const log = (d.food ??= []);
      mut(log, s);
      recomputeClean(s, key);
    });
  }

  setTargets(kcal: number, protein: number) {
    this.update((s) => {
      s.settings.kcal = kcal;
      s.settings.protein = protein;
      recomputeClean(s, todayKey());
    });
  }

  setWeight(key: string, kg: number | null) {
    this.update((s) => {
      const d = (s.days[key] ??= { done: {} });
      if (kg == null) delete d.weight;
      else d.weight = kg;
    });
  }

  setReflection(key: string, text: string) {
    this.update((s) => {
      const d = (s.days[key] ??= { done: {} });
      d.reflection = text;
    });
  }

  // ----- Workouts -----

  session(key: string): Session | undefined {
    return this.state.sessions[key];
  }

  ensureSession(key: string, split: Split): Session {
    const existing = this.state.sessions[key];
    if (existing && existing.split === split) return existing;
    const s: Session = { split, sets: {}, finished: false };
    this.update((st) => {
      st.sessions[key] = s;
    });
    return s;
  }

  setSet(key: string, exId: string, idx: number, field: keyof SetEntry, value: number | null) {
    this.update((s) => {
      const sess = s.sessions[key];
      if (!sess) return;
      const arr = (sess.sets[exId] ??= []);
      while (arr.length <= idx) arr.push({ reps: null, weight: null });
      arr[idx][field] = value;
    });
  }

  /** Most recent session before `key` that contains data for an exercise. */
  lastFor(exId: string, beforeKey: string): { date: string; sets: SetEntry[] } | null {
    const keys = Object.keys(this.state.sessions)
      .filter((k) => k < beforeKey)
      .sort()
      .reverse();
    for (const k of keys) {
      const sets = this.state.sessions[k].sets[exId];
      if (sets && sets.some((x) => x.reps != null)) return { date: k, sets };
    }
    return null;
  }

  /** All sessions that logged this exercise, oldest first. */
  historyFor(exId: string): { date: string; sets: SetEntry[] }[] {
    return Object.keys(this.state.sessions)
      .sort()
      .map((k) => ({ date: k, sets: (this.state.sessions[k].sets[exId] ?? []).filter((x) => x.reps != null) }))
      .filter((h) => h.sets.length > 0);
  }

  // ----- Garden -----

  place(p: Omit<Placed, 'at'>) {
    this.update((s) => {
      s.placed.push({ ...p, at: Date.now() });
    });
  }

  /** Open a packet; flowers arrive already planted at `spot`. */
  openPacket(token: string, spot: { x: number; z: number } | null, res: PacketResult, seed: number) {
    this.update((s) => {
      if (!s.opened.includes(token)) s.opened.push(token);
      if (res.kind === 'flower' && spot) {
        s.placed.push({ token, kind: 'flower', species: res.species, rarity: res.rarity, x: spot.x, z: spot.z, rot: Math.random() * Math.PI * 2, seed, at: Date.now() });
      }
    });
  }

  /** Undo the last hand-placed item (auto-planted flowers stay). */
  undoLastPlace(): Placed | undefined {
    let removed: Placed | undefined;
    this.update((s) => {
      for (let i = s.placed.length - 1; i >= 0; i--) {
        if (!AUTO_PLACED.includes(s.placed[i].kind)) {
          removed = s.placed.splice(i, 1)[0];
          break;
        }
      }
    });
    return removed;
  }
}

export const store = new Store();

/** True when "Ate clean" is decided by the food log on this day. */
export const cleanIsAuto = (key: string) => key >= FOOD_SINCE && tasksFor(key).includes('clean');

function recomputeClean(s: State, key: string) {
  if (!cleanIsAuto(key)) return;
  const d = (s.days[key] ??= { done: {} });
  d.done.clean = isClean(sum(d.food ?? []), s.settings.kcal, s.settings.protein);
}

// ---------- Derived values ----------

export function isWon(s: State, key: string): boolean {
  const d = s.days[key];
  if (!d) return false;
  return tasksFor(key).every((t) => d.done[t]);
}

export function wonDays(s: State): string[] {
  return Object.keys(s.days)
    .filter((k) => isWon(s, k))
    .sort();
}

/**
 * Did nothing at all yesterday (after the start date)? Then today is stormy,
 * until you win today, which brings a rainbow. A day with at least one task
 * done keeps the sky clear. Nothing in the garden is ever lost.
 */
export function weatherFor(s: State, today: string): 'clear' | 'storm' | 'rainbow' {
  const y = addDays(today, -1);
  if (y < s.startDate) return 'clear';
  const done = s.days[y]?.done ?? {};
  const anyDone = tasksFor(y).some((t) => done[t]);
  if (anyDone) return 'clear';
  return isWon(s, today) ? 'rainbow' : 'storm';
}

export function currentStreak(s: State): number {
  let k = todayKey();
  if (!isWon(s, k)) k = addDays(k, -1); // today still in progress
  let n = 0;
  while (isWon(s, k)) {
    n++;
    k = addDays(k, -1);
  }
  return n;
}

export function bestStreak(s: State): number {
  const won = wonDays(s);
  let best = 0;
  let run = 0;
  let prev = '';
  for (const k of won) {
    run = prev && addDays(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

export interface Token {
  token: string;
  kind: ItemKind;
  species?: FlowerSpecies;
  date: string;
  reason: string;
}

/** Everything ever earned. Unchecking a task removes its token. */
export function earnedTokens(s: State): Token[] {
  const out: Token[] = [];
  const keys = Object.keys(s.days).sort();
  let winCount = 0;
  for (const k of keys) {
    const d = s.days[k];
    for (const t of tasksFor(k)) {
      if (d.done[t]) {
        out.push({ token: `f:${k}:${t}`, kind: 'flower', species: TASKS[t].flower, date: k, reason: TASKS[t].title });
      }
    }
    if (isWon(s, k)) {
      winCount++;
      const kind: LandmarkKind = landmarkForWin(winCount);
      out.push({ token: `w:${winCount}`, kind, date: k, reason: `Won day #${winCount}` });
    }
  }
  for (const r of challengeRewards(s)) out.push(r);
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Unopened seed packets (one per ticked task). */
export function packets(s: State): Token[] {
  const opened = new Set([...s.opened, ...s.placed.map((p) => p.token)]);
  return earnedTokens(s).filter((t) => t.kind === 'flower' && !opened.has(t.token));
}

/** Big items waiting to be placed by hand: won-day landmarks and golden trees. */
export function inventory(s: State): Token[] {
  const used = new Set(s.placed.map((p) => p.token));
  const opened = new Set(s.opened);
  const out: Token[] = [];
  for (const t of earnedTokens(s)) {
    if (used.has(t.token)) continue;
    if (!AUTO_PLACED.includes(t.kind)) out.push(t);
    else if (opened.has(t.token) && rollPacket(t.token, t.species!).kind === 'goldenTree') {
      out.push({ token: t.token, kind: 'goldenTree', date: t.date, reason: 'Legendary seed packet' });
    }
  }
  return out;
}

/** Challenge items that place themselves (beehives, birdhouses) and are not in the garden yet. */
export function autoPending(s: State): Token[] {
  const used = new Set(s.placed.map((p) => p.token));
  return earnedTokens(s).filter((t) => t.kind !== 'flower' && AUTO_PLACED.includes(t.kind) && !used.has(t.token));
}

/** Results discovered so far, for the collection book. */
export function discovered(s: State): PacketResult[] {
  const opened = new Set([...s.opened, ...s.placed.map((p) => p.token)]);
  return earnedTokens(s)
    .filter((t) => t.kind === 'flower' && opened.has(t.token))
    .map((t) => {
      const placed = s.placed.find((p) => p.token === t.token);
      // flowers planted before packets existed count as common
      if (placed && !placed.rarity && !s.opened.includes(t.token)) return { kind: 'flower', species: t.species!, rarity: 'common' } as PacketResult;
      return rollPacket(t.token, t.species!);
    });
}

// ---------- Workout maths ----------

/** Epley estimated one-rep max. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0) return 0;
  return weight * (1 + reps / 30);
}

export interface SessionSummary {
  date: string;
  topWeight: number;
  topReps: number; // reps at top weight
  bestE1rm: number;
  totalReps: number;
  volume: number;
}

export function summarize(h: { date: string; sets: SetEntry[] }): SessionSummary {
  let topWeight = 0;
  let topReps = 0;
  let bestE1rm = 0;
  let totalReps = 0;
  let volume = 0;
  for (const st of h.sets) {
    const r = st.reps ?? 0;
    const w = st.weight ?? 0;
    totalReps += r;
    volume += r * w;
    if (w > topWeight || (w === topWeight && r > topReps)) {
      topWeight = w;
      topReps = r;
    }
    bestE1rm = Math.max(bestE1rm, e1rm(w, r));
  }
  return { date: h.date, topWeight, topReps, bestE1rm, totalReps, volume };
}

export function exerciseById(id: string) {
  return ALL_EXERCISES.find((e) => e.id === id);
}
