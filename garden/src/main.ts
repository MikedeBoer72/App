import './ui/styles.css';
import { LANDMARK_NAMES, Split, TaskId, houseLevelFor, splitFor, tasksFor } from './data/config';
import { addDays, prettyDate, shortDate, toKey, todayKey } from './data/dates';
import { State, autoPending, earnedTokens, inventory, isWon, packets, store, weatherFor, wonDays, type Token } from './data/store';
import { RARITY_COLORS, RARITY_NAMES, resultBlurb, resultColor, resultName, rollPacket, type PacketResult, type Rarity } from './data/rewards';
import { findSlot } from './data/layout';
import { LIFTS, challengeComplete, challengeRewards, fmtStep, kzbbCount, kzbbDaily, liftProgress, stonesEarned, totalStones } from './data/challenge';
import type { TimelapseFrame } from './world/world';
import { Metric, chartData, dayNav, garden, groupInventory, hud, progress, today, workout, MAX_BACK_DAYS } from './ui/panels';
import { sales } from './ui/challengePanel';
import { food, initFood } from './ui/food';
import { World } from './world/world';
import { sound } from './audio';
import { SKINS, type SkinId } from './world/avatar';
import { resolveTime } from './world/environment';
import { seasonFor, type Season } from './world/seasons';
import type { Weather } from './world/weather';

type Tab = 'today' | 'workout' | 'food' | 'sales' | 'progress' | 'garden';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  tab: 'today' as Tab,
  day: todayKey(),
  split: null as Split | null,
  exId: 'leg-press',
  metric: 'e1rm' as Metric,
  placingToken: null as string | null,
};

// ---------- World ----------

// Optional preview overrides, e.g. ?season=winter&weather=storm
const params = new URLSearchParams(location.search);
const seasonNow = (): Season =>
  (params.get('season') as Season) ||
  (store.state.settings.season === 'live' ? seasonFor() : store.state.settings.season);
const weatherNow = (): Weather => (params.get('weather') as Weather) || weatherFor(store.state, todayKey());

let world: World | null = null;
try {
  world = new World($('world'), {
    quality: store.state.settings.quality,
    startLines: ['Day one', prettyDate(store.state.startDate), 'The day I woke up.'],
  });
  world.setSeason(seasonNow());
  world.setWeather(weatherNow(), store.state.settings.timeOfDay, true);
  world.onLightning = (c) => sound.thunder(c);
  world.setHouseLevel(houseLevelFor(wonDays(store.state).length));
  world.sync(store.state.placed);
  world.setSkin(store.state.settings.skin as SkinId);
  world.setView(store.state.settings.view);
} catch (err) {
  console.error(err);
  $('world').innerHTML = '<div style="padding:120px 24px;text-align:center;color:#c9c5b8">3D is not available on this device, but your tasks and workouts still work.</div>';
}

// keep the "live" light in step with the clock
setInterval(() => {
  world?.setTime(store.state.settings.timeOfDay);
  if (world && world.season !== seasonNow()) world.setSeason(seasonNow());
}, 60_000);

// ---------- Sound ----------

sound.setEnabled(store.state.settings.sound);
const unlockAudio = () => {
  if (store.state.settings.sound) sound.unlock();
};
window.addEventListener('pointerdown', unlockAudio, true);
window.addEventListener('touchend', unlockAudio, true);
document.addEventListener('visibilitychange', () => (document.hidden ? sound.suspend() : sound.resume()));
setInterval(() => {
  if (!world) return;
  const d = world.waterDistances();
  sound.setScene({
    tod: resolveTime(store.state.settings.timeOfDay),
    season: world.season,
    weather: world.weather,
    waterfall: d.waterfall,
    pond: d.pond,
  });
}, 300);

// ---------- Sidebar ----------

const drawer = $('drawer');
/** 'open' shows the sidebar; anything else closes it and shows the garden. */
const setSheet = (state: 'peek' | 'open' | 'hidden') => {
  const open = state === 'open';
  drawer.dataset.open = String(open);
  document.body.classList.toggle('drawer-open', open);
  if (state === 'hidden') document.body.classList.add('placing');
  else document.body.classList.remove('placing');
};
$('drawer-handle').addEventListener('click', () => setSheet('open'));
$('drawer-close').addEventListener('click', () => setSheet('peek'));

// swipe left on the rail to close
let swipeX: number | null = null;
$('tabs').addEventListener('touchstart', (e) => (swipeX = e.touches[0].clientX), { passive: true });
$('tabs').addEventListener('touchend', (e) => {
  if (swipeX != null && e.changedTouches[0].clientX - swipeX < -40) setSheet('peek');
  swipeX = null;
});

$('tabs').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button[data-tab]') as HTMLElement | null;
  if (!b) return;
  setTab(b.dataset.tab as Tab);
  setSheet('open');
});

function setTab(t: Tab) {
  ui.tab = t;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset.tab === t));
  render(true);
  $('panel').scrollTop = 0;
}

// ---------- Rendering ----------

function render(force = false) {
  const s = store.state;
  $('hud-status').innerHTML = hud(s);
  const active = document.activeElement as HTMLElement | null;
  const typing = active && $('panel').contains(active) && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
  if (typing && !force) return;
  const panel = $('panel');
  switch (ui.tab) {
    case 'today':
      panel.innerHTML = today(s, ui.day);
      break;
    case 'workout':
      panel.innerHTML = workout(s, ui.day, ui.split);
      break;
    case 'sales':
      panel.innerHTML = sales(s, ui.day, dayNav(ui.day));
      break;
    case 'food':
      panel.innerHTML = food(s, ui.day, dayNav(ui.day));
      break;
    case 'progress':
      panel.innerHTML = progress(s, ui.exId, ui.metric);
      drawChart();
      break;
    case 'garden':
      panel.innerHTML = garden(s);
      break;
  }
}

function drawChart() {
  const svg = document.getElementById('chart') as SVGSVGElement | null;
  if (!svg) return;
  const data = chartData(ui.exId, ui.metric);
  const W = svg.clientWidth || 320;
  const H = 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const pad = { l: 36, r: 12, t: 12, b: 24 };
  const vals = data.map((d) => d.v);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi === lo) {
    lo -= 5;
    hi += 5;
  }
  const span = hi - lo;
  lo = Math.max(0, lo - span * 0.15);
  hi += span * 0.15;
  const x = (i: number) => pad.l + (data.length === 1 ? (W - pad.l - pad.r) / 2 : (i / (data.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ticks = [lo, (lo + hi) / 2, hi];
  const grid = ticks
    .map((v) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(243,239,228,.1)"/><text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#8f8c82">${Math.round(v)}</text>`)
    .join('');
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
  const area = data.length > 1 ? `${path}L${x(data.length - 1)},${H - pad.b}L${x(0)},${H - pad.b}Z` : '';
  const best = Math.max(...vals);
  const pts = data
    .map(
      (d, i) =>
        `<circle cx="${x(i)}" cy="${y(d.v)}" r="${d.v === best ? 5 : 4}" fill="${d.v === best ? '#e6c77c' : '#b7cf98'}" stroke="#1b2219" stroke-width="2"/>
         <circle cx="${x(i)}" cy="${y(d.v)}" r="18" fill="transparent" data-pt="${i}"/>`,
    )
    .join('');
  const first = data[0];
  const lastD = data[data.length - 1];
  svg.innerHTML = `
    <defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#b7cf98" stop-opacity=".25"/><stop offset="1" stop-color="#b7cf98" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    ${area ? `<path d="${area}" fill="url(#g)"/>` : ''}
    <path d="${path}" fill="none" stroke="#b7cf98" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <text x="${pad.l}" y="${H - 6}" font-size="11" fill="#8f8c82">${first.date.slice(5)}</text>
    ${data.length > 1 ? `<text x="${W - pad.r}" y="${H - 6}" font-size="11" fill="#8f8c82" text-anchor="end">${lastD.date.slice(5)}</text>` : ''}
    ${pts}`;
  const tip = document.getElementById('chart-tip');
  svg.addEventListener('click', (e) => {
    const t = (e.target as Element).closest('[data-pt]');
    if (!t || !tip) return;
    const d = data[Number(t.getAttribute('data-pt'))];
    tip.textContent = `${d.label}  →  ${d.v}`;
  });
  if (tip && data.length > 1) {
    const diff = lastD.v - first.v;
    tip.textContent = `${diff >= 0 ? '+' : ''}${Math.round(diff * 10) / 10} since ${prettyDate(first.date)}. Tap a point for details.`;
  }
}

// ---------- Panel interactions ----------

function toast(msg: string, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout((t as any)._h);
  (t as any)._h = setTimeout(() => (t.hidden = true), ms);
}

function celebrate(day: string) {
  const s = store.state;
  const n = wonDays(s).filter((k) => k <= day).length;
  const tok = inventory(s).find((t) => t.token === `w:${n}`) ?? inventory(s).find((t) => t.kind !== 'flower');
  const lvlBefore = houseLevelFor(wonDays(s).length - 1);
  const lvlAfter = houseLevelFor(wonDays(s).length);
  const el = $('celebrate');
  el.innerHTML = `<div class="inner">
      <h1>Day won.</h1>
      <p>You did exactly what you said you would.<br>
      ${tok ? `A <b>${LANDMARK_NAMES[tok.kind as keyof typeof LANDMARK_NAMES].toLowerCase()}</b> is ready to place` : 'Your garden grows'}${lvlAfter > lvlBefore ? ', and <b>your house just grew</b>.' : '.'}</p>
      <button class="btn primary block" data-go-garden>Go place it</button>
      <button class="btn ghost block" style="margin-top:8px" data-close>Later</button>
    </div>`;
  el.hidden = false;
}

$('celebrate').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-go-garden]')) {
    $('celebrate').hidden = true;
    setTab('garden');
    setSheet('open');
  } else if (t.closest('[data-close]') || t === $('celebrate')) {
    $('celebrate').hidden = true;
  }
});

function setTask(day: string, id: TaskId, value: boolean) {
  const before = isWon(store.state, day);
  store.setTask(day, id, value);
  if (value) afterTick(day, id, before);
}

function changeKzbb(day: string, delta: number) {
  const before = isWon(store.state, day);
  const wasDone = !!store.day(day).done.kzbb;
  const n = kzbbCount(store.state, day) + delta;
  store.setKzbb(day, n);
  const target = kzbbDaily(day);
  if (!wasDone && store.day(day).done.kzbb) afterTick(day, 'kzbb', before);
  else if (delta > 0) {
    sound.chime('plant');
    toast(n < target ? `${n} today. ${target - n} to go.` : `${n} today. Above target.`);
  }
}

/** A task just got ticked: packet, sale moment, maybe a won day. */
function afterTick(day: string, id: TaskId, before: boolean) {
  const after = isWon(store.state, day);
  const isSale = id === 'kzbb';
  if (isSale) {
    world?.saleBurst();
    sound.chime('sale');
    toast(`${kzbbCount(store.state, day)} in the bag. Top seller.`, 2200);
  }
  const token = `f:${day}:${id}`;
  // the sale gets its moment in the garden before the packet covers the screen
  setTimeout(() => {
    queue(() => revealPacket([token]));
    if (!before && after) {
      queue(() => {
        celebrate(day);
        sound.chime('win');
      });
    }
  }, isSale ? 1700 : 0);
}

// ---------- Overlay queue (packet reveals, celebrations) ----------

const overlayQueue: (() => void)[] = [];
let overlayBusy = false;
function queue(fn: () => void) {
  overlayQueue.push(fn);
  if (!overlayBusy) nextOverlay();
}
function nextOverlay() {
  const fn = overlayQueue.shift();
  overlayBusy = !!fn;
  fn?.();
}
// the celebration closes through its own buttons
const celebrateObserver = new MutationObserver(() => {
  if ($('celebrate').hidden && $('reveal').hidden && overlayBusy) nextOverlay();
});
celebrateObserver.observe($('celebrate'), { attributes: true, attributeFilter: ['hidden'] });

// ---------- Seed packets ----------

function openToken(t: Token): { res: PacketResult; spot: { x: number; z: number } | null } {
  const res = rollPacket(t.token, t.species!);
  const spot = res.kind === 'flower' ? findSlot(store.state.placed) : null;
  store.openPacket(t.token, spot, res, Math.floor(Math.random() * 1e9));
  return { res, spot };
}

function revealPacket(tokens: string[]) {
  const pending = packets(store.state).filter((t) => tokens.includes(t.token));
  const el = $('reveal');
  if (!pending.length) {
    el.hidden = true;
    return nextOverlay();
  }
  const t = pending[0];
  const rest = tokens.filter((x) => x !== t.token);
  el.innerHTML = `
    <div class="packet" data-tear>
      <div class="packet-top"></div>
      <div class="packet-body">
        <div class="packet-art">🌱</div>
        <div class="packet-label">Seed packet</div>
        <div class="packet-sub">${t.reason}</div>
      </div>
    </div>
    <p class="reveal-hint">Tap to open</p>`;
  el.hidden = false;
  el.onclick = (e) => {
    if (!(e.target as HTMLElement).closest('[data-tear]')) return;
    el.onclick = null;
    sound.unlock();
    sound.chime('tear');
    el.querySelector('.packet')!.classList.add('torn');
    setTimeout(() => {
      const { res, spot } = openToken(t);
      showResult(res, spot, rest);
    }, 450);
  };
}

function showResult(res: PacketResult, spot: { x: number; z: number } | null, rest: string[]) {
  const el = $('reveal');
  const rc = RARITY_COLORS[res.rarity];
  const more = packets(store.state).filter((x) => rest.includes(x.token)).length;
  el.innerHTML = `
    <div class="result ${res.rarity}" style="--rc:${rc}">
      <div class="burst"></div>
      <div class="result-orb" style="background:${resultColor(res)}"></div>
      <div class="result-rarity">${RARITY_NAMES[res.rarity]}</div>
      <h1>${resultName(res)}</h1>
      <p>${resultBlurb(res)}</p>
      <div class="result-actions">
        ${spot ? '<button class="btn ghost" data-see>See it</button>' : '<button class="btn ghost" data-place-golden>Place it</button>'}
        <button class="btn primary" data-next>${more ? `Next (${more})` : 'Done'}</button>
      </div>
    </div>`;
  sound.chime(res.rarity);
  el.onclick = (e) => {
    const b = e.target as HTMLElement;
    if (b.closest('[data-next]')) {
      if (more) revealPacket(rest);
      else closeReveal();
    } else if (b.closest('[data-see]') && spot) {
      closeReveal();
      world?.focusOn(spot.x, spot.z);
      syncViewButton();
      setSheet('peek');
    } else if (b.closest('[data-place-golden]')) {
      closeReveal();
      beginPlant('goldenTree');
    }
  };
}

function closeReveal() {
  const el = $('reveal');
  el.hidden = true;
  el.onclick = null;
  nextOverlay();
}

function openAll() {
  const list = packets(store.state);
  if (!list.length) return;
  const counts: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
  const special: PacketResult[] = [];
  let golden = false;
  for (const t of list) {
    const { res } = openToken(t);
    counts[res.rarity]++;
    if (res.rarity !== 'common') special.push(res);
    if (res.kind === 'goldenTree') golden = true;
  }
  const best: Rarity = counts.legendary ? 'legendary' : counts.epic ? 'epic' : counts.rare ? 'rare' : 'common';
  const el = $('reveal');
  el.innerHTML = `
    <div class="result ${best}" style="--rc:${RARITY_COLORS[best]}">
      <div class="burst"></div>
      <div class="result-rarity">${list.length} packets opened</div>
      <h1>Your garden grows</h1>
      <div class="tally">
        ${(['legendary', 'epic', 'rare', 'common'] as Rarity[])
          .filter((r) => counts[r])
          .map((r) => `<div><b style="color:${RARITY_COLORS[r]}">${counts[r]}</b><span>${RARITY_NAMES[r]}</span></div>`)
          .join('')}
      </div>
      ${special.length ? `<p>${special.slice(0, 6).map((r) => resultName(r)).join(' · ')}${special.length > 6 ? ' …' : ''}</p>` : '<p>All common this time. Steady wins.</p>'}
      <div class="result-actions">
        ${golden ? '<button class="btn ghost" data-place-golden>Place golden tree</button>' : ''}
        <button class="btn primary" data-next>Done</button>
      </div>
    </div>`;
  el.hidden = false;
  overlayBusy = true;
  sound.unlock();
  sound.chime(best);
  el.onclick = (e) => {
    const b = e.target as HTMLElement;
    if (b.closest('[data-next]')) closeReveal();
    else if (b.closest('[data-place-golden]')) {
      closeReveal();
      beginPlant('goldenTree');
    }
  };
}

function openPacketsUI() {
  const list = packets(store.state).map((t) => t.token);
  if (list.length) queue(() => revealPacket(list));
}

$('hud-status').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-open-packets]')) openPacketsUI();
});

// ---------- Timelapse ----------

let recorder: { rec: MediaRecorder; chunks: Blob[]; canvas: HTMLCanvasElement; mime: string } | null = null;
let tlLabel = '';

function timelapseFrames(): TimelapseFrame[] {
  const s = store.state;
  const earnedOn = new Map(earnedTokens(s).map((t) => [t.token, t.date]));
  const items = s.placed.map((p) => ({ token: p.token, date: earnedOn.get(p.token) ?? toKey(new Date(p.at)) }));
  const frames: TimelapseFrame[] = [];
  const won = wonDays(s);
  let d = s.startDate;
  const end = todayKey();
  let i = 0;
  while (d <= end && i < 3000) {
    const date = d;
    frames.push({
      date,
      label: `Day ${i + 1}`,
      tokens: new Set(items.filter((x) => x.date <= date).map((x) => x.token)),
      houseLevel: houseLevelFor(won.filter((k) => k <= date).length),
      season: seasonFor(new Date(date + 'T12:00')),
      weather: weatherFor(s, date),
    });
    d = addDays(d, 1);
    i++;
  }
  return frames;
}

function playTimelapse(record: boolean) {
  if (!world || world.playingTimelapse) return;
  const frames = timelapseFrames();
  setSheet('hidden');
  document.body.classList.add('cinema');
  $('tl').hidden = false;
  if (record) startRecording();
  world.playTimelapse(
    frames,
    (f) => {
      tlLabel = `${f.label} · ${shortDate(f.date)}`;
      $('tl-label').textContent = f.label;
      $('tl-sub').textContent = `${prettyDate(f.date)}${f.weather === 'storm' ? ' · storm' : f.weather === 'rainbow' ? ' · rainbow' : ''}`;
    },
    () => {
      $('tl').hidden = true;
      document.body.classList.remove('cinema');
      world!.setSeason(seasonNow());
      world!.setWeather(weatherNow(), store.state.settings.timeOfDay, true);
      world!.setHouseLevel(houseLevelFor(wonDays(store.state).length));
      setSheet('peek');
      if (recorder) stopRecording();
    },
  );
}

$('tl-stop').addEventListener('click', () => world?.stopTimelapse());

function startRecording() {
  const MR = (window as unknown as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder;
  const mime = MR && ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MR.isTypeSupported(m));
  if (!MR || !mime || !world) {
    toast('This browser cannot record video. Enjoy the show!');
    return;
  }
  const src = world.renderer.domElement;
  const canvas = document.createElement('canvas');
  const w = 720;
  const h = Math.round((w * src.height) / src.width / 2) * 2;
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  world.onAfterRender = () => {
    g.drawImage(src, 0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 0, w, 120);
    g.fillStyle = '#f3efe4';
    g.textAlign = 'center';
    g.font = '600 44px ui-serif, Georgia, serif';
    g.fillText(tlLabel, w / 2, 70);
    g.font = '400 22px -apple-system, system-ui, sans-serif';
    g.fillStyle = 'rgba(243,239,228,0.7)';
    g.fillText('Bloom Garden', w / 2, h - 30);
  };
  const rec = new MR(canvas.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  recorder = { rec, chunks: [], canvas, mime };
  rec.ondataavailable = (e) => e.data.size && recorder?.chunks.push(e.data);
  rec.start(500);
}

function stopRecording() {
  if (!recorder || !world) return;
  const r = recorder;
  world.onAfterRender = undefined;
  r.rec.onstop = () => {
    recorder = null;
    const type = r.mime.split(';')[0];
    const blob = new Blob(r.chunks, { type });
    const name = `my-garden-${todayKey()}.${type === 'video/mp4' ? 'mp4' : 'webm'}`;
    const file = new File([blob], name, { type });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      // iOS needs a fresh tap to open the share sheet
      queue(() => {
        const el = $('reveal');
        el.innerHTML = `<div class="result common"><div class="result-rarity">Video ready</div><h1>Your story</h1><p>Save it to Photos or send it to someone who should see it.</p>
          <div class="result-actions"><button class="btn ghost" data-next>Close</button><button class="btn primary" data-share>Save / share</button></div></div>`;
        el.hidden = false;
        el.onclick = (e) => {
          const b = e.target as HTMLElement;
          if (b.closest('[data-share]')) nav.share({ files: [file], title: 'My garden' }).catch(() => {});
          if (b.closest('[data-share],[data-next]')) closeReveal();
        };
      });
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  r.rec.stop();
}

const panel = $('panel');

panel.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const q = <T extends HTMLElement>(sel: string) => t.closest(sel) as T | null;

  const kz = q('[data-kzbb]');
  if (kz) return changeKzbb(ui.day, Number(kz.dataset.kzbb));
  const slot = q('[data-tba]');
  if (slot) {
    store.toggleTba(ui.day, Number(slot.dataset.tba));
    if (store.day(ui.day).tba?.[Number(slot.dataset.tba)]) sound.chime('plant');
    return;
  }
  const task = q('[data-task]');
  if (task) {
    const id = task.dataset.task as TaskId;
    setTask(ui.day, id, !store.day(ui.day).done[id]);
    return;
  }
  const dayBtn = q('[data-day]');
  if (dayBtn) {
    const next = addDays(ui.day, Number(dayBtn.dataset.day));
    if (next <= todayKey() && next >= addDays(todayKey(), -MAX_BACK_DAYS)) {
      ui.day = next;
      ui.split = null;
      render(true);
    }
    return;
  }
  const go = q('[data-goto]');
  if (go) return setTab(go.dataset.goto as Tab);

  const sp = q('[data-split]');
  if (sp) {
    ui.split = sp.dataset.split as Split;
    store.ensureSession(ui.day, ui.split);
    render(true);
    return;
  }
  const copy = q('[data-copy]');
  if (copy) {
    const exId = copy.dataset.copy!;
    const last = store.lastFor(exId, ui.day);
    const split = ui.split ?? store.session(ui.day)?.split ?? splitFor(ui.day);
    if (last && split) {
      store.ensureSession(ui.day, split);
      last.sets.forEach((st, i) => {
        store.setSet(ui.day, exId, i, 'weight', st.weight);
        store.setSet(ui.day, exId, i, 'reps', st.reps);
      });
      render(true);
    }
    return;
  }
  if (q('[data-finish]')) {
    const split = ui.split ?? store.session(ui.day)?.split ?? splitFor(ui.day);
    if (!split) return;
    store.ensureSession(ui.day, split);
    store.update((s) => {
      s.sessions[ui.day].finished = true;
    });
    if (tasksFor(ui.day).includes('workout') && !store.day(ui.day).done.workout) setTask(ui.day, 'workout', true);
    else toast('Workout saved');
    render(true);
    return;
  }
  const metric = q('[data-metric]');
  if (metric) {
    ui.metric = metric.dataset.metric as Metric;
    render(true);
    return;
  }
  const plant = q('[data-plant]');
  if (plant) return beginPlant(plant.dataset.plant!);
  if (q('[data-open-all]')) return openAll();
  const skin = q('[data-skin]');
  if (skin) {
    const id = skin.dataset.skin as SkinId;
    store.update((s) => {
      s.settings.skin = id;
      s.settings.view = 'third';
    });
    world?.setSkin(id);
    world?.setView('third');
    syncViewButton();
    setSheet('peek');
    toast(`${SKINS.find((k) => k.id === id)!.name}. Walk around.`);
    return;
  }
  if (q('[data-open-packets]')) return openPacketsUI();
  const tlb = q('[data-timelapse]');
  if (tlb) return playTimelapse(tlb.dataset.timelapse === 'record');
  const season = q('[data-season]');
  if (season) {
    store.update((s) => (s.settings.season = season.dataset.season as State['settings']['season']));
    world?.setSeason(seasonNow());
    return;
  }
  const snd = q('[data-sound]');
  if (snd) {
    const on = snd.dataset.sound === 'on';
    store.update((s) => (s.settings.sound = on));
    if (on) sound.unlock();
    sound.setEnabled(on);
    return;
  }
  const tod = q('[data-tod]');
  if (tod) {
    store.update((s) => (s.settings.timeOfDay = tod.dataset.tod as State['settings']['timeOfDay']));
    world?.setTime(store.state.settings.timeOfDay);
    return;
  }
  const qual = q('[data-quality]');
  if (qual && qual.dataset.quality !== store.state.settings.quality) {
    store.update((s) => (s.settings.quality = qual.dataset.quality as 'high' | 'battery'));
    store.saveNow();
    location.reload();
    return;
  }
  if (q('[data-home]')) {
    world?.goHome();
    world?.toggleOverview(false);
    syncViewButton();
    setSheet('peek');
    return;
  }
  if (q('[data-undo]')) {
    const p = store.undoLastPlace();
    if (p) toast('Back in your inventory');
    return;
  }
  if (q('[data-export]')) return exportBackup();
  if (q('[data-import]')) return ($('import-file') as HTMLInputElement).click();
});

panel.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.reflect !== undefined) {
    store.setReflection(ui.day, t.value);
    return;
  }
  if (t.dataset.ex) {
    const split = ui.split ?? store.session(ui.day)?.split ?? splitFor(ui.day);
    if (!split) return;
    store.ensureSession(ui.day, split);
    const raw = t.value.replace(',', '.').trim();
    const v = raw === '' ? null : Number(raw);
    store.setSet(ui.day, t.dataset.ex, Number(t.dataset.i), t.dataset.f as 'reps' | 'weight', v != null && Number.isFinite(v) ? v : null);
  }
});

// re-render on blur so PR badges update after typing
panel.addEventListener('focusout', () => setTimeout(() => {
  const a = document.activeElement as HTMLElement | null;
  if (!a || !panel.contains(a) || (a.tagName !== 'INPUT' && a.tagName !== 'TEXTAREA')) render(true);
}, 0));

panel.addEventListener('change', (e) => {
  const t = e.target as HTMLElement;
  if (t.matches('[data-exsel]')) {
    ui.exId = (t as HTMLSelectElement).value;
    render(true);
  }
  if (t.id === 'import-file') importBackup((t as HTMLInputElement).files?.[0]);
});

// ---------- Food ----------

initFood({
  day: () => ui.day,
  toast: (m) => toast(m),
  afterFood: (day, cleanBefore, wonBefore) => {
    if (!cleanBefore && store.day(day).done.clean) afterTick(day, 'clean', wonBefore);
  },
});

// ---------- Planting ----------

function beginPlant(groupKey: string) {
  const g = groupInventory(inventory(store.state)).find((x) => x.key === groupKey);
  if (!g || !world) return;
  const tok = g.tokens[0];
  ui.placingToken = tok.token;
  const seed = Math.floor(Math.random() * 1e9);
  world.startPlacing(tok.kind, seed, tok.species);
  (world as any)._seed = seed;
  $('place-title').textContent = `${g.label}${tok.kind === 'flower' ? '' : ' ✦'}`;
  $('place-bar').hidden = false;
  setSheet('hidden');
}

function endPlant() {
  ui.placingToken = null;
  $('place-bar').hidden = true;
  setSheet('peek');
}

$('place-rotate').addEventListener('click', () => world?.rotateGhost());
$('place-cancel').addEventListener('click', () => {
  world?.cancelPlacing();
  endPlant();
});
$('place-confirm').addEventListener('click', () => {
  if (!world || !ui.placingToken) return;
  const tok = inventory(store.state).find((t) => t.token === ui.placingToken);
  const spot = world.confirmPlacing();
  if (tok && spot) {
    store.place({ token: tok.token, kind: tok.kind, species: tok.species, x: spot.x, z: spot.z, rot: spot.rot, seed: (world as any)._seed });
  }
  endPlant();
  sound.chime('plant');
  const left = inventory(store.state).length;
  toast(left ? `Planted. ${left} more waiting.` : 'Planted. Your garden grows.');
});

// ---------- View controls ----------

const VIEW_ICONS = {
  first: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  third: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="2.5"/><path d="M12 8.5v6M8 11l4-1.5 4 1.5M9.5 21l2.5-6.5 2.5 6.5"/></svg>',
  overview: '<svg viewBox="0 0 24 24"><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/></svg>',
};
const VIEW_NAMES = { first: 'First person', third: 'Third person', overview: "Bird's-eye view" };

function syncViewButton() {
  const v = world?.view ?? 'first';
  $('btn-view').innerHTML = VIEW_ICONS[v];
  $('btn-view').setAttribute('aria-label', `${VIEW_NAMES[v]}. Tap to switch view.`);
  $('zoom').hidden = v !== 'overview';
}
$('btn-view').addEventListener('click', () => {
  if (!world) return;
  const next = ({ first: 'third', third: 'overview', overview: 'first' } as const)[world.view];
  world.setView(next);
  // remember first or third person; the bird's-eye view is a quick look
  if (next !== 'overview' && store.state.settings.view !== next) store.update((s) => void (s.settings.view = next));
  syncViewButton();
  toast(VIEW_NAMES[next], 1200);
});
syncViewButton();
$('zoom').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('[data-zoom]') as HTMLElement | null;
  if (!b || !world) return;
  world.overviewZoom = Math.min(70, Math.max(10, world.overviewZoom + Number(b.dataset.zoom) * 8));
});

// ---------- Backup ----------

function exportBackup() {
  store.saveNow();
  const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
  const name = `garden-backup-${todayKey()}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    nav.share({ files: [file], title: 'Garden backup' }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function importBackup(f?: File) {
  if (!f) return;
  try {
    const s = JSON.parse(await f.text()) as State;
    if (s.version !== 1 || !s.days || !s.placed) throw new Error('bad file');
    if (!confirm('Replace everything on this phone with this backup?')) return;
    store.replace(s);
    toast('Backup restored');
  } catch {
    toast('That file is not a garden backup');
  }
}

// ---------- Store → world + UI ----------

const sleepNights = (s: State) => Object.values(s.days).filter((d) => d.done.sleep).length;

// ---------- Challenge rewards ----------

let knownRewards = new Set(challengeRewards(store.state).map((r) => r.token));
let knownStones = stonesEarned(store.state);
let knownComplete = challengeComplete(store.state);
let autoPlacing = false;

function placeAutoItems() {
  const pending = autoPending(store.state);
  if (!pending.length || autoPlacing) return;
  autoPlacing = true;
  queueMicrotask(() => {
    for (const t of autoPending(store.state)) {
      const spot = findSlot(store.state.placed, 0.35);
      store.place({ token: t.token, kind: t.kind, x: spot.x, z: spot.z, rot: Math.random() * Math.PI * 2, seed: Math.floor(Math.random() * 1e9) });
    }
    autoPlacing = false;
  });
}

function rewardCard(rarity: Rarity, kicker: string, title: string, text: string, actions: string) {
  const el = $('reveal');
  el.innerHTML = `
    <div class="result ${rarity}" style="--rc:${RARITY_COLORS[rarity]}">
      <div class="burst"></div>
      <div class="result-rarity">${kicker}</div>
      <h1>${title}</h1>
      <p>${text}</p>
      <div class="result-actions">${actions}<button class="btn primary" data-next>Nice</button></div>
    </div>`;
  el.hidden = false;
  sound.chime(rarity);
  el.onclick = (e) => {
    const b = e.target as HTMLElement;
    const see = b.closest('[data-see-token]') as HTMLElement | null;
    if (see) {
      const p = store.state.placed.find((x) => x.token === see.dataset.seeToken);
      closeReveal();
      if (p) {
        world?.focusOn(p.x, p.z);
        syncViewButton();
        setSheet('peek');
      }
    } else if (b.closest('[data-place-circle]')) {
      closeReveal();
      beginPlant('stoneCircle');
    } else if (b.closest('[data-next]')) closeReveal();
  };
}

function checkChallenge(s: State) {
  const rewards = challengeRewards(s);
  const fresh = rewards.filter((r) => !knownRewards.has(r.token));
  knownRewards = new Set(rewards.map((r) => r.token));
  const stones = stonesEarned(s);
  const newStones = stones > knownStones;
  knownStones = stones;
  const complete = challengeComplete(s);
  const newComplete = complete && !knownComplete;
  knownComplete = complete;

  for (const r of fresh) {
    if (r.kind === 'beehive')
      queue(() => rewardCard('rare', 'Weekly sales target hit', 'A beehive', `${r.reason}. It found a spot in your flowerbeds.`, `<button class="btn ghost" data-see-token="${r.token}">See it</button>`));
    if (r.kind === 'birdhouse')
      queue(() => rewardCard('rare', 'Callback slots target hit', 'A birdhouse', `${r.reason}. You controlled the input. It found a spot in your flowerbeds.`, `<button class="btn ghost" data-see-token="${r.token}">See it</button>`));
  }
  if (newStones) {
    const p = liftProgress(s);
    // describe the newest step: the lift whose latest hit is most recent
    const latest = p
      .map((x) => ({ x, date: x.reached ? x.hits[x.reached - 1] ?? '' : '' }))
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const step = latest.x.reached ? `${latest.x.lift.name}: ${fmtStep(latest.x.lift, latest.x.lift.steps[latest.x.reached - 1])}. ` : '';
    const circlePlaced = s.placed.some((x) => x.kind === 'stoneCircle');
    queue(() =>
      rewardCard(
        'epic',
        `Strength step · ${stones}/${totalStones()}`,
        circlePlaced ? 'A stone rises' : 'Your stone circle',
        `${step}${circlePlaced ? 'A new standing stone rises in your circle.' : 'Place your stone circle. Every strength step raises one of its twelve stones.'}`,
        circlePlaced
          ? `<button class="btn ghost" data-see-token="c:circle">See it</button>`
          : `<button class="btn ghost" data-place-circle>Place it</button>`,
      ),
    );
  }
  if (newComplete)
    queue(() =>
      rewardCard('legendary', 'Challenge complete', 'The monument', `Twelve stones, ${LIFTS.length} lifts, and 3+ KZBB a day. You did exactly what you wrote in that notebook.`, `<button class="btn ghost" data-see-token="c:circle">See it</button>`),
    );
  const prog = liftProgress(s).map((x) => x.reached);
  world?.setChallenge(prog, complete);
}

store.subscribe((s) => {
  placeAutoItems();
  checkChallenge(s);
  world?.sync(s.placed);
  world?.setFireflies(sleepNights(s) ? 8 + sleepNights(s) * 3 : 0);
  if (world && world.weather !== weatherNow()) world.setWeather(weatherNow(), s.settings.timeOfDay);
  world?.setHouseLevel(houseLevelFor(wonDays(s).length));
  render();
});

// roll over to a new day if the app stays open past midnight
let lastToday = todayKey();
setInterval(() => {
  const now = todayKey();
  if (now !== lastToday) {
    if (ui.day === lastToday) ui.day = now;
    lastToday = now;
    world?.setWeather(weatherNow(), store.state.settings.timeOfDay);
    render(true);
  }
}, 30_000);

render(true);
placeAutoItems();
world?.setChallenge(liftProgress(store.state).map((x) => x.reached), challengeComplete(store.state));
world?.setFireflies(sleepNights(store.state) ? 8 + sleepNights(store.state) * 3 : 0);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
