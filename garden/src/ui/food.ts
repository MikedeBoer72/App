// The Food tab and its "add food" sheet: search, home-cooked plates, quick
// add, saved meals, barcode scanning and the morning weigh-in.

import { addDays, shortDate, todayKey } from '../data/dates';
import {
  BASIC_FOODS,
  FOOD_SINCE,
  HOME_FOODS,
  MEALS,
  cleanRange,
  lookupBarcode,
  macrosFor,
  sum,
  uid,
  type Food,
  type FoodLog,
  type Macros,
  type Meal,
} from '../data/food';
import { cleanIsAuto, isWon, store, type State } from '../data/store';
import { esc } from './panels';

const HEIGHT_CM = 186;
const AGE = 20;

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function latestWeight(s: State, upTo = todayKey()): number | null {
  const keys = Object.keys(s.days).filter((k) => k <= upTo && s.days[k].weight).sort();
  return keys.length ? s.days[keys[keys.length - 1]].weight! : null;
}

/** Mifflin–St Jeor × activity for training 6 days a week. */
export function maintenance(kg: number) {
  const bmr = 10 * kg + 6.25 * HEIGHT_CM - 5 * AGE + 5;
  return { lo: Math.round((bmr * 1.5) / 50) * 50, hi: Math.round((bmr * 1.6) / 50) * 50 };
}

function weightTrend(s: State): string {
  const avg = (from: number, to: number) => {
    const v = Array.from({ length: to - from }, (_, i) => s.days[addDays(todayKey(), -(from + i))]?.weight).filter((x): x is number => !!x);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const now = avg(0, 7);
  const before = avg(7, 14);
  if (now == null) return 'Weigh in every morning after the toilet, before eating. One number means little; the weekly average tells the truth.';
  if (before == null) return `7-day average: <b>${now.toFixed(1)} kg</b>. Next week you'll see your trend.`;
  const d = now - before;
  const verdict =
    d > 0.5
      ? 'Faster than a lean bulk needs. Drop ~200 kcal.'
      : d >= 0.15
        ? 'Right on track for a lean bulk.'
        : d > -0.15
          ? 'Flat. Add ~200 kcal if strength stalls.'
          : 'Going down: you are eating below maintenance. Add ~300 kcal.';
  return `7-day average <b>${now.toFixed(1)} kg</b> (${d >= 0 ? '+' : ''}${d.toFixed(2)} kg/week). ${verdict}`;
}

function ring(val: number, target: number) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, target ? val / target : 0);
  const over = val > target * 1.1;
  return `<svg class="ring" viewBox="0 0 110 110" aria-hidden="true">
    <circle cx="55" cy="55" r="${r}" class="ring-bg"/>
    <circle cx="55" cy="55" r="${r}" class="ring-fg ${over ? 'over' : ''}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}"/>
  </svg>`;
}

const amountLabel = (x: { amount: number; unit: 'g' | 'portion' }) => (x.unit === 'g' ? `${Math.round(x.amount)} g` : `${x.amount}×`);

export function food(s: State, day: string, nav: string): string {
  const log = s.days[day]?.food ?? [];
  const tot = sum(log);
  const { kcal, protein } = s.settings;
  const r = cleanRange(kcal, protein);
  const auto = cleanIsAuto(day);
  const clean = !!s.days[day]?.done.clean;
  const status = auto
    ? clean
      ? `<b style="color:var(--sage)">✓ Ate clean.</b> In range and protein hit.`
      : `"Ate clean" ticks itself at <b>${fmt(r.lo)}–${fmt(r.hi)} kcal</b> with <b>${r.p} g+ protein</b>.`
    : day < FOOD_SINCE
      ? `"Ate clean" logs itself from ${shortDate(FOOD_SINCE)}.`
      : 'No "Ate clean" task today. Logging still counts.';

  const meals = MEALS.map((m) => {
    const items = log.filter((x) => x.meal === m.id);
    const t = sum(items);
    return `
      <div class="card meal">
        <div class="row">
          <b style="flex:1">${m.name}</b>
          <span class="muted">${items.length ? `${fmt(t.kcal)} kcal · ${Math.round(t.p)} g P` : ''}</span>
          <button class="btn ghost sm" data-food-add="${m.id}">+ Add</button>
        </div>
        ${items
          .map(
            (x) => `<div class="food-row">
              <span class="food-name">${esc(x.name)}<small>${amountLabel(x)}</small></span>
              <span class="food-num">${fmt(x.kcal)}<small>${Math.round(x.p)} g P</small></span>
              <button class="food-del" data-food-del="${x.id}" aria-label="Remove">×</button>
            </div>`,
          )
          .join('')}
        ${items.length > 1 ? `<button class="link" data-food-save="${m.id}">Save as a meal for one-tap logging</button>` : ''}
      </div>`;
  }).join('');

  const w = latestWeight(s) ?? 83;
  const mt = maintenance(w);
  const todayW = s.days[day]?.weight;

  return `
    <div class="row">
      <div style="flex:1"><h2>Food</h2><p class="sub" style="margin:0">${day === todayKey() ? 'Today' : shortDate(day)} · lean bulk</p></div>
      ${nav}
    </div>
    <div style="height:12px"></div>
    <div class="card food-sum">
      <div class="ring-wrap">${ring(tot.kcal, kcal)}<div class="ring-txt"><b>${fmt(tot.kcal)}</b><span>of ${fmt(kcal)} kcal</span></div></div>
      <div style="flex:1;min-width:0">
        <div class="cbar" style="margin-top:0"><div class="cbar-top"><span>Protein</span><b>${Math.round(tot.p)}<span class="muted"> / ${protein} g</span></b></div>
          <div class="cbar-track"><i style="width:${Math.min(100, (tot.p / protein) * 100)}%;background:var(--sage)"></i></div></div>
        <div class="macro-line">Carbs <b>${Math.round(tot.c)} g</b> · Fat <b>${Math.round(tot.f)} g</b></div>
        <div class="macro-line">${fmt(Math.max(0, kcal - tot.kcal))} kcal and ${Math.max(0, Math.round(protein - tot.p))} g protein to go</div>
      </div>
    </div>
    <p class="muted" style="margin:-2px 2px 12px">${status}</p>
    ${meals}
    <h3>Weigh-in</h3>
    <div class="card">
      <div class="row">
        <span style="flex:1">Morning weight</span>
        <input class="num-in" inputmode="decimal" data-food-weight value="${todayW ?? ''}" placeholder="${w.toFixed(1)}" aria-label="Weight in kg"> <span class="muted">kg</span>
      </div>
      <p class="muted" style="margin:10px 0 0">${weightTrend(s)}</p>
    </div>
    <h3>Targets</h3>
    <div class="card">
      <div class="row"><span style="flex:1">Calories</span><input class="num-in" inputmode="numeric" data-target="kcal" value="${kcal}"> <span class="muted">kcal</span></div>
      <div class="row" style="margin-top:8px"><span style="flex:1">Protein</span><input class="num-in" inputmode="numeric" data-target="protein" value="${protein}"> <span class="muted">g</span></div>
      <p class="muted" style="margin:10px 0 0">At ${w.toFixed(1)} kg, ${HEIGHT_CM} cm, ${AGE} and training 6× a week, maintenance is about <b>${fmt(mt.lo)}–${fmt(mt.hi)} kcal</b>. A lean bulk is roughly 200–300 above that. Protein: about 1.8 g per kg. Let the weekly weigh-in trend decide whether to adjust.</p>
    </div>`;
}

// ---------- The add-food sheet ----------

type View =
  | { v: 'search'; meal: Meal }
  | { v: 'amount'; meal: Meal; food: Food }
  | { v: 'quick'; meal: Meal; barcode?: string; note?: string }
  | { v: 'scan'; meal: Meal; status?: string };

let view: View | null = null;
let stopScan: (() => void) | null = null;
let ctx: { day: () => string; toast: (m: string) => void; afterFood: (day: string, cleanBefore: boolean, wonBefore: boolean) => void };

const modal = () => document.getElementById('modal')!;
const mealName = (m: Meal) => MEALS.find((x) => x.id === m)!.name.toLowerCase();

function allFoods(s: State): Food[] {
  return [...s.foods, ...HOME_FOODS, ...BASIC_FOODS];
}

/** Recently logged foods, newest first, as reusable foods. */
function recents(s: State): Food[] {
  const out: Food[] = [];
  const seen = new Set<string>();
  const known = new Map(allFoods(s).map((f) => [f.id, f]));
  for (let i = 0; i < 21; i++) {
    const log = s.days[addDays(todayKey(), -i)]?.food ?? [];
    for (const x of [...log].reverse()) {
      const key = x.foodId ?? x.name;
      if (seen.has(key)) continue;
      seen.add(key);
      const f = x.foodId ? known.get(x.foodId) : null;
      if (f) out.push(f);
      else if (x.amount > 0)
        out.push({ id: `r-${key}`, name: x.name, unit: 'portion', serving: 1, portionName: '1 portion', kcal: x.kcal / x.amount, p: x.p / x.amount, c: x.c / x.amount, f: x.f / x.amount, group: 'mine' });
      if (out.length >= 8) return out;
    }
  }
  return out;
}

function per(f: Food) {
  return f.unit === 'g' ? `per 100 g: ${fmt(f.kcal)} kcal · ${f.p} g P` : `${f.portionName ?? '1 portion'}: ${fmt(f.kcal)} kcal · ${f.p} g P`;
}

function foodRow(f: Food) {
  return `<button class="pick" data-pick="${esc(f.id)}"><span>${esc(f.name)}</span><small>${per(f)}</small></button>`;
}

function results(s: State, q: string): string {
  const query = q.trim().toLowerCase();
  const meals = s.savedMeals.filter((m) => !query || m.name.toLowerCase().includes(query));
  const mealRows = meals
    .map((m) => {
      const t = sum(m.items);
      return `<button class="pick" data-pick-meal="${m.id}"><span>${esc(m.name)}</span><small>Saved meal · ${m.items.length} items · ${fmt(t.kcal)} kcal · ${Math.round(t.p)} g P</small></button>`;
    })
    .join('');
  if (query) {
    const hits = allFoods(s).filter((f) => f.name.toLowerCase().includes(query));
    return (
      mealRows +
      (hits.map(foodRow).join('') ||
        `<p class="muted" style="padding:8px 2px">Nothing found. Use <b>Quick add</b> for something your mom made, or scan the package.</p>`)
    );
  }
  const sec = (title: string, rows: string) => (rows ? `<div class="pick-head">${title}</div>${rows}` : '');
  return (
    sec('Saved meals', mealRows) +
    sec('Recent', recents(s).map(foodRow).join('')) +
    sec('Home-cooked (estimate per plate)', HOME_FOODS.map(foodRow).join('')) +
    sec('My foods', s.foods.map(foodRow).join('')) +
    sec('Basics', BASIC_FOODS.map(foodRow).join(''))
  );
}

function renderModal() {
  const el = modal();
  if (!view) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  const s = store.state;
  const head = (title: string, back = false) =>
    `<div class="modal-head">${back ? '<button class="icon-btn" data-m-back aria-label="Back">‹</button>' : ''}<b>${title}</b><button class="icon-btn" data-m-close aria-label="Close">×</button></div>`;
  let body = '';
  if (view.v === 'search') {
    body = `${head(`Add to ${mealName(view.meal)}`)}
      <input class="search" type="search" placeholder="Search foods" data-m-search autocomplete="off">
      <div class="row" style="gap:8px;margin:10px 0 4px">
        <button class="btn ghost" style="flex:1" data-m-scan>▦ Scan barcode</button>
        <button class="btn ghost" style="flex:1" data-m-quick>✎ Quick add</button>
      </div>
      <div class="picks" id="m-results">${results(s, '')}</div>`;
  } else if (view.v === 'amount') {
    const f = view.food;
    const chips = f.unit === 'g' ? [...new Set([f.serving, 50, 100, 150, 200, 250])].sort((a, b) => a - b) : [0.5, 0.75, 1, 1.5, 2];
    body = `${head(esc(f.name), true)}
      <p class="muted" style="margin:0 0 12px">${per(f)}${f.group === 'home' ? '. An estimate: pick 0.75 for a small plate, 1.5 for a big one.' : ''}</p>
      <div class="row"><input class="num-in big" inputmode="decimal" data-m-amount value="${f.serving}"><span>${f.unit === 'g' ? 'grams' : f.portionName ?? 'portions'}</span></div>
      <div class="chips" style="margin:10px 0">${chips.map((c) => `<button class="chip" data-m-chip="${c}">${f.unit === 'g' ? `${c} g` : `${c}×`}</button>`).join('')}</div>
      <div class="m-preview" id="m-preview"></div>
      <button class="btn primary block" data-m-add>Add to ${mealName(view.meal)}</button>`;
  } else if (view.v === 'quick') {
    body = `${head('Quick add', true)}
      ${view.note ? `<p class="muted" style="margin:0 0 10px">${view.note}</p>` : ''}
      <p class="muted" style="margin:0 0 10px">For home cooking without a label: estimate the plate. Close is good enough. Consistency beats precision.</p>
      <label class="field"><span>Name</span><input data-q="name" placeholder="Mom's lasagne"></label>
      <div class="field-grid">
        <label class="field"><span>kcal</span><input data-q="kcal" inputmode="numeric"></label>
        <label class="field"><span>Protein g</span><input data-q="p" inputmode="decimal"></label>
        <label class="field"><span>Carbs g</span><input data-q="c" inputmode="decimal"></label>
        <label class="field"><span>Fat g</span><input data-q="f" inputmode="decimal"></label>
      </div>
      <label class="check-row"><input type="checkbox" data-q="save" checked> Save to my foods for next time</label>
      <button class="btn primary block" data-m-quick-add>Add to ${mealName(view.meal)}</button>`;
  } else if (view.v === 'scan') {
    body = `${head('Scan barcode', true)}
      <div class="scan-box"><video id="m-video" playsinline muted></video><i class="scan-line"></i></div>
      <p class="muted" id="m-scan-status" style="margin:10px 0">${view.status ?? 'Point the camera at the barcode.'}</p>
      <div class="row" style="gap:8px"><input class="search" style="flex:1" inputmode="numeric" placeholder="Or type the number" data-m-code><button class="btn ghost" data-m-code-go>Look up</button></div>`;
  }
  el.innerHTML = `<div class="modal-card">${body}</div>`;
  el.hidden = false;
  if (view.v === 'amount') updatePreview();
  if (view.v === 'scan') startScan();
}

function setView(v: View | null) {
  stopScan?.();
  stopScan = null;
  view = v;
  renderModal();
}

function updatePreview() {
  if (view?.v !== 'amount') return;
  const amt = Number((modal().querySelector('[data-m-amount]') as HTMLInputElement).value.replace(',', '.')) || 0;
  const m = macrosFor(view.food, amt);
  modal().querySelector('#m-preview')!.innerHTML = `<b>${fmt(m.kcal)}</b> kcal · <b>${m.p}</b> g protein · ${m.c} g carbs · ${m.f} g fat`;
}

function addEntries(meal: Meal, entries: Omit<FoodLog, 'id' | 'meal'>[]) {
  const day = ctx.day();
  const before = !!store.state.days[day]?.done.clean;
  const wonBefore = isWon(store.state, day);
  store.editFood(day, (log) => {
    for (const e of entries) log.push({ ...e, id: uid(), meal });
  });
  ctx.afterFood(day, before, wonBefore);
}

function lookup(code: string) {
  if (view?.v !== 'scan') return;
  const meal = view.meal;
  const known = store.state.foods.find((f) => f.barcode === code);
  if (known) return setView({ v: 'amount', meal, food: known });
  const st = modal().querySelector('#m-scan-status');
  if (st) st.textContent = `Looking up ${code}…`;
  stopScan?.();
  stopScan = null;
  lookupBarcode(code)
    .then((f) => {
      if (view?.v !== 'scan') return;
      if (f) setView({ v: 'amount', meal, food: f });
      else setView({ v: 'quick', meal, barcode: code, note: `Barcode ${code} is not in the Open Food Facts database. Copy the numbers from the label.` });
    })
    .catch(() => {
      if (view?.v === 'scan') setView({ v: 'quick', meal, barcode: code, note: 'No connection to the food database. Copy the numbers from the label.' });
    });
}

async function startScan() {
  const video = modal().querySelector('#m-video') as HTMLVideoElement | null;
  if (!video) return;
  const status = (t: string) => {
    const st = modal().querySelector('#m-scan-status');
    if (st) st.textContent = t;
  };
  if (!navigator.mediaDevices?.getUserMedia) return status('No camera access here. Type the number below the barcode instead.');
  try {
    const { BrowserMultiFormatReader } = await import('@zxing/browser');
    if (view?.v !== 'scan') return;
    const reader = new BrowserMultiFormatReader();
    let done = false;
    const controls = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (result) => {
      if (result && !done) {
        done = true;
        navigator.vibrate?.(40);
        lookup(result.getText());
      }
    });
    if (view?.v !== 'scan') return controls.stop();
    stopScan = () => controls.stop();
  } catch {
    status('Camera blocked. Allow camera access for this app in Settings, or type the number below the barcode.');
  }
}

export function initFood(c: typeof ctx) {
  ctx = c;
  const panel = document.getElementById('panel')!;

  panel.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const add = t.closest('[data-food-add]') as HTMLElement | null;
    if (add) return setView({ v: 'search', meal: add.dataset.foodAdd as Meal });
    const del = t.closest('[data-food-del]') as HTMLElement | null;
    if (del) {
      const day = ctx.day();
      store.editFood(day, (log) => {
        const i = log.findIndex((x) => x.id === del.dataset.foodDel);
        if (i >= 0) log.splice(i, 1);
      });
      return;
    }
    const save = t.closest('[data-food-save]') as HTMLElement | null;
    if (save) {
      const meal = save.dataset.foodSave as Meal;
      const items = (store.state.days[ctx.day()]?.food ?? []).filter((x) => x.meal === meal);
      const name = prompt('Name this meal', `My ${mealName(meal)}`);
      if (!name?.trim()) return;
      store.update((s) => {
        s.savedMeals.unshift({ id: uid(), name: name.trim(), items: items.map(({ id: _id, meal: _m, ...rest }) => rest) });
      });
      ctx.toast('Saved. It is at the top when you add food.');
    }
  });

  panel.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.matches('[data-food-weight]')) {
      const v = Number(t.value.replace(',', '.'));
      store.setWeight(ctx.day(), v > 30 && v < 300 ? Math.round(v * 10) / 10 : null);
    }
    if (t.matches('[data-target]')) {
      const kcal = Number((panel.querySelector('[data-target=kcal]') as HTMLInputElement).value) || 3000;
      const protein = Number((panel.querySelector('[data-target=protein]') as HTMLInputElement).value) || 150;
      store.setTargets(Math.min(6000, Math.max(1200, kcal)), Math.min(400, Math.max(40, protein)));
    }
  });

  const el = modal();
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === el || t.closest('[data-m-close]')) return setView(null);
    if (!view) return;
    const meal = view.meal;
    if (t.closest('[data-m-back]')) return setView({ v: 'search', meal });
    if (t.closest('[data-m-scan]')) return setView({ v: 'scan', meal });
    if (t.closest('[data-m-quick]')) return setView({ v: 'quick', meal });
    if (t.closest('[data-m-code-go]')) {
      const code = (el.querySelector('[data-m-code]') as HTMLInputElement).value.replace(/\D/g, '');
      if (code.length >= 6) lookup(code);
      return;
    }
    const pm = t.closest('[data-pick-meal]') as HTMLElement | null;
    if (pm) {
      const m = store.state.savedMeals.find((x) => x.id === pm.dataset.pickMeal);
      if (m) {
        addEntries(meal, m.items);
        ctx.toast(`${m.name} added`);
        setView(null);
      }
      return;
    }
    const pick = t.closest('[data-pick]') as HTMLElement | null;
    if (pick) {
      const f = [...recents(store.state), ...allFoods(store.state)].find((x) => x.id === pick.dataset.pick);
      if (f) setView({ v: 'amount', meal, food: f });
      return;
    }
    const chip = t.closest('[data-m-chip]') as HTMLElement | null;
    if (chip) {
      (el.querySelector('[data-m-amount]') as HTMLInputElement).value = chip.dataset.mChip!;
      return updatePreview();
    }
    if (t.closest('[data-m-add]') && view.v === 'amount') {
      const f = view.food;
      const amt = Number((el.querySelector('[data-m-amount]') as HTMLInputElement).value.replace(',', '.')) || 0;
      if (amt <= 0) return;
      // scanned products go into "My foods" so the next scan is instant
      if (f.barcode && !store.state.foods.some((x) => x.id === f.id)) store.update((s) => void s.foods.unshift(f));
      addEntries(meal, [{ name: f.name, amount: amt, unit: f.unit, foodId: f.id.startsWith('r-') ? undefined : f.id, ...macrosFor(f, amt) }]);
      ctx.toast(`${f.name} added`);
      return setView(null);
    }
    if (t.closest('[data-m-quick-add]') && view.v === 'quick') {
      const val = (k: string) => (el.querySelector(`[data-q="${k}"]`) as HTMLInputElement).value.trim();
      const n = (k: string) => Number(val(k).replace(',', '.')) || 0;
      const m: Macros = { kcal: Math.round(n('kcal')), p: n('p'), c: n('c'), f: n('f') };
      if (!m.kcal) return ctx.toast('Enter the calories at least');
      const name = val('name') || 'Quick add';
      let foodId: string | undefined;
      if ((el.querySelector('[data-q="save"]') as HTMLInputElement).checked) {
        const f: Food = { id: view.barcode ? `bc-${view.barcode}` : `my-${uid()}`, name, unit: 'portion', serving: 1, portionName: '1 portion', ...m, group: 'mine', barcode: view.barcode };
        store.update((s) => void s.foods.unshift(f));
        foodId = f.id;
      }
      addEntries(meal, [{ name, amount: 1, unit: 'portion', foodId, ...m }]);
      ctx.toast(`${name} added`);
      return setView(null);
    }
  });
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLElement;
    if (t.matches('[data-m-search]')) document.getElementById('m-results')!.innerHTML = results(store.state, (t as HTMLInputElement).value);
    if (t.matches('[data-m-amount]')) updatePreview();
  });
}
