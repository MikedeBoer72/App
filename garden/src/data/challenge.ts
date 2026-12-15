// The 12-week challenge (16 Dec 2026 – 10 Mar 2027): strength steps every
// three weeks, a KZBB target that rises 0.2 a day every week, and one more
// urgent callback slot filled every three weeks.

import { addDays, daysBetween, weekday } from './dates';
import type { State } from './store';

export const CHALLENGE = { start: '2026-12-16', end: '2027-03-10', weeks: 12 };

/** Urgent callback (TBA) slots every work morning. */
export const TBA_SLOTS = ['9:00', '9:30', '9:45', '10:00', '10:15', '10:30'];

/** Work days per week the weekly targets are based on (Mon–Sat). */
export const WORK_DAYS = 6;

export interface LiftStep {
  weight: number;
  reps: number;
  /** all 3 sets at this weight, not just the heavy set */
  allSets?: boolean;
}

export interface LiftGoal {
  id: string;
  name: string;
  start: string;
  bodyweight?: boolean;
  /** one step per 3-week block */
  steps: LiftStep[];
}

export const LIFTS: LiftGoal[] = [
  {
    id: 'incline-db-press',
    name: 'Incline DB press',
    start: '32 kg × 8',
    steps: [{ weight: 34, reps: 8 }, { weight: 36, reps: 8 }, { weight: 38, reps: 8 }, { weight: 40, reps: 8 }],
  },
  {
    // the machine goes up in 10 kg, so three jumps and then own it for all 3 sets
    id: 'leg-press',
    name: 'Leg press',
    start: '150 kg × 8',
    steps: [{ weight: 160, reps: 8 }, { weight: 170, reps: 8 }, { weight: 180, reps: 8 }, { weight: 180, reps: 8, allSets: true }],
  },
  {
    id: 'pull-up',
    name: 'Pull-ups',
    start: '6 reps',
    bodyweight: true,
    steps: [{ weight: 0, reps: 8 }, { weight: 2.5, reps: 8 }, { weight: 5, reps: 8 }, { weight: 10, reps: 8 }],
  },
];

export const KZBB_START = 1.3;
export const KZBB_PER_WEEK = 0.2;
export const KZBB_FLOOR = 3;
/** Filled urgent slots per day, per block (now 1–2, one more every 3 weeks). */
export const TBA_TARGETS = [2, 3, 4, 5];

/** Challenge week (1–12) for a date; 0 before it starts, 13 after it ends. */
export function weekOf(date: string): number {
  if (date < CHALLENGE.start) return 0;
  if (date > CHALLENGE.end) return CHALLENGE.weeks + 1;
  return Math.min(CHALLENGE.weeks, Math.floor(daysBetween(CHALLENGE.start, date) / 7) + 1);
}

/** 3-week block (0–3) for a challenge week. */
export const blockOf = (week: number) => Math.max(0, Math.min(3, Math.floor((week - 1) / 3)));

export const weekStart = (week: number) => addDays(CHALLENGE.start, (week - 1) * 7);
export const weekDates = (week: number) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(week), i));

/** Average KZBB per work day this week should reach. */
export const kzbbRate = (week: number) => Math.round((KZBB_START + KZBB_PER_WEEK * Math.min(week, CHALLENGE.weeks)) * 10) / 10;

/** How many KZBB tick the daily task. Rises with the challenge. */
export function kzbbDaily(date: string): number {
  const w = weekOf(date);
  if (w === 0) return 2;
  return Math.round(kzbbRate(w));
}

export const kzbbWeekTarget = (week: number) => Math.round(kzbbRate(week) * WORK_DAYS);
export const tbaDaily = (week: number) => TBA_TARGETS[blockOf(week)];
export const tbaWeekTarget = (week: number) => tbaDaily(week) * WORK_DAYS;

export const isWorkDay = (date: string) => weekday(date) !== 0;

export function kzbbCount(s: State, date: string): number {
  const d = s.days[date];
  if (!d) return 0;
  return d.kzbb ?? (d.done.kzbb ? kzbbDaily(date) : 0);
}

export const tbaCount = (s: State, date: string) => (s.days[date]?.tba ?? []).filter(Boolean).length;

export function weekTotals(s: State, week: number) {
  const dates = weekDates(week).filter((d) => d <= CHALLENGE.end);
  return {
    kzbb: dates.reduce((a, d) => a + kzbbCount(s, d), 0),
    tba: dates.reduce((a, d) => a + tbaCount(s, d), 0),
    workDays: dates.filter(isWorkDay).length,
  };
}

/** The date a running weekly total first reached its target, if it did. */
function reachedOn(s: State, week: number, count: (d: string) => number, target: number): string | null {
  let sum = 0;
  for (const d of weekDates(week)) {
    sum += count(d);
    if (sum >= target) return d;
  }
  return null;
}

/** Heavy-set result for a lift step: the first date it was hit (from the challenge start). */
export function stepHitOn(s: State, lift: LiftGoal, step: LiftStep): string | null {
  const keys = Object.keys(s.sessions).filter((k) => k >= CHALLENGE.start).sort();
  for (const k of keys) {
    const sets = (s.sessions[k].sets[lift.id] ?? []).filter((x) => x.reps != null);
    const ok = (x: { reps: number | null; weight: number | null }) => (x.reps ?? 0) >= step.reps && (x.weight ?? 0) >= step.weight;
    if (step.allSets ? sets.length >= 3 && sets.every(ok) : sets.some(ok)) return k;
  }
  return null;
}

/** Best heavy set (8+ reps) since the challenge started, as text. */
export function bestHeavySet(s: State, lift: LiftGoal): string | null {
  let best: { w: number; r: number } | null = null;
  for (const k of Object.keys(s.sessions)) {
    if (k < CHALLENGE.start) continue;
    for (const x of s.sessions[k].sets[lift.id] ?? []) {
      if (x.reps == null) continue;
      const w = x.weight ?? 0;
      if (lift.bodyweight && w === 0) {
        if (!best || (best.w === 0 && x.reps > best.r)) best = { w: 0, r: x.reps };
      } else if (x.reps >= 8 && (!best || w > best.w || (w === best.w && x.reps > best.r))) best = { w, r: x.reps };
    }
  }
  if (!best) return null;
  if (lift.bodyweight) return best.w ? `+${best.w} kg × ${best.r}` : `${best.r} reps`;
  return `${best.w} kg × ${best.r}`;
}

export function fmtStep(lift: LiftGoal, st: LiftStep): string {
  const w = lift.bodyweight ? (st.weight ? `+${st.weight} kg` : 'Bodyweight') : `${st.weight} kg`;
  return `${w} × ${st.reps}${st.allSets ? ' (all 3 sets)' : ''}`;
}

/** Steps reached per lift. A later step counts the earlier ones too. */
export function liftProgress(s: State) {
  return LIFTS.map((lift) => {
    const hits = lift.steps.map((st) => stepHitOn(s, lift, st));
    let reached = 0;
    hits.forEach((h, i) => {
      if (h) reached = i + 1;
    });
    return { lift, hits, reached };
  });
}

export const totalStones = () => LIFTS.reduce((a, l) => a + l.steps.length, 0);

export function stonesEarned(s: State): number {
  return liftProgress(s).reduce((a, p) => a + p.reached, 0);
}

/** All 12 strength steps and the KZBB floor of 3 a day in the final week. */
export function challengeComplete(s: State): boolean {
  return stonesEarned(s) === totalStones() && weekTotals(s, CHALLENGE.weeks).kzbb >= KZBB_FLOOR * WORK_DAYS;
}

export interface ChallengeReward {
  token: string;
  kind: 'beehive' | 'birdhouse' | 'stoneCircle';
  date: string;
  reason: string;
}

/** Garden items the challenge has earned. */
export function challengeRewards(s: State): ChallengeReward[] {
  const out: ChallengeReward[] = [];
  for (let w = 1; w <= CHALLENGE.weeks; w++) {
    const k = reachedOn(s, w, (d) => kzbbCount(s, d), kzbbWeekTarget(w));
    if (k) out.push({ token: `c:kzbb:${w}`, kind: 'beehive', date: k, reason: `Week ${w}: ${kzbbWeekTarget(w)} KZBB` });
    const t = reachedOn(s, w, (d) => tbaCount(s, d), tbaWeekTarget(w));
    if (t) out.push({ token: `c:tba:${w}`, kind: 'birdhouse', date: t, reason: `Week ${w}: ${tbaWeekTarget(w)} urgent slots` });
  }
  const first = liftProgress(s)
    .flatMap((p) => p.hits.filter(Boolean) as string[])
    .sort()[0];
  if (first) out.push({ token: 'c:circle', kind: 'stoneCircle', date: first, reason: 'Your strength challenge' });
  return out;
}
