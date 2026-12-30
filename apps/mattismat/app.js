/* Bump VERSION (and add a CHANGELOG.md entry) with every change to the app. */
const VERSION = '3.6.0',
  UPDATED = '2026-12-30';
/* each account has its own storage on this device */
const USER = (() => {
  try {
    return localStorage.getItem('mattismat.user');
  } catch (e) {
    return null;
  }
})();
const KEY = 'mattismat.v1.' + (USER || 'nobody'),
  SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'],
  M = ['kcal', 'p', 'c', 'f'];
const $ = s => document.querySelector(s);
/* the tab bar is fixed, so the page keeps a bottom padding equal to its real height (it grows with the iPhone home-indicator inset); style.css reads --bar */
{
  const bar = $('#fab'),
    set = () => {
      if (!bar.hidden && bar.offsetHeight)
        document.documentElement.style.setProperty('--bar', bar.offsetHeight + 'px');
    };
  set();
  if (window.ResizeObserver) new ResizeObserver(set).observe(bar, {box: 'border-box'});
  addEventListener('resize', set);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Math.random().toString(36).slice(2, 10);
const iso = d =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');
const shift = (s, n) => {
  const d = new Date(s + 'T12:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};
const num = v => {
  const n = parseFloat(
    String(v ?? '')
      .replace(/\s/g, '')
      .replace(',', '.')
  );
  return isFinite(n) && n > 0 ? n : 0;
};
const r = n => Math.round(n * 10) / 10;
/* ===== Helpers ===== */
/* amounts may be typed as a sum: 350/2 or 2*150 */
const parseAmt = v => {
  const m = String(v).match(/^\s*(\d+(?:[.,]\d+)?)\s*([\/*x×])\s*(\d+(?:[.,]\d+)?)\s*$/i);
  if (!m) return num(v);
  const a = num(m[1]),
    b = num(m[2 + 1]);
  return m[2] === '/' ? (b ? a / b : 0) : a * b;
};
const scale = (t, k) => {
  const o = {};
  M.forEach(m => (o[m] = r(t[m] * k)));
  return o;
};
/* ===== Data: defaults, goal periods, saving ===== */
/* Goals are periods: each starts on its date and holds until the next one, so a day keeps the goal it had. Weights: one per date. */
const BEGIN = '1970-01-01';
const norm = d => {
  if (!Array.isArray(d.goals) || !d.goals.length)
    d.goals = [
      {
        id: BEGIN,
        from: BEGIN,
        kcal: Math.round(num(d.goal)) || 2000,
        p: Math.round(num(d.pgoal)) || 0
      }
    ];
  if (!Array.isArray(d.weights)) d.weights = [];
  if (!Array.isArray(d.water)) d.water = [];
  /* master switches. Water: on when the newest goal period already tracked it (data from before 3.2.0). Protein: on, as it always was. */
  const pr = d.prefs && typeof d.prefs === 'object' ? d.prefs : {},
    newest = [...d.goals].sort((a, b) => (a.from < b.from ? 1 : -1))[0];
  d.prefs = {
    water: pr.water === undefined ? newest.w !== undefined : !!pr.water,
    protein: pr.protein === undefined ? true : !!pr.protein
  };
  delete d.goal;
  delete d.pgoal;
  return d;
};
const seed = () => norm({foods: [], meals: [], log: []});
let S = seed(),
  stored = true;
try {
  const t = localStorage.getItem(KEY);
  if (t) S = norm(JSON.parse(t));
} catch (e) {
  stored = false;
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    stored = true;
  } catch (e) {
    stored = false;
  }
}
let tab = 'Today',
  day = iso(new Date()),
  lastToday = day,
  ui = null,
  undo = null,
  timer;
const slotNow = () => {
  const h = new Date().getHours();
  return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snacks';
};
const food = id => S.foods.find(f => f.id === id);
/* ===== Tab icons, Progress tab (Week summary and Weight) ===== */
/* tab icons: used instead of words on narrow screens, where only the open tab shows its name */
const ICON = {
  Today: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  Foods: '<path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M9 3.5v3M12 3v4M15 3.5v3"/>',
  Progress: '<path d="M3 20h18"/><path d="M7 20v-6M12 20V5M17 20v-9"/>',
  Settings:
    '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
};
let wr = 90,
  fv = 'Meals' /* Foods tab view: Meals, Ingredients or Shared */,
  pv = 'Week',
  wm = 'kcal' /* what the week bars show: kcal, protein or water */,
  wk = null; /* Monday of the week shown in the Week summary; null means this week */
try {
  if (localStorage.getItem('mattismat.pview') === 'Weight') pv = 'Weight';
  wm = localStorage.getItem('mattismat.wmetric') || 'kcal';
  const fvs = localStorage.getItem('mattismat.fview');
  if (fvs === 'Ingredients' || fvs === 'Shared') fv = fvs;
} catch (e) {}
const monday = d => shift(d, -((new Date(d + 'T12:00').getDay() + 6) % 7));
const wview = () => tab === 'Progress' && pv === 'Weight';
const wsorted = () => [...S.weights].sort((a, b) => (a.date < b.date ? -1 : 1));
const dnum = s => Math.round(new Date(s + 'T12:00').getTime() / 864e5);
const dfmt = (s, y) =>
  new Date(s + 'T12:00').toLocaleDateString(
    'en-GB',
    y ? {day: 'numeric', month: 'short', year: 'numeric'} : {day: 'numeric', month: 'short'}
  );
const kg = n => (Math.round(n * 10) / 10).toFixed(1);
const signed = n => {
  const v = Math.round(n * 10) / 10;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
};
const wchange = (ws, days) => {
  const l = ws[ws.length - 1];
  if (!l) return null;
  const lim = shift(l.date, -days);
  let p = null;
  ws.forEach(w => {
    if (w.date <= lim) p = w;
  });
  return p ? l.kg - p.kg : null;
};
/* average of the weigh-ins in the 7 days up to and including date */
const wavg = (ws, date) => {
  const lo = shift(date, -6),
    a = ws.filter(w => w.date >= lo && w.date <= date);
  return a.length ? a.reduce((t, w) => t + w.kg, 0) / a.length : null;
};
/* Weigh-ins are small grey markers with a faint line; the 7-day average is the accent line (from three weigh-ins on); the goal weight is a dashed line when it is near the data. Hover or touch shows the nearest weigh-in. Sized to its box, redrawn on resize. */
function drawChart() {
  const box = $('#wchart');
  if (!box) return;
  const all = wsorted(),
    from = wr ? shift(iso(new Date()), -wr) : '0000',
    ws = all.filter(w => w.date >= from),
    tw = goalOn(iso(new Date())).tw,
    leg = $('#wleg');
  if (leg) leg.innerHTML = '';
  if (!ws.length) {
    box.innerHTML =
      '<div class="mut empty">' +
      (all.length
        ? 'No weigh-ins in this period.'
        : 'Your weight trend shows up here after your first weigh-in.') +
      '</div>';
    return;
  }
  const W = box.clientWidth,
    H = box.clientHeight,
    ml = 38,
    mr = 16,
    mt = 26,
    mb = 24;
  if (W < 120 || H < 90) return;
  let x0 = dnum(ws[0].date),
    x1 = dnum(ws[ws.length - 1].date);
  if (x1 === x0) {
    x0--;
    x1++;
  }
  const showAvg = ws.length >= 3,
    avgs = ws.map(w => wavg(all, w.date));
  let lo = Math.min(...ws.map(w => w.kg), ...(showAvg ? avgs : [])),
    hi = Math.max(...ws.map(w => w.kg), ...(showAvg ? avgs : []));
  /* the goal weight only joins the chart when it is within 5 kg of the data, so a far goal does not flatten the trend */
  const showGoal = tw > 0 && tw > lo - 5 && tw < hi + 5;
  if (showGoal) {
    lo = Math.min(lo, tw);
    hi = Math.max(hi, tw);
  }
  if (hi - lo < 1) {
    lo -= 0.5;
    hi += 0.5;
  }
  const step = [0.5, 1, 2, 5, 10, 20].find(s => (hi - lo) / s <= 4) || 50;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const X = d => ml + ((dnum(d) - x0) / (x1 - x0)) * (W - ml - mr),
    Y = k => mt + ((hi - k) / (hi - lo)) * (H - mt - mb);
  const pts = ws.map((w, i) => ({
      date: w.date,
      kg: w.kg,
      avg: avgs[i],
      x: X(w.date),
      y: Y(w.kg),
      ay: Y(avgs[i])
    })),
    ticks = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const mid = new Date((x0 + (x1 - x0) / 2) * 864e5 + 432e5),
    midS = iso(mid),
    last = pts[pts.length - 1];
  const xl = [
    [ml, 'start', ws[0].date],
    ...(W >= 380 && x1 - x0 >= 4 ? [[X(midS), 'middle', midS]] : []),
    [W - mr, 'end', ws[ws.length - 1].date]
  ];
  const path = key => pts.map((p, i) => (i ? 'L' : 'M') + r(p.x) + ' ' + r(p[key])).join('');
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight from ${kg(ws[0].kg)} kg on ${dfmt(ws[0].date)} to ${kg(last.kg)} kg on ${dfmt(last.date)}, ${ws.length} weigh-ins${showAvg ? ', 7-day average ' + kg(last.avg) + ' kg' : ''}${showGoal ? ', goal ' + kg(tw) + ' kg' : ''}">
 ${ticks.map(v => `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end" fill="var(--mut)" font-size="11">${r(v)}</text>`).join('')}
 ${xl.map(([x, a, d]) => `<text x="${x}" y="${H - 6}" text-anchor="${a}" fill="var(--mut)" font-size="11">${dfmt(d)}</text>`).join('')}
 ${showGoal ? `<line x1="${ml}" x2="${W - mr}" y1="${Y(tw)}" y2="${Y(tw)}" stroke="var(--mut)" stroke-width="2" stroke-dasharray="6 5"/><text x="${W - mr}" y="${Y(tw) - 6}" text-anchor="end" fill="var(--mut)" stroke="var(--card)" stroke-width="4" paint-order="stroke" font-size="11">Goal ${kg(tw)}</text>` : ''}
 <path d="${path('y')}" fill="none" stroke="var(--mut)" stroke-opacity=".45" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
 ${pts.length <= 60 ? pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--mut)" stroke="var(--card)" stroke-width="2"/>`).join('') : ''}
 ${showAvg ? `<path d="${path('ay')}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
 <text x="${Math.min(last.x, W - mr - 8)}" y="${(showAvg ? Math.min(last.y, last.ay) : last.y) - 11}" text-anchor="${last.x > W - mr - 24 ? 'end' : 'middle'}" fill="var(--fg)" stroke="var(--card)" stroke-width="4" paint-order="stroke" font-size="12" font-weight="600">${kg(showAvg ? last.avg : last.kg)}</text>
 <g id="wh" hidden><line y1="${mt - 6}" y2="${H - mb}" stroke="var(--mut)" stroke-dasharray="3 3"/><circle r="6" fill="var(--mut)" stroke="var(--card)" stroke-width="2"/></g>
 <rect x="${ml}" y="0" width="${W - ml}" height="${H}" fill="transparent"/></svg><div id="wtip" class="tip" hidden></div>`;
  if (leg)
    leg.innerHTML = `<span><i class="lg dot"></i>Weigh-in</span>${showAvg ? '<span><i class="lg line"></i>7-day average</span>' : ''}${showGoal ? '<span><i class="lg dash"></i>Goal</span>' : ''}`;
  const svg = box.querySelector('svg'),
    tip = $('#wtip'),
    hv = svg.querySelector('#wh'),
    line = hv.querySelector('line'),
    dot = hv.querySelector('circle');
  const show = ev => {
    const x = ev.clientX - svg.getBoundingClientRect().left;
    let b = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p.x - x) < Math.abs(pts[b].x - x)) b = i;
    });
    const p = pts[b],
      q = pts[b - 1];
    hv.removeAttribute('hidden');
    line.setAttribute('x1', p.x);
    line.setAttribute('x2', p.x);
    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
    tip.textContent =
      dfmt(p.date, 1) +
      ': ' +
      kg(p.kg) +
      ' kg' +
      (q ? ' (' + signed(p.kg - q.kg) + ')' : '') +
      (showAvg ? ' · avg ' + kg(p.avg) : '');
    tip.hidden = false;
    tip.style.left = Math.min(W - 90, Math.max(90, p.x)) + 'px';
    tip.style.top = (p.y > mt + 30 ? p.y - 40 : p.y + 14) + 'px';
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', () => {
    hv.setAttribute('hidden', '');
    tip.hidden = true;
  });
}
addEventListener('resize', () => {
  if (wview()) drawChart();
});
const goalOn = d => {
  let c = null,
    first = null;
  S.goals.forEach(g => {
    if (!first || g.from < first.from) first = g;
    if (g.from <= d && (!c || g.from > c.from)) c = g;
  });
  return c || first;
};
/* A period holds kcal and protein, and optionally: bulk (reach at least), w (water goal in ml; left out when there is none) and tw (goal weight, kg). Whether water and the protein goal are used at all is the master switch in S.prefs. */
const goalObj = (from, kcal, p, bulk, w, tw) => ({
  id: from,
  from,
  kcal,
  p,
  ...(bulk ? {bulk: true} : {}),
  ...(w > 0 ? {w} : {}),
  ...(tw ? {tw} : {})
});
function setGoal(kcal, p, from, bulk, w, tw) {
  const cur = goalOn(from);
  if (
    cur.kcal === kcal &&
    cur.p === p &&
    !!cur.bulk === !!bulk &&
    (cur.w || 0) === (w || 0) &&
    (cur.tw || 0) === (tw || 0)
  )
    return false;
  S.goals = S.goals.filter(g => g.id !== from).concat(goalObj(from, kcal, p, bulk, w, tw));
  return true;
}
/* Water is optional: with the master switch on, the card shows on every day, with a goal bar where that day's period has a water goal. One total per date. */
const waterOf = d => (S.water.find(x => x.date === d) || {ml: 0}).ml;
const waterOn = () => S.prefs.water;
/* the protein goal of a period, or 0 when the protein switch is off */
const pGoal = G => (S.prefs.protein ? G.p : 0);
const setWater = (d, ml) => {
  S.water = S.water.filter(x => x.date !== d);
  if (ml > 0) S.water.push({id: d, date: d, ml});
};
const waterCard = d => {
  const ml = waterOf(d),
    g = goalOn(d).w || 0;
  return `<div class="card water"><div class="row between"><b>Water</b><span class="mut">${ml}${g ? ' / ' + g : ''} ml</span></div>${g ? `<div class="bar"><i class="${ml >= g ? 'ok' : ''}" style="width:${Math.min(100, (ml / g) * 100)}%"></i></div>` : ''}<div class="row"><button data-a="wateradd" data-v="250">+250</button><button data-a="wateradd" data-v="500">+500</button><button data-a="wateredit">Edit total</button></div></div>`;
};
/* a period is either "stay under" (cutting: green at or under the goal) or "reach at least" (bulking: green at or over it) */
const goalText = G => (G.bulk ? 'Goal at least ' + G.kcal + ' kcal' : 'Goal ' + G.kcal + ' kcal');
const typeSel = (id, bulk) =>
  `<label>Goal type<select ${id[0] === '#' ? `id="${id.slice(1)}"` : `class="${id}"`}><option value="cut" ${bulk ? '' : 'selected'}>Stay under (cutting)</option><option value="bulk" ${bulk ? 'selected' : ''}>Reach at least (bulking)</option></select></label>`;
/* ===== Food maths: ingredients, meals, entries ===== */
/* basis is 100g, 100ml or unit. Mode is g, ml or unit: g and ml are the amount itself, unit is a count (times f.grams for per-100 ingredients) */
const vol = f => f.basis === '100ml';
function calc(f, amt, mode) {
  const k = f.basis === 'unit' ? amt : (mode === 'unit' ? amt * f.grams : amt) / 100;
  const o = {};
  M.forEach(m => (o[m] = r(f[m] * k)));
  return o;
}
const modes = f =>
  f.basis === 'unit' ? ['unit'] : f.grams ? ['unit', vol(f) ? 'ml' : 'g'] : [vol(f) ? 'ml' : 'g'];
const label = (f, amt, mode) =>
  mode === 'unit' ? amt + ' × ' + (f.unit || 'serving') : amt + ' ' + mode;
const defAmt = (f, mode) => (mode === 'unit' ? 1 : 100);
const sum = a =>
  a.reduce(
    (t, e) => {
      M.forEach(m => (t[m] += e[m]));
      return t;
    },
    {kcal: 0, p: 0, c: 0, f: 0}
  );
const line = t => `P ${r(t.p)} · C ${r(t.c)} · F ${r(t.f)}`;
const mealItems = m => m.items.filter(i => !i.fid || food(i.fid));
const itemCalc = i =>
  i.fid
    ? calc(food(i.fid), num(i.amt), i.mode)
    : {kcal: num(i.kcal), p: num(i.p), c: num(i.c), f: num(i.f)};
const itemName = i => (i.fid ? food(i.fid).name : (i.name || '').trim() || 'Typed ingredient');
const cleanItem = (i, meal) =>
  i.fid
    ? {fid: i.fid, amt: num(i.amt), mode: i.mode}
    : {name: (i.name || '').trim() || meal || 'Typed ingredient', ...itemCalc(i)};
const mealTotal = m => sum(mealItems(m).map(itemCalc));
function change(msg, fn) {
  const before = JSON.stringify(S);
  fn();
  save();
  render();
  toast(msg, before);
}
function toast(msg, before) {
  undo = before || null;
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${before ? '<button data-a="undo">Undo</button>' : ''}`;
  t.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (t.hidden = true), 5000);
}
function entry(f, amt, mode, slot) {
  return {
    id: uid(),
    date: day,
    slot,
    name: f.name,
    detail: label(f, amt, mode),
    fid: f.id,
    amt,
    mode,
    ...calc(f, amt, mode)
  };
}
const copyOf = (e, slot) => ({...e, id: uid(), date: day, slot: slot || e.slot});

/* ===== Calendar and day views ===== */
let month = null; /* first day of the month on show, or null for the week view */
const shiftMonth = (s, n) => {
  const d = new Date(s + 'T12:00');
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return iso(d);
};
function cell(d, weekday, alt) {
  const es = S.log.filter(e => e.date === d),
    k = Math.round(sum(es).kcal),
    G = goalOn(d),
    gk = G.kcal,
    st = !es.length ? '' : (G.bulk ? k < gk : k > gk) ? 'missed' : 'met',
    dt = new Date(d + 'T12:00'),
    now = iso(new Date());
  return `<button class="${st} ${alt ? 'alt' : ''} ${d === day ? 'sel' : ''} ${d === now ? 'now' : ''}" data-a="goto" data-v="${d}" title="${es.length ? k + ' of ' + gk + ' kcal' : goalText(G)}" aria-label="${dt.toDateString()}, ${es.length ? k + ' of ' + gk + ' kcal, ' + (st === 'missed' ? (G.bulk ? 'below goal' : 'over goal') : G.bulk ? 'goal reached' : 'within goal') : 'nothing logged, goal ' + gk + ' kcal'}" ${d === day ? 'aria-current="date"' : ''}>${weekday ? dt.toLocaleDateString('en-GB', {weekday: 'short'}) : ''}<b>${dt.getDate()}</b></button>`;
}
const weekday = d => (new Date(d + 'T12:00').getDay() + 6) % 7;
/* Days that fall under a different goal period are tinted in alternating bands, and a note below the calendar lists the goals. */
const bands = ds => {
  let alt = false,
    prev = null;
  return ds.map(d => {
    const id = goalOn(d).id;
    if (prev !== null && id !== prev) alt = !alt;
    prev = id;
    return alt;
  });
};
const goalLine = G =>
  (G.bulk ? 'at least ' : '') +
  G.kcal +
  ' kcal' +
  (S.prefs.protein && G.p ? ' · protein ' + G.p + ' g' : '') +
  (S.prefs.water && G.w ? ' · water ' + G.w + ' ml' : '');
function periodNote(ds) {
  const gs = [];
  ds.forEach(d => {
    const G = goalOn(d),
      last = gs[gs.length - 1];
    if (last && last.G.id === G.id) last.to = d;
    else gs.push({G, from: d, to: d});
  });
  if (gs.length < 2) return '';
  return `<div class="periods">${gs.map((g, i) => `<div><i class="pk ${i % 2 ? 'alt' : ''}"></i>${g.from === g.to ? dfmt(g.from) : dfmt(g.from) + ' – ' + dfmt(g.to)}: ${goalLine(g.G)}</div>`).join('')}</div>`;
}
function calendar() {
  const nav = (a, l, t) => `<button data-a="${a}" data-v="${l}">${t}</button>`;
  const today = '<button data-a="today">Today</button>';
  if (!month) {
    const mon = shift(day, -weekday(day)),
      ds = [0, 1, 2, 3, 4, 5, 6].map(n => shift(mon, n)),
      bd = bands(ds);
    return `<div class="week">${ds.map((x, i) => cell(x, true, bd[i])).join('')}</div>${periodNote(ds)}
  <div class="calnav">${nav('day', -7, '‹ Week')}${today}<button data-a="month">Month</button>${nav('day', 7, 'Week ›')}</div>`;
  }
  const d = new Date(month + 'T12:00'),
    n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
    ds = Array.from({length: n}, (_, i) => shift(month, i)),
    bd = bands(ds);
  return `<div class="card"><div class="row between"><button data-a="turn" data-v="-1" aria-label="Previous month">‹</button><b>${d.toLocaleDateString('en-GB', {month: 'long', year: 'numeric'})}</b><button data-a="turn" data-v="1" aria-label="Next month">›</button></div>
 <div class="week">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(x => `<span>${x}</span>`).join('')}${'<span></span>'.repeat(weekday(month))}${ds.map((x, i) => cell(x, false, bd[i])).join('')}</div>${periodNote(ds)}</div>
 <div class="calnav two">${today}<button data-a="month">Show week</button></div>`;
}
const perOf = e => e.per || scale(e, 1);
/* "save as" buttons for a logged entry; hidden when the ingredient or meal it came from still exists */
const saveas = e => {
  const ing = !(e.fid && food(e.fid)),
    meal = !(e.mid && S.meals.some(m => m.id === e.mid));
  return ing || meal
    ? `<div class="row">${ing ? '<button data-a="asfood">Save as ingredient</button>' : ''}${meal ? '<button data-a="asmeal">Save as meal</button>' : ''}</div>`
    : '';
};
const prevEntries = slot => S.log.filter(e => e.date === shift(day, -1) && e.slot === slot);
const prevName = () => (day === iso(new Date()) ? 'yesterday' : 'the day before');
const dayName = () => {
  const now = iso(new Date());
  return day === now
    ? 'today'
    : day === shift(now, -1)
      ? 'yesterday'
      : new Date(day + 'T12:00').toLocaleDateString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short'
        });
};
/* ===== Rendering the tabs ===== */
/* ===== Week summary (Progress tab) ===== */
const thisMonday = () => monday(iso(new Date()));
function weekDays(mon) {
  const now = iso(new Date());
  return [0, 1, 2, 3, 4, 5, 6].map(n => {
    const d = shift(mon, n),
      es = S.log.filter(e => e.date === d),
      t = sum(es),
      G = goalOn(d),
      k = Math.round(t.kcal);
    return {
      d,
      G,
      k,
      t,
      logged: es.length > 0,
      past: d <= now,
      met: es.length > 0 && !(G.bulk ? k < G.kcal : k > G.kcal),
      ml: waterOf(d)
    };
  });
}
const r0 = n => Math.round(n);
const avgOf = (a, f) => (a.length ? a.reduce((t, x) => t + f(x), 0) / a.length : 0);
/* Averages and counts use finished days only: today is still being filled in and would pull them down. */
function weekView(mon) {
  const now = iso(new Date()),
    days = weekDays(mon),
    past = days.filter(x => x.d < now),
    lg = past.filter(x => x.logged),
    todayIn = days.some(x => x.d === now && x.logged),
    note = todayIn ? 'Today counts once it is over.' : '',
    ws = wsorted(),
    pg = days.map(x => pGoal(x.G)).find(Boolean) || 0,
    mets = [
      ['kcal', 'Calories'],
      ...(S.prefs.protein ? [['protein', 'Protein']] : []),
      ...(S.prefs.water ? [['water', 'Water']] : [])
    ],
    mk = mets.some(m => m[0] === wm) ? wm : 'kcal',
    /* each metric: how to read a day, its goal, and whether the goal is a minimum (protein, water) or a limit (calories on a cut) */
    M = {
      kcal: {unit: 'kcal', has: x => x.logged, v: x => x.k, g: x => x.G.kcal, min: x => x.G.bulk},
      protein: {
        unit: 'g',
        has: x => x.logged,
        v: x => Math.round(x.t.p),
        g: x => pGoal(x.G) || 0,
        min: () => true
      },
      water: {unit: 'ml', has: x => x.ml > 0, v: x => x.ml, g: x => x.G.w || 0, min: () => true}
    }[mk],
    reached = x => (M.min(x) ? M.v(x) >= M.g(x) : M.v(x) <= M.g(x)),
    lgm = past.filter(M.has),
    avgK = Math.round(avgOf(lgm, M.v)),
    prevLg = weekDays(shift(mon, -7)).filter(M.has),
    prevK = Math.round(avgOf(prevLg, M.v)),
    onGoal = lgm.filter(reached).length,
    anyGoal = days.some(x => M.g(x) > 0),
    top = Math.max(1, ...days.map(x => Math.max(M.v(x), M.g(x)))),
    wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    waterDays = past.filter(x => x.ml > 0),
    trackW = S.prefs.water,
    wGoal = days.find(x => x.G.w)?.G.w || 0;
  const before = [...ws].reverse().find(w => w.date < mon),
    inWeek = ws.filter(w => w.date >= mon && w.date <= shift(mon, 6)),
    wlast = inWeek[inWeek.length - 1],
    wfrom = before || inWeek[0];
  const label =
    (mon === thisMonday() ? 'This week' : mon === shift(thisMonday(), -7) ? 'Last week' : '') +
    (mon === thisMonday() || mon === shift(thisMonday(), -7) ? ' · ' : '') +
    dfmt(mon) +
    ' – ' +
    dfmt(shift(mon, 6));
  return `<div class="ph"><h2>Progress</h2>${pvChips()}</div>
 <div class="row between wknav"><button data-a="wkmove" data-v="-1" aria-label="Previous week">‹</button><b>${label}</b><button data-a="wkmove" data-v="1" aria-label="Next week" ${mon >= thisMonday() ? 'disabled' : ''}>›</button></div>
 <div class="card span"><h3>${mets.find(m => m[0] === mk)[1]}</h3>
  ${
    mets.length > 1
      ? `<div class="chips wr wm">${mets.map(m => `<button data-a="wmetric" data-v="${m[0]}" class="${mk === m[0] ? 'on' : ''}">${m[1]}</button>`).join('')}</div>`
      : ''
  }
  ${
    lgm.length
      ? `<div><span class="big">${avgK}</span> ${M.unit} a day</div><div class="mut">${lgm.length} of ${past.length} finished days logged${anyGoal ? ' · ' + onGoal + ' on goal' : ''}${prevLg.length ? ' · ' + (avgK - prevK >= 0 ? '+' : '−') + Math.abs(avgK - prevK) + ' ' + M.unit + ' a day vs the week before' : ''}${note ? ' · ' + note : ''}</div>`
      : `<div class="mut">${days.some(x => x.d === now && M.has(x)) ? 'No finished day logged yet. Today counts once it is over.' : mk === 'water' ? 'No water logged this week.' : 'Nothing logged this week.'}</div>`
  }
  <div class="wbars">${days
    .map((x, i) => {
      const has = M.has(x),
        v = M.v(x),
        g = M.g(x),
        st = !has ? '' : !g ? 'plain' : reached(x) ? 'met' : M.min(x) && x.d >= now ? '' : 'missed',
        tag = (on, label, val) => `<small class="${on ? '' : 's2'}">${label}${val}</small>`,
        txt = has ? v + (g ? ' of ' + g : '') + ' ' + M.unit : 'nothing logged',
        all = x.logged
          ? x.k + ' kcal, protein ' + r(x.t.p) + ' g' + (trackW ? ', water ' + x.ml + ' ml' : '')
          : 'nothing logged';
      return `<button data-a="wkday" data-v="${x.d}" aria-label="${wd[i]} ${dfmt(x.d)}: ${all}" title="${txt}"><span class="col"><i class="b ${st}" style="height:${has ? Math.max(3, (v / top) * 100) : 0}%"></i>${g ? `<i class="gt" style="bottom:${(g / top) * 100}%"></i>` : ''}</span><span>${wd[i]}</span>${tag(mk === 'kcal', '', x.logged ? x.k : '–')}${tag(mk === 'protein', 'P ', x.logged ? r0(x.t.p) : '–')}${trackW ? tag(mk === 'water', 'W ', x.ml > 0 ? x.ml : '–') : ''}</button>`;
    })
    .join('')}</div>
  <div class="mut">${anyGoal ? 'Dashed line: goal. ' : ''}Under the bars: kcal, P protein (g)${trackW ? ', W water (ml)' : ''}. Tap a day to open it.</div></div>
 <div class="card"><h3>Macros, daily average</h3>${
   lg.length
     ? `<div class="macros"><div><b style="color:var(--p)">${r(avgOf(lg, x => x.t.p))} g</b><span class="mut">Protein${pg ? ' / ' + pg : ''}</span></div><div><b style="color:var(--c)">${r(avgOf(lg, x => x.t.c))} g</b><span class="mut">Carbs</span></div><div><b style="color:var(--f)">${r(avgOf(lg, x => x.t.f))} g</b><span class="mut">Fat</span></div></div>${pg ? `<div class="mut">Protein goal reached on ${lg.filter(x => x.t.p >= (x.G.p || Infinity)).length} of ${lg.length} logged days.${note ? ' ' + note : ''}</div>` : note ? `<div class="mut">${note}</div>` : ''}`
     : `<div class="mut">${todayIn ? 'No finished day logged yet. ' + note : 'Nothing logged this week.'}</div>`
 }</div>
 ${
   trackW
     ? `<div class="card"><h3>Water</h3>${waterDays.length ? `<div><span class="big">${Math.round(avgOf(waterDays, x => x.ml))}</span> ml a day</div><div class="mut">${waterDays.length} days logged${wGoal ? ' · goal reached on ' + waterDays.filter(x => x.ml >= (x.G.w || Infinity)).length : ''}</div>` : `<div class="mut">${days.some(x => x.d === now && x.ml > 0) ? 'No finished day with water yet. Today counts once it is over.' : 'No water logged this week.'}</div>`}</div>`
     : ''
 }
 <div class="card"><h3>Weight</h3>${
   wlast
     ? `<div><span class="big">${wfrom && wfrom !== wlast ? signed(wlast.kg - wfrom.kg) : kg(wlast.kg)}</span> kg</div><div class="mut">${wfrom && wfrom !== wlast ? kg(wfrom.kg) + ' on ' + dfmt(wfrom.date) + ' to ' + kg(wlast.kg) + ' on ' + dfmt(wlast.date) : 'Weighed ' + kg(wlast.kg) + ' kg on ' + dfmt(wlast.date) + '. No earlier weigh-in to compare with.'}</div>`
     : '<div class="mut">No weigh-ins this week. Add one under Weight.</div>'
 }</div>`;
}
/* ===== Shared meals: one list on the server that every account can read, see docs/architecture.md ===== */
let sh = null /* the list: null = not loaded, false = could not load */,
  shBusy = false,
  shq = '',
  shopen = null;
async function loadShared() {
  if (shBusy) return;
  shBusy = true;
  try {
    const res = await fetch('api/shared', {cache: 'no-store'});
    if (res.status === 401) return showLogin('Please log in again.');
    if (!res.ok) throw 0;
    sh = (await res.json()).meals;
  } catch (e) {
    sh = false;
  }
  shBusy = false;
  if (tab === 'Foods' && fv === 'Shared' && !ui) render();
}
async function shPost(url, body, done) {
  try {
    const res = await post(url, body);
    if (res.status === 401) return showLogin('Please log in again.');
    const bad = {
      409: 'A shared meal with that name already exists',
      429: 'The Shared meals list is full',
      400: 'Could not share that meal',
      404: 'That shared meal is gone'
    };
    if (!res.ok) return toast(bad[res.status] || 'Cannot reach your server');
    toast(done);
    sh = null;
    shopen = null;
    if (tab === 'Foods' && fv === 'Shared' && !ui) render();
  } catch (e) {
    toast('Cannot reach your server');
  }
}
function shRows() {
  const q = shq.trim().toLowerCase(),
    list = sh.filter(m => m.name.toLowerCase().includes(q) || m.by.includes(q));
  if (!list.length)
    return `<div class="mut">${sh.length ? 'Nothing matches that.' : 'Nothing shared yet. Open one of your meals under Meals and tap Share.'}</div>`;
  return list
    .map(
      m =>
        `<div class="ent col"><button class="item" data-a="shopen" data-v="${esc(m.id)}" aria-expanded="${shopen === m.id}"><span>${esc(m.name)}<small>${esc(m.by)} · P ${r(m.p)}</small></span><b>${Math.round(m.kcal)} kcal</b></button>${
          shopen === m.id
            ? `<div class="shd"><div class="mut">Per portion: ${Math.round(m.kcal)} kcal · ${line(m)}</div><div class="row"><button class="go" data-a="shsave" data-v="${esc(m.id)}">Save to my meals</button>${m.mine ? `<button data-a="shdel" data-v="${esc(m.id)}">Remove</button>` : ''}</div></div>`
            : ''
        }</div>`
    )
    .join('');
}
const shView = () =>
  `<div class="card"><h3>Shared meals</h3><div class="mut">Meals other people have shared. Saving one copies it to your own meals.</div>${
    sh === false
      ? '<div class="over">Cannot reach your server.</div><div class="row"><button data-a="shload">Try again</button></div>'
      : sh === null
        ? '<div class="mut">Loading…</div>'
        : `<input id="shq" type="search" placeholder="Search shared meals" value="${esc(shq)}" aria-label="Search shared meals"><div id="shlist">${shRows()}</div>`
  }</div>`;
const fvChips = () =>
  `<div class="chips wr pv">${['Meals', 'Ingredients', 'Shared'].map(v => `<button data-a="fview" data-v="${v}" class="${fv === v ? 'on' : ''}">${v}</button>`).join('')}</div>`;
const pvChips = () =>
  `<div class="chips wr pv">${['Week', 'Weight'].map(v => `<button data-a="pview" data-v="${v}" class="${pv === v ? 'on' : ''}">${v}</button>`).join('')}</div>`;
function render() {
  if (tab === 'Foods' && fv === 'Shared' && sh === null && !shBusy) loadShared();
  const today = S.log.filter(e => e.date === day),
    t = sum(today),
    G = goalOn(day),
    left = G.kcal - Math.round(t.kcal),
    now = iso(new Date()),
    hasPrev = S.log.some(e => e.date === shift(day, -1));
  const title =
    day === now
      ? 'Today'
      : day === shift(now, -1)
        ? 'Yesterday'
        : new Date(day + 'T12:00').toLocaleDateString('en-GB', {
            weekday: 'short',
            day: 'numeric',
            month: 'short'
          });
  const views = {};
  views.Today = `<div class="side"><div class="row between"><button data-a="day" data-v="-1" aria-label="Previous day">‹</button><h2>${title}</h2><button data-a="day" data-v="1" aria-label="Next day">›</button></div>
 ${calendar()}
 ${stored ? '' : '<div class="card over">This browser is not saving data. Anything you add will be lost when you close the page.</div>'}
 <div class="card"><div><span class="big ${G.bulk ? (left <= 0 ? 'ok' : '') : left < 0 ? 'over' : ''}">${Math.abs(left)}</span> kcal ${G.bulk ? (left > 0 ? 'to go' : left === 0 ? '· goal reached' : 'above goal') : left < 0 ? 'over' : 'left'}</div>
 <div class="bar"><i class="${G.bulk ? (left <= 0 ? 'ok' : '') : left < 0 ? 'over' : ''}" style="width:${Math.min(100, (t.kcal / (G.kcal || 1)) * 100)}%"></i></div>
 <div class="row between mut"><span>${Math.round(t.kcal)} eaten</span><span>${goalText(G)}</span></div>
 <div class="macros"><div><b style="color:var(--p)">${r(t.p)} g</b><span class="mut">Protein${pGoal(G) ? ' / ' + pGoal(G) : ''}</span></div><div><b style="color:var(--c)">${r(t.c)} g</b><span class="mut">Carbs</span></div><div><b style="color:var(--f)">${r(t.f)} g</b><span class="mut">Fat</span></div></div></div>
 <button id="addbtn" class="go" data-a="open">Add meal to ${dayName()}</button>
 ${waterOn(day) ? waterCard(day) : ''}
 </div><div class="log">${SLOTS.map(s => {
   const es = today.filter(e => e.slot === s);
   return `<div class="card slot"><div class="row between"><h3>${s}</h3><span class="mut">${Math.round(sum(es).kcal)} kcal</span></div>
  <div class="ents">${es.map(e => `<div class="ent"><button class="item" data-a="entry" data-v="${esc(e.id)}"><span>${esc(e.name)}<small>${esc(e.detail)} · ${line(e)}</small></span><b>${Math.round(e.kcal)}</b></button><button class="x" data-a="quickdel" data-v="${esc(e.id)}" aria-label="Remove ${esc(e.name)}">×</button></div>`).join('')}</div>
  <div class="row"><button data-a="open" data-v="${s}">Add</button>${hasPrev ? `<button data-a="copyprev" data-v="${s}">Copy previous</button>` : ''}</div></div>`;
 }).join('')}</div>`;
  views.Foods = `<div class="ph"><h2>Foods</h2>${fvChips()}</div>${
    fv === 'Shared'
      ? shView()
      : fv === 'Meals'
        ? saved(
            'Saved meals',
            favFirst(S.meals).map(m => mrow('homemeal', m)),
            'newmeal',
            'Create a meal',
            'No saved meals yet. Save the things you eat often as meals.'
          )
        : saved(
            'Saved ingredients',
            favFirst(S.foods).map(x => frow('homefood', x)),
            'newfood',
            'Create an ingredient',
            'No saved ingredients yet.'
          )
  }`;
  if (pv === 'Weight') {
    const ws = wsorted(),
      last = ws[ws.length - 1],
      ch = days => {
        const c = wchange(ws, days);
        return c === null ? '–' : signed(c);
      },
      desc = [...ws].reverse().slice(0, 60);
    views.Progress = `<div class="ph"><h2>Progress</h2>${pvChips()}</div>
 <div class="side"><div class="card"><h3>Weigh-in</h3>
  <div class="grid"><label>Weight, kg<input id="wkg" inputmode="decimal" autocomplete="off" placeholder="${last ? kg(last.kg) : '0.0'}"></label><label>Date<input id="wdate" type="date" value="${now}" max="${now}"></label></div>
  <button class="go" data-a="wsave">Save weight</button></div>
  <div class="card"><h3>Now</h3>${
    last
      ? `<div><span class="big">${kg(last.kg)}</span> kg</div><div class="mut">Weighed ${dfmt(last.date, 1)}${wavg(ws, last.date) !== null && ws.filter(w => w.date > shift(last.date, -7)).length > 1 ? ' · 7-day average ' + kg(wavg(ws, last.date)) : ''}${goalOn(now).tw ? ' · goal ' + kg(goalOn(now).tw) + ' (' + (Math.abs(last.kg - goalOn(now).tw) < 0.05 ? 'reached' : kg(Math.abs(last.kg - goalOn(now).tw)) + ' kg ' + (last.kg > goalOn(now).tw ? 'to lose' : 'to gain')) + ')' : ''}</div>
  <div class="macros"><div><b>${ch(7)}</b><span class="mut">7 days</span></div><div><b>${ch(30)}</b><span class="mut">30 days</span></div><div><b>${ws.length > 1 ? signed(last.kg - ws[0].kg) : '–'}</b><span class="mut">Since ${dfmt(ws[0].date)}</span></div></div>`
      : '<div class="mut">No weigh-ins yet. Save your first weight above.</div>'
  }</div></div>
 <div class="log"><div class="card"><div class="row between"><h3>Trend</h3><div class="chips wr">${[
   [30, '1 month'],
   [90, '3 months'],
   [365, '1 year'],
   [0, 'All']
 ]
   .map(
     ([n, l]) =>
       `<button data-a="wrange" data-v="${n}" class="${wr === n ? 'on' : ''}">${l}</button>`
   )
   .join('')}</div></div><div id="wchart"></div><div id="wleg" class="legend"></div></div>
  <div class="card slot"><h3>History</h3>${
    desc.length
      ? `<div class="ents">${desc
          .map(w => {
            const i = ws.indexOf(w),
              p = ws[i - 1];
            return `<div class="ent"><button class="item" data-a="wedit" data-v="${w.date}"><span>${dfmt(w.date, 1)}<small>${p ? signed(w.kg - p.kg) + ' kg since ' + dfmt(p.date) : 'First weigh-in'}</small></span><b>${kg(w.kg)} kg</b></button><button class="x" data-a="wdel" data-v="${w.date}" aria-label="Remove weigh-in from ${dfmt(w.date, 1)}">×</button></div>`;
          })
          .join('')}</div>${ws.length > 60 ? '<div class="mut">Showing the latest 60.</div>' : ''}`
      : '<div class="mut">Your weigh-ins are listed here. Tap one to change it.</div>'
  }</div></div>`;
  } else views.Progress = weekView(wk || thisMonday());
  views.Settings = `<h2>Settings</h2>
 <div class="card"><div class="row between"><h3>Goals</h3><button class="link" data-a="goals">History</button></div><div class="grid gg"><label>Daily kcal<input id="goal" inputmode="numeric" value="${goalOn(now).kcal}"></label>${S.prefs.protein ? `<label>Protein g<input id="pgoal" inputmode="numeric" value="${goalOn(now).p || ''}"></label>` : ''}${S.prefs.water ? `<label>Water ml<input id="wgoal" inputmode="numeric" value="${goalOn(now).w || ''}"></label>` : ''}</div>${typeSel('#gtype', goalOn(now).bulk)}<label>Goal weight, kg (optional)<input id="twgoal" inputmode="decimal" value="${goalOn(now).tw || ''}"></label><label class="sw"><span>Protein goal</span><input type="checkbox" role="switch" id="ptrack" ${S.prefs.protein ? 'checked' : ''}></label><label class="sw"><span>Water goal</span><input type="checkbox" role="switch" id="wtrack" ${S.prefs.water ? 'checked' : ''}></label><div class="mut">A new goal starts today. Earlier days keep the goal they had. For a past goal, open History.</div></div>
 <div class="card"><h3>Your data</h3><div class="mut">Stored only in this browser. Export a backup now and then. The CSV uses the Simple Calories layout.</div><div class="mut" id="lastsync"></div>
 <div class="row"><button data-a="json">Back up everything</button><button data-a="csv">Export CSV</button></div>
 <label>Import a CSV or backup file<input id="file" type="file" accept=".csv,.json,text/csv,application/json"></label><textarea id="out" hidden rows="6" style="width:100%"></textarea></div>`;
  $('#app').className =
    tab === 'Progress' ? (pv === 'Weight' ? 'weight' : 'summary') : tab.toLowerCase();
  $('#app').innerHTML = views[tab];
  $('nav').innerHTML = Object.keys(views)
    .map(
      v =>
        `<button data-a="tab" data-v="${v}" aria-label="${v}" title="${v}" ${v === tab ? 'class="on" aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[v]}</svg><span>${v}</span></button>`
    )
    .join('');
  if (wview()) drawChart();
}

/* ===== Add and edit screens (sheet) ===== */
const slotSel = (l = 'Log under') =>
  `<label>${l}<select id="slot">${SLOTS.map(s => `<option ${s === ui.slot ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`;
const head = t =>
  `<div class="row between"><h2>${t}</h2><button data-a="close">Close</button></div>`;
const stepper = (l, v) =>
  `<div class="lab">${l}</div><div class="stepper"><button data-a="mdec" aria-label="Fewer">−</button><b id="multv" aria-live="polite">${r(num(v))}</b><button data-a="minc" aria-label="More">+</button></div><div class="chips">${[0.5, 1, 2, 3, 4].map(n => `<button data-a="mset" data-v="${n}" class="${num(v) === n ? 'on' : ''}">${n === 0.5 ? '½' : n}</button>`).join('')}</div>`;
const field = (id, l, v, dec = true) =>
  `<label>${l}<input id="${id}" ${dec ? 'inputmode="decimal"' : ''} value="${esc(v ?? '')}" autocomplete="off"></label>`;
function sheet() {
  const el = $('#sheet');
  el.hidden = !ui;
  $('#fab').hidden = !!ui;
  document.body.style.overflow = ui ? 'hidden' : '';
  if (!ui) return;
  let h = '';
  if (ui.v === 'list') {
    h =
      head('Add to ' + dayName()) +
      slotSel() +
      `<div class="addrow"><button class="go" data-a="new">Create an ingredient</button><button data-a="build">Create a meal</button><button data-a="quickform">One-off entry</button></div>
  <input id="q" placeholder="Search saved meals, ingredients and history" value="${esc(ui.q || '')}" aria-label="Search"><div id="results">${results()}</div>`;
  } else if (ui.v === 'amount') {
    const f = food(ui.fid);
    h =
      head(esc(f.name)) +
      `<div class="card">${slotSel()}<div class="row">${modes(f)
        .map(
          m =>
            `<button class="${m === ui.mode ? 'on' : ''}" data-a="mode" data-v="${m}">${m === 'unit' ? esc(f.unit || 'serving') : m === 'ml' ? 'Millilitres' : 'Grams'}</button>`
        )
        .join('')}</div>
  ${field('amt', ui.mode === 'ml' ? 'Millilitres drunk' : ui.mode === 'g' ? 'Grams eaten' : 'How many', ui.amt)}<div id="prev"></div><button class="go" data-a="log">${ui.eid ? 'Update entry' : 'Add to log'}</button>
  ${ui.eid ? '<div class="row"><button data-a="again">Add a copy today</button><button data-a="delentry">Remove entry</button></div>' + saveas(S.log.find(x => x.id === ui.eid)) : ''}</div>`;
  } else if (ui.v === 'copy') {
    const es = prevEntries(ui.from),
      on = es.filter(e => !ui.skip.includes(e.id)),
      have = SLOTS.filter(x => prevEntries(x).length);
    h =
      head('Copy from ' + prevName()) +
      `<div class="card"><div class="grid"><label>Copy from<select id="from">${have.map(x => `<option ${x === ui.from ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${slotSel('Copy to')}</div>
  <div>${es.map(e => `<label class="pick"><input type="checkbox" data-id="${esc(e.id)}" ${ui.skip.includes(e.id) ? '' : 'checked'}><span>${esc(e.name)}<small>${esc(e.detail)}</small></span><b>${Math.round(e.kcal)}</b></label>`).join('')}</div>
  <button class="go" data-a="docopy" ${on.length ? '' : 'disabled'}>${on.length ? `Copy ${on.length} ${on.length === 1 ? 'item' : 'items'} (${Math.round(sum(on).kcal)} kcal)` : 'Nothing selected'}</button></div>`;
  } else if (ui.v === 'food') {
    const f = ui.d;
    h =
      head(ui.fid ? 'Edit ingredient' : 'New ingredient') +
      `<div class="card">${field('name', 'Name', f.name, false)}
  <label>Nutrition values are per<select id="basis"><option value="100g">100 g (food)</option><option value="100ml" ${f.basis === '100ml' ? 'selected' : ''}>100 ml (drink)</option><option value="unit" ${f.basis === 'unit' ? 'selected' : ''}>1 serving or piece</option></select></label>
  <div class="grid">${field('kcal', 'kcal', f.kcal)}${field('p', 'Protein g', f.p)}${field('c', 'Carbs g', f.c)}${field('f', 'Fat g', f.f)}
  ${field('unit', 'Unit name (slice, scoop)', f.unit, false)}<div id="gw">${field('grams', (f.basis === '100ml' ? 'Millilitres' : 'Grams') + ' in 1 unit (optional)', f.grams || '')}</div></div>
  <button class="go" data-a="savefood">Save ingredient</button>${ui.manage && ui.fid ? '<div class="row"><button data-a="tomeal">Make it a meal</button><button data-a="delfood">Delete ingredient</button></div>' : ''}</div>`;
  } else if (ui.v === 'serve') {
    const e = S.log.find(x => x.id === ui.eid);
    h =
      head(esc(e.name)) +
      `<div class="card">${slotSel()}${stepper('Servings', ui.mult)}<div class="mut">${esc(String(e.detail || '').replace(/^[\d.]+ servings: /, ''))}</div><div id="prev"></div><button class="go" data-a="saveserve">Update entry</button>
  <div class="row"><button data-a="again">Add a copy today</button><button data-a="delentry">Remove entry</button></div>${saveas(e)}</div>`;
  } else if (ui.v === 'quick') {
    const e = ui.d;
    h =
      head(ui.eid ? 'Edit entry' : 'One-off entry') +
      `<div class="card">${slotSel()}${field('name', 'Name', e.name, false)}<div class="grid">${field('kcal', 'kcal', e.kcal)}${field('p', 'Protein g', e.p)}${field('c', 'Carbs g', e.c)}${field('f', 'Fat g', e.f)}</div>
  ${ui.eid ? '' : `<label>The values above are for<select id="qbasis"><option value="all">the whole entry</option><option value="100g">100 g</option><option value="100ml">100 ml</option></select></label><div id="qamt" hidden>${field('qa', 'Amount eaten (g)', '')}<div class="mut">You can type a sum, such as 350/2 for half of a 350 g pizza.</div></div>`}<div id="prev"></div>
  <button class="go" data-a="savequick">${ui.eid ? 'Update entry' : 'Add to log'}</button><button data-a="keep">Add to saved ingredients</button>
  ${ui.eid ? '<div class="row"><button data-a="again">Add a copy today</button><button data-a="delentry">Remove entry</button></div>' + saveas(S.log.find(x => x.id === ui.eid)) : ''}</div>`;
  } else if (ui.v === 'build') {
    h =
      head(ui.mid ? esc(ui.name || 'Saved meal') : 'Create a meal') +
      `<div class="card">${ui.manage ? '' : slotSel()}${field('mname', 'Meal name (needed to save it)', ui.name, false)}
  ${ui.items
    .map((i, n) => {
      const f = i.fid && food(i.fid);
      if (f && !modes(f).includes(i.mode)) i.mode = modes(f)[0];
      const rm = `<button data-a="rm" data-v="${n}">Remove</button>`;
      const inp = (k, l, dec = true) =>
        `<label>${l}<input id="ci${n}${k}" class="ci" data-n="${n}" data-k="${k}" ${dec ? 'inputmode="decimal"' : ''} value="${esc(i[k] || '')}" autocomplete="off"></label>`;
      if (!f)
        return `<div class="row between"><b>Typed ingredient</b>${rm}</div>${inp('name', 'Name (optional)', false)}<div class="grid">${inp('kcal', 'kcal')}${inp('p', 'Protein g')}${inp('c', 'Carbs g')}${inp('f', 'Fat g')}</div>`;
      return `<div class="row between"><b style="min-width:0">${esc(f.name)}</b>${rm}</div><div class="grid"><label>Amount<input class="ia" data-n="${n}" inputmode="decimal" value="${i.amt}"></label><label>Unit<select class="im" data-n="${n}">${modes(
        f
      )
        .map(
          m =>
            `<option value="${m}" ${m === i.mode ? 'selected' : ''}>${m === 'unit' ? esc(f.unit || 'serving') : m === 'ml' ? 'ml' : 'grams'}</option>`
        )
        .join('')}</select></label></div>`;
    })
    .join('')}
  <button data-a="custom">Type in an ingredient or the whole meal</button>
  <label>Or pick a saved ingredient<select id="ing"><option value="">Choose one</option>${S.foods.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label>
  ${ui.manage ? '' : stepper('Servings', ui.mult ?? '1')}<div id="prev"></div>${ui.manage ? `<button class="go" data-a="savemeal">Save meal</button>${ui.mid ? '<button data-a="sharemeal">Share with everyone</button><button data-a="delmeal">Delete meal</button>' : ''}` : `<button class="go" data-a="logmeal">Add to ${dayName()}</button><button data-a="savemeal">${ui.mid ? 'Save changes to meal' : 'Save to saved meals'}</button>`}</div>`;
  }
  if (ui.v === 'water') {
    h =
      head('Water for ' + dayName()) +
      `<div class="card"><label>Total for the day, ml<input id="wml" inputmode="numeric" autocomplete="off" value="${waterOf(day) || ''}"></label><div class="mut">Set the whole day's total. Leave it empty to clear it.</div><button class="go" data-a="watersave">Save total</button></div>`;
  }
  if (ui.v === 'goals') {
    const gs = [...S.goals].sort((a, b) => (a.from < b.from ? 1 : -1)),
      now = iso(new Date());
    h =
      head('Goal history') +
      `<div class="card"><h3>Add a goal period</h3><div class="mut">For a goal you had in the past, or one that starts later. It holds from its date until the next period starts. Example: you had 2400 kcal until 23 Nov and 2000 since. Set the oldest period below to 2400, then add 2000 from 23 Nov.</div>
  <div class="grid3"><label>From<input id="gfrom" type="date" value="${now}"></label><label>kcal<input id="gk" inputmode="numeric" value="${goalOn(now).kcal}"></label>${S.prefs.protein ? `<label>Protein g<input id="gp" inputmode="numeric" value="${goalOn(now).p || ''}"></label>` : ''}${S.prefs.water ? `<label>Water ml<input id="gw" inputmode="numeric" value="${goalOn(now).w || ''}"></label>` : ''}</div>${typeSel('#gb', goalOn(now).bulk)}<button class="go" data-a="gadd">Add period</button></div>
  <div class="card"><h3>Periods</h3><div class="mut">Every day is judged against the goal of its own period. Correct a date or a value here if you need to.</div>
  ${gs.map(g => `<div class="gh" data-id="${esc(g.id)}"><div class="grid3"><label>From${g.from === BEGIN ? '<input class="gd" value="The start" disabled>' : `<input class="gd" type="date" value="${esc(g.from)}" max="${now}">`}</label><label>kcal<input class="gk" inputmode="numeric" value="${g.kcal}"></label>${S.prefs.protein ? `<label>Protein g<input class="gp" inputmode="numeric" value="${g.p || ''}"></label>` : ''}${S.prefs.water ? `<label>Water ml<input class="gw" inputmode="numeric" value="${g.w || ''}"></label>` : ''}</div>${typeSel('gb', g.bulk)}${gs.length > 1 ? `<button data-a="gdel" data-v="${esc(g.id)}">Remove this period</button>` : ''}</div>`).join('')}</div>`;
  }
  if (ui.v === 'pin') {
    const pin = (id, l, a) =>
      `<label>${l}<input id="${id}" type="password" inputmode="numeric" maxlength="8" autocomplete="${a}" required></label>`;
    h =
      head('Change PIN') +
      `<form class="card" id="pinform">${pin('pcur', 'Current PIN', 'current-password')}${pin('pnew', 'New PIN, 4 to 8 digits', 'new-password')}${pin('prep', 'Repeat new PIN', 'new-password')}<div id="pinmsg" class="over" role="alert"></div><button class="go">Save new PIN</button></form>`;
  }
  $('#sh').innerHTML = h;
  preview();
  gw();
  qb();
}
const row = (a, id, name, sub, k, fav, kind) =>
  `<div class="ent"><button class="item" data-a="${a}" data-v="${esc(id)}"><span>${esc(name)}<small>${esc(sub)}</small></span><b>${Math.round(k)} kcal</b></button>${fav === undefined ? '' : `<button class="x star" data-a="fav" data-v="${kind}:${esc(id)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from favourites' : 'Add to favourites'}: ${esc(name)}">${fav ? '★' : '☆'}</button>`}</div>`;
const mrow = (a, m) =>
  row(a, m.id, m.name, mealItems(m).map(itemName).join(', '), mealTotal(m).kcal, !!m.fav, 'meal');
const frow = (a, x) => row(a, x.id, x.name, per(x), x.kcal, !!x.fav, 'food');
/* favourites first, then A to Z by name (digits in order, case ignored) so variations of one meal sit together */
const byName = (x, y) =>
  x.name.localeCompare(y.name, undefined, {numeric: true, sensitivity: 'base'});
const favFirst = l => [...l].sort((x, y) => !!y.fav - !!x.fav || byName(x, y));
const per = f =>
  f.basis === 'unit'
    ? 'per ' + (f.unit || 'serving')
    : 'per 100 ' +
      (vol(f) ? 'ml' : 'g') +
      (f.grams ? ' · 1 ' + (f.unit || 'unit') + ' = ' + f.grams + (vol(f) ? ' ml' : ' g') : '');
const saved = (t, a, act, btn, empty) =>
  `<div class="card"><h3>${t}</h3>${a.length ? `<div class="mut">Tap one to edit or delete it. The star puts it first in the add screen.</div><div>${a.join('')}</div>` : `<div class="mut">${empty}</div>`}<div class="row"><button data-a="${act}">${btn}</button></div></div>`;
function results() {
  const q = (ui.q || '').toLowerCase(),
    ok = x => x.name.toLowerCase().includes(q);
  const seen = new Set(),
    hist = [...S.log]
      .reverse()
      .filter(e => !food(e.fid) && !e.mid && ok(e) && !seen.has(e.name) && seen.add(e.name))
      .slice(0, 8);
  const sec = (t, a) =>
    a.length ? `<div class="card"><h3>${t}</h3><div>${a.join('')}</div></div>` : '';
  /* the last few saved meals and ingredients you logged (not favourites, which are listed first anyway); hidden while searching */
  const recent = [];
  if (!q) {
    const used = new Set();
    [...S.log]
      .reverse()
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .forEach(e => {
        const m = e.mid && S.meals.find(x => x.id === e.mid),
          f = !m && e.fid && food(e.fid),
          it = m || f;
        if (!it || it.fav || used.has(it.id) || recent.length >= 5) return;
        used.add(it.id);
        recent.push(m ? mrow('meal', m) : frow('pick', f));
      });
  }
  return (
    sec(
      'Favourites',
      S.meals
        .filter(m => m.fav && ok(m))
        .map(m => mrow('meal', m))
        .concat(S.foods.filter(x => x.fav && ok(x)).map(x => frow('pick', x)))
    ) +
      sec('Recent', recent) +
      sec(
        'Saved meals',
        S.meals.filter(m => !m.fav && ok(m)).map(m => mrow('meal', m))
      ) +
      sec(
        'Saved ingredients',
        S.foods.filter(x => !x.fav && ok(x)).map(x => frow('pick', x))
      ) +
      sec(
        'Recent one-off entries',
        hist.map(e => row('hist', e.id, e.name, line(e), e.kcal))
      ) || '<p class="mut">Nothing matches. Use Create an ingredient to add it.</p>'
  );
}
function preview() {
  const p = $('#prev');
  if (!p || !ui) return;
  const t =
    ui.v === 'amount'
      ? calc(food(ui.fid), num(ui.amt), ui.mode)
      : ui.v === 'serve'
        ? scale(perOf(S.log.find(x => x.id === ui.eid)), num(ui.mult))
        : ui.v === 'quick'
          ? oneOff().d
          : scale(sum(ui.items.map(itemCalc)), mult());
  p.innerHTML = `<span class="big">${Math.round(t.kcal)}</span> kcal<div class="mut">${line(t)}</div>`;
}
function qb() {
  const b = $('#qbasis');
  if (!b) return;
  $('#qamt').hidden = b.value === 'all';
  $('#qamt label').firstChild.textContent =
    'Amount eaten (' + (b.value === '100ml' ? 'ml' : 'g') + ')';
  preview();
}
function gw() {
  const b = $('#basis');
  if (!b) return;
  $('#gw').hidden = b.value === 'unit';
  const l = $('#gw label').firstChild;
  l.textContent = (b.value === '100ml' ? 'Millilitres' : 'Grams') + ' in 1 unit (optional)';
}
const val = id => $('#' + id).value.trim();
const typed = () => ({
  name: val('name'),
  kcal: num(val('kcal')),
  p: num(val('p')),
  c: num(val('c')),
  f: num(val('f'))
});
/* totals for a one-off entry; with per-100 values they are worked out from the amount eaten */
function oneOff() {
  const d = typed(),
    per = ui.eid ? 'all' : $('#qbasis')?.value || 'all';
  if (per === 'all') return {d, per, detail: 'one-off entry'};
  const u = per === '100ml' ? 'ml' : 'g',
    amt = parseAmt(val('qa')),
    raw = {...d};
  M.forEach(m => (d[m] = r((d[m] * amt) / 100)));
  return {d, raw, per, amt, detail: `${r(amt)} ${u} (${raw.kcal} kcal per 100 ${u})`};
}
const close = () => {
  ui = null;
  sheet();
};
const pick = (fid, slot) => {
  const f = food(fid),
    mode = modes(f)[0];
  ui = {v: 'amount', fid, mode, amt: defAmt(f, mode), slot};
  sheet();
};
/* a named meal is logged as one line; an unnamed mix is logged ingredient by ingredient */
const setMult = n => {
  n = Math.min(50, Math.max(0.5, n));
  ui.mult = String(n);
  $('#multv').textContent = r(n);
  document
    .querySelectorAll('.chips [data-a=mset]')
    .forEach(b => b.classList.toggle('on', +b.dataset.v === n));
  preview();
};
const mult = () => (ui.manage || ui.mult === undefined ? 1 : num(ui.mult));
function mealEntries(name, mid, items, slot, k = 1) {
  if (name) {
    const one = scale(sum(items.map(itemCalc)), 1),
      t = scale(one, k);
    return [
      {
        id: uid(),
        date: day,
        slot,
        name,
        mid,
        mult: k,
        per: one,
        detail:
          (k !== 1 ? r(k) + ' servings: ' : '') +
          items.map(i => (i.fid ? itemName(i) : cleanItem(i, name).name)).join(', '),
        ...t
      }
    ];
  }
  return items.map(i =>
    i.fid
      ? entry(food(i.fid), num(i.amt) * k, i.mode, slot)
      : {
          id: uid(),
          date: day,
          slot,
          detail: k !== 1 ? r(k) + ' servings' : 'one-off entry',
          ...scale(cleanItem(i), k),
          name: cleanItem(i).name
        }
  );
}
const named = n => {
  if (!n) toast('Give it a name first');
  return n;
};

/* ===== Button actions: every data-a attribute ===== */
const A = {
  open: v => {
    ui = {v: 'list', slot: v || slotNow()};
    sheet();
  },
  close,
  day: v => {
    day = shift(day, +v);
    render();
  },
  undo: () => {
    if (undo) {
      S = JSON.parse(undo);
      save();
      render();
      close();
      $('#toast').hidden = true;
    }
  },
  goto: v => {
    day = v;
    month = null;
    render();
  },
  today: () => {
    day = iso(new Date());
    month = null;
    render();
  },
  month: () => {
    month = month ? null : shiftMonth(day, 0);
    render();
  },
  turn: v => {
    month = shiftMonth(month, +v);
    render();
  },
  tab: v => {
    tab = v;
    render();
    scrollTo(0, 0);
  },
  homefood: v => {
    ui = {v: 'food', d: food(v), fid: v, manage: true};
    sheet();
  },
  homemeal: v => {
    const m = S.meals.find(x => x.id === v);
    ui = {v: 'build', mid: v, name: m.name, items: mealItems(m).map(i => ({...i})), manage: true};
    sheet();
  },
  newfood: () => {
    ui = {v: 'food', d: {basis: '100g'}, manage: true};
    sheet();
  },
  newmeal: () => {
    ui = {v: 'build', items: [], name: '', manage: true};
    sheet();
  },
  copyprev: v => {
    const from = prevEntries(v).length ? v : SLOTS.find(x => prevEntries(x).length);
    ui = {v: 'copy', slot: v, from, skip: []};
    sheet();
  },
  docopy: () => {
    const es = prevEntries(ui.from).filter(e => !ui.skip.includes(e.id)),
      slot = ui.slot;
    if (!es.length) return;
    change(
      'Copied ' + es.length + (es.length === 1 ? ' item' : ' items') + ' to ' + slot.toLowerCase(),
      () => S.log.push(...es.map(e => copyOf(e, slot)))
    );
    close();
  },
  pick: v => pick(v, val('slot')),
  mode: v => {
    ui.slot = val('slot');
    ui.mode = v;
    ui.amt = defAmt(food(ui.fid), v);
    sheet();
  },
  log: () => {
    const f = food(ui.fid),
      amt = num(ui.amt),
      slot = val('slot'),
      id = ui.eid,
      mode = ui.mode;
    if (!amt) return toast('Enter an amount');
    change(id ? 'Updated' : 'Added ' + f.name, () => {
      const e = entry(f, amt, mode, slot);
      if (id) {
        const i = S.log.findIndex(x => x.id === id);
        S.log[i] = {...e, id, date: S.log[i].date};
      } else S.log.push(e);
    });
    close();
  },
  entry: v => {
    const e = S.log.find(x => x.id === v),
      f = food(e.fid);
    if (e.mid) {
      ui = {v: 'serve', eid: v, mult: String(e.mult || 1), slot: e.slot};
      return sheet();
    }
    ui =
      f && modes(f).includes(e.mode)
        ? {v: 'amount', fid: f.id, mode: e.mode, amt: e.amt, slot: e.slot, eid: v}
        : {v: 'quick', d: e, slot: e.slot, eid: v};
    sheet();
  },
  hist: v => {
    const e = S.log.find(x => x.id === v),
      slot = val('slot');
    change('Added ' + e.name, () => S.log.push(copyOf(e, slot)));
    close();
  },
  mdec: () => setMult(num(ui.mult) - (num(ui.mult) > 1 ? 1 : 0.5)),
  minc: () => setMult(num(ui.mult) + (num(ui.mult) >= 1 ? 1 : 0.5)),
  mset: v => setMult(+v),
  saveserve: () => {
    const e = S.log.find(x => x.id === ui.eid),
      k = num(ui.mult),
      slot = val('slot');
    if (!k) return toast('Enter how many servings');
    change('Updated', () => {
      const per = perOf(e);
      Object.assign(e, {
        slot,
        mult: k,
        per,
        ...scale(per, k),
        detail:
          (k !== 1 ? r(k) + ' servings: ' : '') +
          String(e.detail || '').replace(/^[\d.]+ servings: /, '')
      });
    });
    close();
  },
  asfood: () => {
    const e = S.log.find(x => x.id === ui.eid),
      v = perOf(e);
    if (S.foods.some(x => x.name.toLowerCase() === e.name.toLowerCase()))
      return toast('You already have an ingredient with that name');
    change('Saved to your ingredients', () =>
      S.foods.unshift({
        id: uid(),
        name: e.name,
        basis: 'unit',
        unit: 'serving',
        grams: 0,
        kcal: v.kcal,
        p: v.p,
        c: v.c,
        f: v.f
      })
    );
    close();
  },
  asmeal: () => {
    const e = S.log.find(x => x.id === ui.eid),
      v = perOf(e),
      f = e.fid && food(e.fid);
    if (S.meals.some(m => m.name.toLowerCase() === e.name.toLowerCase()))
      return toast('You already have a meal with that name');
    const item =
      f && modes(f).includes(e.mode)
        ? {fid: f.id, amt: e.amt, mode: e.mode}
        : {name: e.name, kcal: v.kcal, p: v.p, c: v.c, f: v.f};
    change('Saved to your meals', () => S.meals.unshift({id: uid(), name: e.name, items: [item]}));
    close();
  },
  fav: v => {
    const [k, id] = v.split(':'),
      x = (k === 'meal' ? S.meals : S.foods).find(i => i.id === id);
    if (!x) return;
    if (x.fav) delete x.fav;
    else x.fav = true;
    save();
    if (ui) $('#results').innerHTML = results();
    else render();
  },
  again: () => {
    const e = S.log.find(x => x.id === ui.eid);
    day = iso(new Date());
    change('Copied to today', () => S.log.push(copyOf(e)));
    close();
  },
  quickdel: v => {
    const e = S.log.find(x => x.id === v);
    change('Removed ' + e.name, () => (S.log = S.log.filter(x => x.id !== v)));
  },
  delentry: () => {
    const id = ui.eid;
    change('Entry removed', () => (S.log = S.log.filter(x => x.id !== id)));
    close();
  },
  new: () => {
    ui = {v: 'food', d: {basis: '100g'}, slot: val('slot')};
    sheet();
  },
  savefood: () => {
    const d = {...typed(), basis: val('basis'), unit: val('unit'), grams: num(val('grams'))};
    if (!named(d.name)) return;
    if (d.basis === 'unit') d.grams = 0;
    const id = ui.fid || uid(),
      slot = ui.slot,
      manage = ui.manage;
    change('Saved ' + d.name, () => {
      const i = S.foods.findIndex(x => x.id === id);
      if (i < 0) S.foods.unshift({id, ...d});
      else S.foods[i] = {id, ...d};
    });
    manage ? close() : pick(id, slot);
  },
  delfood: () => {
    const id = ui.fid;
    change('Ingredient deleted', () => {
      S.foods = S.foods.filter(x => x.id !== id);
      S.meals.forEach(m => (m.items = m.items.filter(i => i.fid !== id)));
      S.meals = S.meals.filter(m => m.items.length);
    });
    close();
  },
  tomeal: () => {
    const f = food(ui.fid),
      used = S.meals.some(m => m.items.some(i => i.fid === f.id)),
      mid = uid();
    change('Added to saved meals', () => {
      S.meals.unshift({
        id: mid,
        name: f.name,
        items: [cleanItem({name: f.name, ...calc(f, defAmt(f, modes(f)[0]), modes(f)[0])}, f.name)]
      });
      if (!used && f.basis === 'unit') S.foods = S.foods.filter(x => x.id !== f.id);
    });
    A.homemeal(mid);
  },
  quickform: () => {
    ui = {v: 'quick', d: {}, slot: val('slot')};
    sheet();
  },
  savequick: () => {
    const o = oneOff(),
      d = o.d,
      slot = val('slot'),
      id = ui.eid;
    if (!named(d.name)) return;
    if (o.per !== 'all' && !o.amt) return toast('Enter how much you ate');
    change(id ? 'Updated' : 'Added ' + d.name, () => {
      if (id) {
        const e = S.log.find(x => x.id === id);
        Object.assign(e, d, {slot, fid: null});
      } else S.log.push({id: uid(), date: day, slot, detail: o.detail, ...d});
    });
    close();
  },
  keep: () => {
    const o = oneOff(),
      d = o.raw || o.d;
    if (!named(d.name)) return;
    change('Saved to your ingredients', () =>
      S.foods.unshift({
        id: uid(),
        basis: o.per === 'all' ? 'unit' : o.per,
        unit: o.per === 'all' ? 'serving' : '',
        grams: 0,
        ...d
      })
    );
  },
  build: () => {
    ui = {v: 'build', items: [], name: '', slot: val('slot')};
    sheet();
  },
  meal: v => {
    const m = S.meals.find(x => x.id === v);
    ui = {
      v: 'build',
      mid: v,
      name: m.name,
      items: mealItems(m).map(i => ({...i})),
      slot: val('slot')
    };
    sheet();
  },
  custom: () => {
    ui.items.push({});
    sheet();
  },
  rm: v => {
    ui.items.splice(+v, 1);
    sheet();
  },
  logmeal: () => {
    if (!ui.items.length) return toast('Add an ingredient first');
    const k = mult();
    if (!k) return toast('Enter how many servings');
    const es = mealEntries(val('mname'), ui.mid, ui.items, val('slot'), k);
    change('Added to log', () => S.log.push(...es));
    close();
  },
  savemeal: () => {
    const name = named(val('mname'));
    if (!name) return;
    if (!ui.items.length) return toast('Add an ingredient first');
    const id = ui.mid || uid(),
      items = ui.items.map(i => cleanItem(i, name));
    change('Saved ' + name, () => {
      const i = S.meals.findIndex(x => x.id === id);
      if (i < 0) S.meals.unshift({id, name, items});
      else S.meals[i] = {id, name, items};
    });
    ui.mid = id;
    ui.manage ? close() : sheet();
  },
  delmeal: () => {
    const id = ui.mid;
    change('Meal deleted', () => (S.meals = S.meals.filter(x => x.id !== id)));
    close();
  },
  csv: () => give('mattismat-simplecalories.csv', simpleCSV(), 'text/csv'),
  json: () => give('mattismat-backup.json', JSON.stringify(S), 'application/json')
};
/* ===== Export and import (Simple Calories CSV, JSON backup) ===== */
async function give(name, text, type) {
  try {
    if (window.claude?.use) {
      const d = await window.claude.use('downloads');
      if (d) {
        await d.save({filename: name, data: text});
        return;
      }
    } else {
      const file = new File([text], name, {type});
      if (navigator.canShare?.({files: [file]})) {
        await navigator.share({files: [file]});
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  const o = $('#out');
  o.hidden = false;
  o.value = text;
  o.select();
  toast('File not saved. You can copy the text below.');
}
function parseCSV(t) {
  t = t.replace(/^﻿/, '');
  const first = t.split('\n')[0],
    d = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [[]];
  let c = '',
    q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) {
      if (x === '"') {
        if (t[i + 1] === '"') {
          c += '"';
          i++;
        } else q = false;
      } else c += x;
    } else if (x === '"') q = true;
    else if (x === d) {
      rows.at(-1).push(c);
      c = '';
    } else if (x === '\n') {
      rows.at(-1).push(c);
      c = '';
      rows.push([]);
    } else if (x !== '\r') c += x;
  }
  rows.at(-1).push(c);
  return rows.filter(r => r.some(v => v.trim()));
}
function toDate(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d\d?)-(\d\d?)/),
    y,
    mo,
    d;
  if (m) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d\d?)[./](\d\d?)[./](\d{4})/))) [, d, mo, y] = m;
  else return null;
  return +mo > 0 && +mo < 13 && +d > 0 && +d < 32
    ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    : null;
}
/* Simple Calories backup: dates are UTC timestamps, so convert to the phone's local day. Midnight means no time was recorded. */
const SC_HOUR = {Breakfast: 8, Lunch: 12, Dinner: 17, Snacks: 22};
const slotAt = d => {
  const h = d.getHours(),
    timed = h || d.getMinutes() || d.getSeconds();
  return !timed ? 'Snacks' : h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snacks';
};
const scTitle = e => (e.fid && e.detail ? `${e.name} (${e.detail})` : e.name);
/* Our ids are packed into a UUID so a file that comes back is recognised */
function scId(id) {
  if (id.startsWith('sc-')) return id.slice(3);
  const x = ('50414E54' + [...id].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))
    .padEnd(32, '0')
    .slice(0, 32)
    .toUpperCase();
  return [x.slice(0, 8), x.slice(8, 12), x.slice(12, 16), x.slice(16, 20), x.slice(20)].join('-');
}
function ownId(u) {
  const x = u.replace(/-/g, '');
  if (!x.startsWith('50414E54')) return 'sc-' + u;
  return (x.slice(8).match(/../g) || [])
    .filter(h => h !== '00')
    .map(h => String.fromCharCode(parseInt(h, 16)))
    .join('')
    .replace(/[^\w-]/g, '');
}
const sig = (date, name, e) => [date, name, Math.round(e.kcal), r(e.p), r(e.c), r(e.f)].join('|');
function simpleCSV() {
  const q = v => {
    v = String(v ?? '');
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  const dec = v => (v ? r(v).toFixed(1).replace('.', ',') : '');
  const set = [
    ['selected_theme', 'dark'],
    ['selected_accent_style', 'blue'],
    ['selected_language', 'system'],
    ['daily_goal', goalOn(iso(new Date())).kcal],
    ['nutrients_enabled', 1],
    ['week_status_enabled', 1],
    ['weight_tab_enabled', 1],
    ['statistics_tab_enabled', 1],
    ['weight_unit_option', 'kilograms']
  ];
  const rows = [
    [
      'type',
      'id',
      'date',
      'title',
      'calories',
      'protein',
      'carbohydrates',
      'fat',
      'weight',
      'settingKey',
      'settingValue'
    ]
  ];
  set.forEach(([k, v]) => rows.push(['setting', '', '', '', '', '', '', '', '', k, v]));
  S.log.forEach(e => {
    let d = e.t ? new Date(e.t) : null;
    if (!d || iso(d) !== e.date || slotAt(d) !== e.slot) {
      d = new Date(e.date + 'T00:00');
      d.setHours(SC_HOUR[e.slot]);
    }
    rows.push([
      'entry',
      scId(e.id),
      d.toISOString().replace(/\.\d+Z$/, 'Z'),
      scTitle(e),
      Math.round(e.kcal),
      dec(e.p),
      dec(e.c),
      dec(e.f),
      '',
      '',
      ''
    ]);
  });
  wsorted().forEach(w =>
    rows.push([
      'weight',
      scId('w' + w.date),
      new Date(w.date + 'T00:00').toISOString().replace(/\.\d+Z$/, 'Z'),
      '',
      '',
      '',
      '',
      '',
      kg(w.kg),
      '',
      ''
    ])
  );
  return rows.map(w => w.map(q).join(',')).join('\n') + '\n';
}
function importSimple(H, rows) {
  const g = (w, k) => (w[H.indexOf(k)] || '').trim(),
    found = [],
    wfound = [];
  let skipped = 0,
    goal = 0;
  rows.forEach(w => {
    const type = g(w, 'type');
    if (type === 'setting' && g(w, 'settingkey') === 'daily_goal')
      goal = Math.round(num(g(w, 'settingvalue')));
    if (type === 'weight') {
      const d = new Date(g(w, 'date')),
        k = Math.round(num(g(w, 'weight')) * 10) / 10;
      if (
        isNaN(d) ||
        k < 20 ||
        k > 500 ||
        wfound.some(x => x.date === iso(d)) ||
        S.weights.some(x => x.date === iso(d))
      ) {
        skipped++;
        return;
      }
      wfound.push({id: iso(d), date: iso(d), kg: k});
      return;
    }
    if (type !== 'entry') return;
    const d = new Date(g(w, 'date'));
    if (isNaN(d)) {
      skipped++;
      return;
    }
    const timed = d.getHours() || d.getMinutes() || d.getSeconds();
    found.push({
      id:
        ownId(
          g(w, 'id')
            .replace(/[^\w-]/g, '')
            .toUpperCase()
        ) || uid(),
      date: iso(d),
      t: d.toISOString(),
      slot: slotAt(d),
      name: g(w, 'title') || 'Unnamed',
      detail: timed ? 'imported' : 'imported, no time recorded',
      kcal: num(g(w, 'calories')),
      p: num(g(w, 'protein')),
      c: num(g(w, 'carbohydrates')),
      f: num(g(w, 'fat'))
    });
  });
  const byId = new Set(S.log.map(e => e.id)),
    inFile = new Set(found.map(e => e.id)),
    spare = {};
  S.log
    .filter(e => !inFile.has(e.id))
    .forEach(e =>
      new Set([sig(e.date, e.name, e), sig(e.date, scTitle(e), e)]).forEach(k =>
        (spare[k] = spare[k] || []).push(e.id)
      )
    );
  const used = new Set(),
    add = [];
  found.forEach(e => {
    if (byId.has(e.id)) {
      skipped++;
      return;
    }
    const match = (spare[sig(e.date, e.name, e)] || []).find(id => !used.has(id));
    if (match) {
      used.add(match);
      skipped++;
      return;
    }
    byId.add(e.id);
    add.push(e);
  });
  change(
    `Imported ${add.length}${wfound.length ? ' entries and ' + wfound.length + ' weigh-ins' : ''}, skipped ${skipped}`,
    () => {
      S.log.push(...add);
      S.weights.push(...wfound);
      if (goal)
        setGoal(
          goal,
          goalOn(iso(new Date())).p,
          iso(new Date()),
          goalOn(iso(new Date())).bulk,
          goalOn(iso(new Date())).w,
          goalOn(iso(new Date())).tw
        );
    }
  );
}
function importText(t) {
  if (t.trim().startsWith('{')) {
    const d = JSON.parse(t);
    if (!Array.isArray(d.foods) || !Array.isArray(d.log) || !Array.isArray(d.meals)) throw 0;
    norm(d);
    d.goals = d.goals
      .filter(g => g.from)
      .map(g => ({
        id: g.from,
        from: g.from,
        kcal: Math.round(num(g.kcal)) || 2000,
        p: Math.round(num(g.p)),
        ...(g.bulk ? {bulk: true} : {}),
        ...(num(g.w) > 0 ? {w: Math.round(num(g.w))} : {}),
        ...(num(g.tw) > 0 ? {tw: num(g.tw)} : {})
      }));
    d.weights = d.weights
      .filter(w => w.date && num(w.kg))
      .map(w => ({id: w.date, date: w.date, kg: num(w.kg)}));
    d.water = d.water
      .filter(w => w.date && num(w.ml) > 0)
      .map(w => ({id: w.date, date: w.date, ml: Math.round(num(w.ml))}));
    d.foods.concat(d.log).forEach(x => M.forEach(m => (x[m] = num(x[m]))));
    d.meals.forEach(m =>
      m.items.forEach(i => {
        if (i.fid) i.amt = num(i.amt);
        else M.forEach(k => (i[k] = num(i[k])));
      })
    );
    d.log.forEach(e => (e.amt = num(e.amt)));
    d.foods.forEach(f => (f.grams = num(f.grams)));
    return change('Backup restored', () => (S = d));
  }
  const [h, ...rows] = parseCSV(t),
    H = h.map(x => x.trim().toLowerCase());
  if (H.includes('settingkey') && H.includes('type')) return importSimple(H, rows);
  const col = (...k) => H.findIndex(x => k.some(w => x.includes(w)));
  const I = {
    date: col('date', 'dato', 'day'),
    slot: col('meal', 'category'),
    name: col('name', 'food', 'title', 'description', 'item'),
    detail: col('amount', 'quantity'),
    kcal: col('calor', 'kcal', 'energy'),
    p: col('protein'),
    c: col('carb'),
    f: col('fat')
  };
  if (I.kcal < 0 || I.name < 0) return toast('Needs a name column and a calories column');
  const add = [];
  let skipped = 0;
  rows.forEach(w => {
    const date = I.date < 0 ? day : toDate(w[I.date]),
      name = (w[I.name] || '').trim().replace(/^'(?=[=+\-@])/, '');
    if (!date || !name) {
      skipped++;
      return;
    }
    const s =
      SLOTS.find(
        x =>
          x.toLowerCase().startsWith((w[I.slot] || '').trim().toLowerCase().slice(0, 5)) &&
          (w[I.slot] || '').trim()
      ) || 'Snacks';
    const e = {
      date,
      slot: s,
      name,
      detail: w[I.detail] || 'imported',
      kcal: num(w[I.kcal]),
      p: num(w[I.p]),
      c: num(w[I.c]),
      f: num(w[I.f])
    };
    if (
      S.log.some(
        x =>
          x.date === date &&
          x.slot === s &&
          x.name === name &&
          x.kcal === e.kcal &&
          x.detail === e.detail
      )
    ) {
      skipped++;
      return;
    }
    add.push({id: uid(), ...e});
  });
  change(`Imported ${add.length}, skipped ${skipped}`, () => S.log.push(...add));
}
Object.assign(A, {
  goals: () => {
    ui = {v: 'goals'};
    sheet();
  },
  gadd: () => {
    const d = $('#gfrom').value,
      k = Math.round(num($('#gk').value)),
      p = $('#gp') ? Math.round(num($('#gp').value)) : goalOn(d).p;
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || d <= BEGIN || !k)
      return toast('Pick a date and enter the kcal goal');
    const bulk = $('#gb').value === 'bulk';
    const inherit = goalOn(d),
      w = $('#gw') ? Math.round(num($('#gw').value)) : inherit.w;
    change('Goal from ' + dfmt(d, 1) + ': ' + k + ' kcal', () => {
      S.goals = S.goals.filter(g => g.id !== d).concat(goalObj(d, k, p, bulk, w, inherit.tw));
    });
    sheet();
  },
  gdel: v => {
    if (S.goals.length > 1)
      change('Removed that goal period', () => {
        S.goals = S.goals.filter(g => g.id !== v);
      });
    sheet();
  },
  shopen: v => {
    shopen = shopen === v ? null : v;
    $('#shlist').innerHTML = shRows();
  },
  shload: () => {
    sh = null;
    render();
  },
  shsave: v => {
    const m = sh.find(x => x.id === v);
    if (!m) return;
    if (S.meals.some(x => x.name.toLowerCase() === m.name.toLowerCase()))
      return toast('You already have a meal with that name');
    change('Saved to your meals', () =>
      S.meals.unshift({
        id: uid(),
        name: m.name,
        items: [{name: m.name, kcal: m.kcal, p: m.p, c: m.c, f: m.f}]
      })
    );
  },
  shdel: v => shPost('api/shared/delete', {id: v}, 'Removed from Shared meals'),
  sharemeal: () => {
    const m = S.meals.find(x => x.id === ui.mid),
      t = m && mealTotal(m);
    if (!m) return;
    shPost(
      'api/shared',
      {name: m.name, kcal: t.kcal, p: t.p, c: t.c, f: t.f},
      'Shared with everyone'
    );
    close();
  },
  fview: v => {
    fv = v === 'Ingredients' || v === 'Shared' ? v : 'Meals';
    try {
      localStorage.setItem('mattismat.fview', fv);
    } catch (e) {}
    render();
    scrollTo(0, 0);
  },
  pview: v => {
    pv = v === 'Weight' ? 'Weight' : 'Week';
    try {
      localStorage.setItem('mattismat.pview', pv);
    } catch (e) {}
    render();
    scrollTo(0, 0);
  },
  wmetric: v => {
    wm = ['protein', 'water'].includes(v) ? v : 'kcal';
    try {
      localStorage.setItem('mattismat.wmetric', wm);
    } catch (e) {}
    render();
  },
  wkmove: v => {
    const n = shift(wk || thisMonday(), 7 * +v);
    wk = n >= thisMonday() ? null : n;
    render();
  },
  wkday: v => {
    day = v;
    month = null;
    tab = 'Today';
    render();
    scrollTo(0, 0);
  },
  wateradd: v => change('Added ' + v + ' ml of water', () => setWater(day, waterOf(day) + +v)),
  wateredit: () => {
    ui = {v: 'water'};
    sheet();
  },
  watersave: () => {
    const raw = $('#wml').value.trim(),
      ml = Math.round(num(raw));
    if (ml < 0 || ml > 20000) return toast("Enter the day's total in ml, for example 1500");
    close();
    change(ml ? 'Water saved: ' + ml + ' ml' : 'Water cleared', () => setWater(day, ml));
  },
  wrange: v => {
    wr = +v;
    render();
  },
  wsave: () => {
    const k = Math.round(num($('#wkg').value) * 10) / 10,
      d = $('#wdate').value || iso(new Date());
    if (!k || k < 20 || k > 500) return toast('Enter your weight in kg, for example 82.4');
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > iso(new Date()))
      return toast('Pick today or an earlier date');
    change(
      (S.weights.some(w => w.date === d) ? 'Updated ' : 'Saved ') + kg(k) + ' kg for ' + dfmt(d),
      () => {
        S.weights = S.weights.filter(w => w.date !== d).concat({id: d, date: d, kg: k});
      }
    );
  },
  wedit: v => {
    const w = S.weights.find(x => x.date === v);
    if (!w) return;
    $('#wdate').value = v;
    $('#wkg').value = kg(w.kg);
    $('#wkg').focus();
    $('#wkg').scrollIntoView({block: 'center'});
  },
  wdel: v =>
    change('Removed weigh-in', () => {
      S.weights = S.weights.filter(w => w.date !== v);
    })
});
/* ===== Page events ===== */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) A[b.dataset.a](b.dataset.v);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'shq' && sh) {
    shq = t.value;
    $('#shlist').innerHTML = shRows();
    return;
  }
  if (!ui) return;
  if (t.id === 'q') {
    ui.q = t.value;
    $('#results').innerHTML = results();
  }
  if (t.id === 'amt') {
    ui.amt = t.value;
    preview();
  }
  if (ui.v === 'quick' && /^(kcal|p|c|f|qa)$/.test(t.id)) preview();
  if (t.id === 'mname') ui.name = t.value;
  if (t.classList.contains('ci')) {
    ui.items[t.dataset.n][t.dataset.k] = t.value;
    preview();
  }
  if (t.classList.contains('ia')) {
    ui.items[t.dataset.n].amt = t.value;
    preview();
  }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'wtrack' || t.id === 'ptrack') {
    S.prefs[t.id === 'wtrack' ? 'water' : 'protein'] = t.checked;
    save();
    render();
  }
  if (['goal', 'pgoal', 'gtype', 'twgoal', 'wgoal'].includes(t.id)) {
    const now = iso(new Date()),
      k = Math.round(num($('#goal').value)),
      p = $('#pgoal') ? Math.round(num($('#pgoal').value)) : goalOn(now).p,
      tw = Math.round(num($('#twgoal').value) * 10) / 10,
      w = $('#wgoal') ? Math.round(num($('#wgoal').value)) : goalOn(now).w;
    if (!k) toast('Enter a daily kcal goal');
    else if (setGoal(k, p, now, $('#gtype').value === 'bulk', w, tw > 0 ? tw : undefined)) save();
    render();
  }
  if (t.id === 'wdate') {
    const w = S.weights.find(x => x.date === t.value);
    $('#wkg').value = w ? kg(w.kg) : '';
  }
  if (ui?.v === 'goals' && t.closest('.gh')) {
    const row = t.closest('.gh'),
      g = S.goals.find(x => x.id === row.dataset.id),
      de = row.querySelector('.gd'),
      d = de && !de.disabled && /^\d{4}-\d\d-\d\d$/.test(de.value) ? de.value : g.from,
      k = Math.round(num(row.querySelector('.gk').value)),
      p = row.querySelector('.gp') ? Math.round(num(row.querySelector('.gp').value)) : g.p,
      w = row.querySelector('.gw') ? Math.round(num(row.querySelector('.gw').value)) : g.w;
    if (k) {
      const bulk = row.querySelector('.gb').value === 'bulk';
      S.goals = S.goals
        .filter(x => x.id !== g.id && x.id !== d)
        .concat(goalObj(d, k, p, bulk, w, g.tw));
      save();
      render();
    }
    sheet();
  }
  if (t.id === 'slot') ui.slot = t.value;
  if (t.id === 'from') {
    ui.from = t.value;
    ui.skip = [];
    sheet();
  }
  if (ui?.v === 'copy' && t.dataset.id) {
    const i = ui.skip.indexOf(t.dataset.id);
    if (i < 0) ui.skip.push(t.dataset.id);
    else ui.skip.splice(i, 1);
    sheet();
  }
  if (t.id === 'basis') gw();
  if (t.id === 'qbasis') qb();
  if (t.id === 'ing' && t.value) {
    const f = food(t.value),
      mode = modes(f)[0];
    ui.items.push({fid: f.id, mode, amt: defAmt(f, mode)});
    sheet();
  }
  if (t.classList.contains('im')) {
    const i = ui.items[t.dataset.n];
    i.mode = t.value;
    i.amt = defAmt(food(i.fid), i.mode);
    sheet();
  }
  if (t.id === 'file' && t.files[0]) {
    try {
      importText(await t.files[0].text());
    } catch (x) {
      toast('Could not read that file');
    }
  }
});
document.addEventListener('visibilitychange', () => {
  const n = iso(new Date());
  if (!document.hidden && n !== lastToday) {
    if (day === lastToday) day = n;
    lastToday = n;
    render();
  }
});
render();

/* Sync with server.py. Three-way merge per item, so offline changes from two devices are both kept. */
const SYNC = 'mattismat.sync.' + (USER || 'nobody');
const SYNCED = 'mattismat.synced.' + (USER || 'nobody');
let syncedAt = 0;
try {
  syncedAt = +localStorage.getItem(SYNCED) || 0;
} catch (e) {}
const ago = t => {
  if (!t) return 'not yet';
  const m = Math.floor((Date.now() - t) / 60000),
    d = new Date(t),
    hm = d.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
  return m < 1
    ? 'just now'
    : m < 60
      ? m + ' min ago'
      : iso(d) === iso(new Date())
        ? 'today at ' + hm
        : dfmt(iso(d)) + ' at ' + hm;
};
const showSynced = () => {
  const e = $('#lastsync');
  if (e)
    e.textContent = 'Last synced ' + ago(syncedAt) + (offline ? ' · server not reachable' : '');
};
let base = seed(),
  busy = false,
  again = false,
  offline = false;
try {
  const t = localStorage.getItem(SYNC);
  if (t) base = norm(JSON.parse(t));
} catch (e) {}
const J = JSON.stringify;
const setBase = d => {
  base = JSON.parse(J(d));
  try {
    localStorage.setItem(SYNC, J(base));
  } catch (e) {}
};
function merge(b, l, s) {
  const out = {};
  ['foods', 'meals', 'log', 'goals', 'weights', 'water'].forEach(k => {
    const map = a => new Map(a.map(x => [x.id, x])),
      B = map(b[k]),
      L = map(l[k]),
      R = map(s[k]);
    out[k] = [...new Set([...L.keys(), ...R.keys()])]
      .map(id => (J(L.get(id)) !== J(B.get(id)) ? L.get(id) : R.get(id)))
      .filter(Boolean);
  });
  out.prefs = {};
  ['water', 'protein'].forEach(
    k => (out.prefs[k] = l.prefs[k] !== b.prefs[k] ? l.prefs[k] : s.prefs[k])
  );
  return out;
}
const same = (a, b) => J(merge(norm(a), a, a)) === J(merge(norm(b), b, b));
const typing = () => ui || document.activeElement?.matches('#app input');
/* revision of the server copy that `base` matches; null until the first full download */
let known = null;
async function compress(text) {
  if (!window.CompressionStream) return {headers: {'Content-Type': 'application/json'}, body: text};
  const body = await new Response(
    new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  ).blob();
  return {headers: {'Content-Type': 'application/json', 'Content-Encoding': 'gzip'}, body};
}
async function sync() {
  if (!USER || locked) return;
  if (busy) {
    again = true;
    return;
  }
  if (typing()) return;
  busy = true;
  try {
    const res = await fetch('api/data' + (known === null ? '' : '?rev=' + known), {
      cache: 'no-store'
    });
    if (res.status === 401) return showLogin('Please log in again.');
    if (!res.ok) throw 0;
    let remote = await res.json();
    if (remote.user !== USER) return switchTo(remote.user);
    if (typing()) return;
    if (remote.unchanged) remote = {rev: remote.rev, data: base, same: true};
    else known = remote.rev;
    if (remote.data && !remote.same) {
      norm(remote.data);
      const next = merge(base, S, remote.data);
      setBase(remote.data);
      if (!same(next, S)) {
        S = next;
        undo = null;
        $('#toast').hidden = true;
        localSave();
        render();
      }
    }
    if (!remote.data || !same(S, remote.data)) {
      const sent = JSON.parse(J(S));
      const pack = await compress(J({user: USER, rev: remote.rev, data: sent}));
      const put = await fetch('api/data', {method: 'PUT', ...pack});
      if (put.ok) {
        setBase(sent);
        known = (await put.json()).rev;
      } else if (put.status === 409) again = true;
      else if (put.status === 401) return showLogin('Please log in again.');
      else if (put.status === 403) return location.reload();
      else throw 0;
    }
    syncedAt = Date.now();
    try {
      localStorage.setItem(SYNCED, String(syncedAt));
    } catch (e) {}
    status(false);
    showSynced();
  } catch (e) {
    status(true);
  } finally {
    busy = false;
    if (again) {
      again = false;
      setTimeout(sync, 300);
    }
  }
}
function status(v) {
  if (v !== offline) {
    offline = v;
    if (!typing()) render();
  }
}
const localSave = save;
save = () => {
  localSave();
  setTimeout(sync, 300);
};
const draw = render;
render = () => {
  draw();
  const note = [...document.querySelectorAll('#app .mut')].find(e =>
    e.textContent.startsWith('Stored only')
  );
  if (note)
    note.textContent =
      'Synced with your server. Export a backup now and then. The CSV uses the Simple Calories layout.';
  showSynced();
  if (offline)
    $('#app').insertAdjacentHTML(
      'afterbegin',
      '<div class="card over">Cannot reach your server. Changes are kept on this device and will sync later.</div>'
    );
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) sync();
});
addEventListener('online', sync);
setInterval(() => {
  if (!document.hidden) sync();
  showSynced();
}, 15000);
/* accounts */
let locked = false;
function switchTo(name) {
  try {
    localStorage.setItem('mattismat.user', name);
    location.reload();
  } catch (e) {
    showLogin('This browser blocks storage, so it cannot log in.');
  }
}
function showLogin(message) {
  locked = true;
  ui = null;
  sheet();
  ['#app', '#fab', '#toast'].forEach(q => ($(q).hidden = true));
  const box = $('#login');
  box.hidden = false;
  box.innerHTML = `<form class="card" id="loginform"><h2>Log in</h2>${message ? `<div class="mut" role="alert">${esc(message)}</div>` : ''}
 <label>Name<input id="lname" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(USER || '')}"></label>
 <label>PIN<input id="lpin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" required></label>
 <button class="go">Log in</button></form>`;
}
const post = (url, body) =>
  fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: J(body)});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'loginform') return;
  e.preventDefault();
  const name = $('#lname').value.trim().toLowerCase(),
    pin = $('#lpin').value;
  try {
    const res = await post('api/login', {name, pin});
    if (res.status === 429)
      return showLogin('Too many attempts. Wait a while, or ask the owner to unlock the account.');
    if (!res.ok) return showLogin('Wrong name or PIN.');
    const who = await res.json();
    switchTo(who.user);
  } catch (x) {
    showLogin('Cannot reach the server.');
  }
});
A.pin = () => {
  ui = {v: 'pin'};
  sheet();
};
let changing = false;
document.addEventListener('submit', async e => {
  if (e.target.id !== 'pinform') return;
  e.preventDefault();
  if (changing) return;
  const say = t => {
      const m = $('#pinmsg');
      if (m) m.textContent = t;
    },
    current = $('#pcur').value,
    pin = $('#pnew').value;
  if (!/^\d{4,8}$/.test(pin)) return say('The new PIN must be 4 to 8 digits.');
  if (pin !== $('#prep').value) return say('The new PINs do not match.');
  changing = true;
  say('');
  try {
    const res = await post('api/pin', {current, pin});
    if (res.status === 401) return showLogin('Please log in again.');
    if (res.status === 403) return say('The current PIN is wrong.');
    if (res.status === 429)
      return say('Too many wrong attempts. Wait a while, or ask the owner to unlock the account.');
    if (res.status === 400) return say((await res.json()).error || 'That PIN cannot be used.');
    if (!res.ok) throw 0;
    close();
    toast('PIN changed. Other devices need to log in again.');
  } catch (x) {
    say('Could not reach the server. If your old PIN stops working, use the new one.');
  } finally {
    changing = false;
  }
});
let sure = false;
A.logout = async () => {
  await sync();
  if (locked) return;
  if ((offline || !same(S, base)) && !sure) {
    sure = true;
    return toast('Some changes are not synced and will be lost. Tap Log out again to continue.');
  }
  try {
    if (!(await post('api/logout', {})).ok) throw 0;
  } catch (e) {
    return toast('Logging out needs a connection to the server.');
  }
  locked = true;
  try {
    [KEY, SYNC, SYNCED, 'mattismat.user'].forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  location.reload();
};
const drawAccount = render;
render = () => {
  drawAccount();
  if (tab === 'Settings')
    $('#app').insertAdjacentHTML(
      'beforeend',
      `<div class="card"><h3>Account</h3><div>Logged in as <b>${esc(USER)}</b></div><div class="row"><button data-a="pin">Change PIN</button><button data-a="logout">Log out</button></div><div id="about"><b>MattisMat</b> version ${VERSION}<small>Updated ${UPDATED}</small></div></div>`
    );
};
if (USER) {
  render();
  sync();
} else {
  showLogin();
  fetch('api/data', {cache: 'no-store'})
    .then(async r => {
      if (r.ok) switchTo((await r.json()).user);
    })
    .catch(() => {});
}
/* offline start: sw.js keeps the app files on this device (see sw.js) */
if ('serviceWorker' in navigator)
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
