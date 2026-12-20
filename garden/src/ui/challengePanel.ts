// Markup for the 12-week challenge: the KZBB counter and callback slots on
// Today, the summary card, the full overview in Progress, and workout targets.

import {
  CHALLENGE,
  KZBB_FLOOR,
  LIFTS,
  TBA_SLOTS,
  blockOf,
  bestHeavySet,
  challengeComplete,
  fmtStep,
  isWorkDay,
  kzbbCount,
  kzbbDaily,
  kzbbRate,
  kzbbWeekTarget,
  liftProgress,
  stonesEarned,
  tbaCount,
  tbaDaily,
  tbaWeekTarget,
  totalStones,
  weekOf,
  weekStart,
  weekTotals,
} from '../data/challenge';
import { FLOWER_COLORS, FLOWER_NAMES, TASKS } from '../data/config';
import { addDays, daysBetween, shortDate, todayKey } from '../data/dates';
import { type State } from '../data/store';

const LIFT_COLORS = ['#e8a15a', '#8fcf6e', '#7fb3ff'];

const inChallenge = (day: string) => day >= CHALLENGE.start && day <= CHALLENGE.end;

const bar = (label: string, val: number, target: number, color: string) => {
  const pct = Math.min(100, target ? (val / target) * 100 : 0);
  return `<div class="cbar"><div class="cbar-top"><span>${label}</span><b>${val}<span class="muted"> / ${target}</span></b></div>
    <div class="cbar-track"><i style="width:${pct}%;background:${color}"></i></div></div>`;
};

/** The KZBB task as a counter: it ticks itself at the day's target. */
export function kzbbCard(s: State, day: string): string {
  const n = kzbbCount(s, day);
  const target = kzbbDaily(day);
  const done = n >= target || !!s.days[day]?.done.kzbb;
  const w = weekOf(day);
  const t = TASKS.kzbb;
  const week = w >= 1 && w <= CHALLENGE.weeks ? weekTotals(s, w) : null;
  const hint = week
    ? `Challenge week ${w}: ${week.kzbb} / ${kzbbWeekTarget(w)} this week (${kzbbRate(w)} a day).`
    : t.hint;
  return `
    <div class="card" style="padding:0">
      <div class="task ${done ? 'done' : ''}">
        <span class="check">${done ? '✓' : ''}</span>
        <span style="flex:1">
          <div class="task-title">${target}+ KZBB sales</div>
          <div class="task-hint">${hint}</div>
          <div class="flower-tag"><i class="swatch" style="background:${FLOWER_COLORS[t.flower]}"></i>${done ? 'Earned' : 'Earns'} a seed packet · ${FLOWER_NAMES[t.flower].toLowerCase()}</div>
        </span>
      </div>
      <div class="counter big">
        <button data-kzbb="-1" aria-label="One less" ${n <= 0 ? 'disabled' : ''}>−</button>
        <b>${n}<small>today</small></b>
        <button data-kzbb="1" aria-label="One more">+</button>
      </div>
    </div>`;
}

/** Tap-to-fill urgent callback slots (work days during the challenge). */
export function tbaCard(s: State, day: string): string {
  if (!inChallenge(day) || !isWorkDay(day)) return '';
  const w = weekOf(day);
  const filled = s.days[day]?.tba ?? [];
  const n = tbaCount(s, day);
  const target = tbaDaily(w);
  return `
    <div class="card">
      <div class="row">
        <div style="flex:1">
          <div class="task-title">Urgent callback slots</div>
          <div class="task-hint">Fill ${target} of 6 this morning. ${weekTotals(s, w).tba} / ${tbaWeekTarget(w)} this week.</div>
        </div>
        <b class="slot-count ${n >= target ? 'hit' : ''}">${n}/${target}</b>
      </div>
      <div class="slots">${TBA_SLOTS.map((t, i) => `<button class="slot ${filled[i] ? 'on' : ''}" data-tba="${i}">${t}</button>`).join('')}</div>
    </div>`;
}

/** Compact summary at the top of Today. */
export function challengeCard(s: State, day: string): string {
  if (day !== todayKey()) return '';
  if (day < CHALLENGE.start) {
    const d = daysBetween(day, CHALLENGE.start);
    return `<button class="card challenge-card" data-goto="progress">
      <div class="challenge-kicker">12-week challenge</div>
      <div class="task-title">Starts ${d === 1 ? 'tomorrow' : `in ${d} days`}: ${shortDate(CHALLENGE.start)} – ${shortDate(CHALLENGE.end)}</div>
      <div class="task-hint">Incline 40 kg × 8 · Leg press 180 kg × 8 · Pull-ups +10 kg × 8 · ${KZBB_FLOOR}+ KZBB a day. Tap for the plan.</div>
    </button>`;
  }
  if (day > CHALLENGE.end) {
    return `<button class="card challenge-card" data-goto="progress"><div class="challenge-kicker">12-week challenge</div>
      <div class="task-title">${challengeComplete(s) ? 'Completed. The monument stands.' : 'Finished. See how far you came.'}</div></button>`;
  }
  const w = weekOf(day);
  const t = weekTotals(s, w);
  return `
    <button class="card challenge-card" data-goto="progress">
      <div class="row"><div class="challenge-kicker" style="flex:1">12-week challenge · week ${w} of ${CHALLENGE.weeks}</div><span class="muted">Details →</span></div>
      ${bar('KZBB this week', t.kzbb, kzbbWeekTarget(w), 'var(--gold)')}
      ${bar('Urgent slots this week', t.tba, tbaWeekTarget(w), '#7fb3ff')}
      ${bar('Strength steps', stonesEarned(s), totalStones(), '#8fcf6e')}
    </button>`;
}

/** One line under a challenge lift in the workout log. */
export function liftTarget(s: State, exId: string): string {
  const idx = LIFTS.findIndex((l) => l.id === exId);
  if (idx < 0 || todayKey() < addDays(CHALLENGE.start, -7)) return '';
  const p = liftProgress(s)[idx];
  if (p.reached >= p.lift.steps.length) return `<div class="lift-target hit">Challenge goal reached ✓</div>`;
  const step = p.lift.steps[p.reached];
  return `<div class="lift-target" style="--lc:${LIFT_COLORS[idx]}">Challenge step ${p.reached + 1}/4: <b>${fmtStep(p.lift, step)}</b></div>`;
}

/** Full overview at the top of Progress. */
export function challengeOverview(s: State): string {
  const today = todayKey();
  const w = weekOf(today);
  const live = w >= 1 && w <= CHALLENGE.weeks;
  const block = live ? blockOf(w) : 0;
  const daysLeft = Math.max(0, daysBetween(today, CHALLENGE.end));
  const status =
    today < CHALLENGE.start
      ? `Starts ${shortDate(CHALLENGE.start)}`
      : live
        ? `Week ${w} of ${CHALLENGE.weeks} · ${daysLeft} days left`
        : 'Finished';

  const lifts = liftProgress(s)
    .map((p, i) => {
      const best = bestHeavySet(s, p.lift);
      const behind = live && p.reached < block; // a step from an earlier block still open
      const chips = p.lift.steps
        .map((st, j) => {
          const on = j < p.reached;
          const cur = live && j === block && !on;
          return `<span class="step ${on ? 'on' : ''} ${cur ? 'cur' : ''}" title="Weeks ${j * 3 + 1}–${j * 3 + 3}">${p.lift.bodyweight ? (st.weight ? `+${st.weight}` : 'BW') : st.weight}${st.allSets ? ' all' : ''}</span>`;
        })
        .join('');
      return `
        <div class="lift" style="--lc:${LIFT_COLORS[i]}">
          <div class="row"><b style="flex:1">${p.lift.name}</b><span class="muted">${best ? `Best: ${best}` : `Start: ${p.lift.start}`}</span></div>
          <div class="steps">${chips}</div>
          ${behind ? `<div class="muted" style="font-size:12px;margin-top:4px">Step ${p.reached + 1} is behind schedule. Hit it before moving on.</div>` : ''}
        </div>`;
    })
    .join('');

  const cur = live ? weekTotals(s, w) : null;
  const beehives = s.placed.filter((p) => p.kind === 'beehive').length;
  const birdhouses = s.placed.filter((p) => p.kind === 'birdhouse').length;

  return `
    <div class="card challenge">
      <div class="challenge-kicker">12-week challenge · ${shortDate(CHALLENGE.start)} – ${shortDate(CHALLENGE.end)}</div>
      <h3 style="margin:4px 0 2px">${status}</h3>
      <p class="muted" style="margin:0 0 12px">Every 3 weeks a step up. Hit a step with an 8-rep heavy set and a stone rises in your stone circle.</p>
      ${lifts}
      ${cur ? `<p class="muted" style="margin:8px 0 0">This week: <b style="color:var(--ink)">${cur.kzbb} / ${kzbbWeekTarget(w)}</b> KZBB · <b style="color:var(--ink)">${cur.tba} / ${tbaWeekTarget(w)}</b> urgent slots.</p>` : ''}
      <button class="link" data-goto="sales">KZBB chart and callback slots in Sales →</button>
      <div class="tiles" style="margin-top:12px">
        <div class="tile"><b>${stonesEarned(s)}/${totalStones()}</b><span>Standing stones</span></div>
        <div class="tile"><b>${beehives}</b><span>Beehives (KZBB weeks)</span></div>
        <div class="tile"><b>${birdhouses}</b><span>Birdhouses (slot weeks)</span></div>
        <div class="tile"><b>${challengeComplete(s) ? '✓' : '–'}</b><span>Monument</span></div>
      </div>
    </div>`;
}

/** The facts to reflect on, above the Sunday journal. */
export function reflectFacts(s: State, day: string): string {
  if (!inChallenge(day)) return '';
  const w = weekOf(day);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(day, -i));
  const kz = last7.reduce((a, d) => a + kzbbCount(s, d), 0);
  const tb = last7.reduce((a, d) => a + tbaCount(s, d), 0);
  return `<div class="reflect-facts">Last 7 days: <b>${kz}</b> KZBB (target ${kzbbWeekTarget(w)}) · <b>${tb}</b> urgent slots (target ${tbaWeekTarget(w)}) · <b>${stonesEarned(s)}/${totalStones()}</b> strength steps</div>`;
}

/** Week-by-week KZBB bars against the rising target. */
function weeksChart(s: State): string {
  const today = todayKey();
  const weeks = Array.from({ length: CHALLENGE.weeks }, (_, i) => i + 1);
  const maxV = Math.max(...weeks.map((k) => Math.max(kzbbWeekTarget(k), weekTotals(s, k).kzbb)));
  const cols = weeks
    .map((k) => {
      const t = weekTotals(s, k);
      const future = weekStart(k) > today;
      const hit = t.kzbb >= kzbbWeekTarget(k);
      return `<div class="wk ${future ? 'future' : ''}" title="Week ${k}: ${t.kzbb} / ${kzbbWeekTarget(k)}">
        <div class="wk-col"><i class="wk-target" style="bottom:${(kzbbWeekTarget(k) / maxV) * 100}%"></i><i class="wk-bar ${hit ? 'hit' : ''}" style="height:${(t.kzbb / maxV) * 100}%"></i></div>
        <span>${k}</span></div>`;
    })
    .join('');

  return `<div class="weeks">${cols}</div>`;
}

/** The KZBB task on Today: status only, logging happens in Sales. */
export function kzbbRow(s: State, day: string): string {
  const n = kzbbCount(s, day);
  const target = kzbbDaily(day);
  const done = n >= target || !!s.days[day]?.done.kzbb;
  const t = TASKS.kzbb;
  return `
    <div class="card" style="padding:0">
      <button class="task ${done ? 'done' : ''}" data-goto="sales">
        <span class="check">${done ? '✓' : ''}</span>
        <span style="flex:1">
          <div class="task-title">${target}+ KZBB sales</div>
          <div class="task-hint">${n} today. Log deals in Sales →</div>
          <div class="flower-tag"><i class="swatch" style="background:${FLOWER_COLORS[t.flower]}"></i>${done ? 'Earned' : 'Earns'} a seed packet · ${FLOWER_NAMES[t.flower].toLowerCase()}</div>
        </span>
        <b class="slot-count ${done ? 'hit' : ''}">${n}/${target}</b>
      </button>
    </div>`;
}

/** The Sales tab. */
export function sales(s: State, day: string, dayNav: string): string {
  const w = weekOf(day);
  const live = w >= 1 && w <= CHALLENGE.weeks;
  const t = live ? weekTotals(s, w) : null;
  const recent = Array.from({ length: 14 }, (_, i) => addDays(todayKey(), -i))
    .filter((d) => isWorkDay(d))
    .map((d) => {
      const n = kzbbCount(s, d);
      const target = kzbbDaily(d);
      const slots = tbaCount(s, d);
      return `<div class="hist-row"><span>${shortDate(d)}</span><b class="${n >= target ? 'hit' : ''}">${n} KZBB</b><span class="muted">${inChallenge(d) ? `${slots} slots` : ''}</span></div>`;
    })
    .join('');
  return `
    <div class="row">
      <div style="flex:1"><h2>Sales</h2><p class="sub" style="margin:0">${day === todayKey() ? 'Today' : shortDate(day)} · ${kzbbDaily(day)} KZBB is the target</p></div>
      ${dayNav}
    </div>
    <div style="height:12px"></div>
    ${kzbbCard(s, day)}
    ${tbaCard(s, day)}
    ${
      t
        ? `<div class="card">
            <div class="challenge-kicker">Challenge week ${w} of ${CHALLENGE.weeks}</div>
            ${bar('KZBB this week', t.kzbb, kzbbWeekTarget(w), 'var(--gold)')}
            ${bar('Urgent slots this week', t.tba, tbaWeekTarget(w), '#7fb3ff')}
          </div>`
        : ''
    }
    <h3>KZBB per week</h3>
    <p class="muted" style="margin:-4px 0 8px">Target rises 0.2 a day every week: ${kzbbRate(1)} a day in week 1 → ${kzbbRate(CHALLENGE.weeks)} in week 12. Floor: ${KZBB_FLOOR}.</p>
    <div class="card">${weeksChart(s)}</div>
    <h3>Last two weeks</h3>
    <div class="card hist">${recent}</div>`;
}
