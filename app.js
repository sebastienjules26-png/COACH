/* COACH · logique de l'appli */
(() => {
'use strict';
const SRV = 'athletedata';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const TODAY = ymd(new Date());
const monday = (s) => { const d = parse(s); return ymd(addDays(d, -((d.getDay() + 6) % 7))); };
const fmtD = (s, o = {weekday: 'short', day: 'numeric', month: 'short'}) => parse(s).toLocaleDateString('fr-FR', o);
const num = (v, d = 1) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('fr-FR', {maximumFractionDigits: d, minimumFractionDigits: 0});
const dur = (s) => { if (s == null) return '—'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}h${pad(m)}` : `${m} min`; };
const pace = (mps) => { if (!mps) return '—'; const s = 1000 / mps; return `${Math.floor(s / 60)}'${pad(Math.round(s % 60))}`; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const S = {acts: null, hrv: null, sleep: null, daily: null, prog: null, obj: null, journal: null, myRet: [], myPes: [], errs: {}, traces: {}, syncAt: null};

/* ---------- Firebase ---------- */
const CFG = window.COACH_FIREBASE || {};
const ready = !!(window.firebase && CFG.apiKey && !/REMPLACER/.test(CFG.apiKey));
let fs = null, auth = null, unsubs = [];
if (ready) {
 firebase.initializeApp(CFG);
 auth = firebase.auth();
 fs = firebase.firestore();
 fs.enablePersistence({synchronizeTabs: true}).catch(() => {});
}
const D = (p) => fs.doc(p);
function watchDoc(path, fn) { unsubs.push(D(path).onSnapshot((s) => { fn(s.exists ? s.data() : null); render(); }, (e) => { S.errs.db = e && e.code === 'permission-denied' ? 'Ce compte n\u2019a pas accès aux données COACH.' : 'Connexion aux données impossible pour le moment.'; render(); })); }
function startData() {
 watchDoc('coach/programme', (d) => { S.prog = d || {}; });
 watchDoc('coach/objectifs', (d) => { S.obj = d || {}; });
 watchDoc('coach/journal', (d) => { S.journal = d || {}; });
 watchDoc('garmin/activities', (d) => { S.acts = (d && d.items) || []; S.syncAt = d && d.at; paintSync(); });
 watchDoc('garmin/hrv', (d) => { S.hrv = (d && d.items) || []; });
 watchDoc('garmin/sleep', (d) => { S.sleep = (d && d.items) || []; });
 watchDoc('garmin/daily', (d) => { S.daily = (d && d.items) || []; });
 unsubs.push(fs.collection('retours').onSnapshot((q) => { S.myRet = q.docs.map((x) => ({id: x.id, ...x.data(), origine: 'appli'})); render(); }, () => {}));
 unsubs.push(fs.collection('pesees').onSnapshot((q) => { S.myPes = q.docs.map((x) => x.data()); render(); }, () => {}));
}
function stopData() { unsubs.forEach((u) => u()); unsubs = []; }
function paintSync() {
 const el = $('#sync'); if (!el) return;
 if (!S.syncAt) { el.hidden = true; return; }
 const t = new Date(S.syncAt), mins = Math.round((Date.now() - t) / 60000);
 el.hidden = false; el.classList.toggle('old', mins > 8 * 60);
 $('#sync-txt').textContent = 'Garmin · ' + (mins < 60 ? `il y a ${Math.max(1, mins)} min` : mins < 48 * 60 ? `il y a ${Math.round(mins / 60)} h` : t.toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}));
}

/* ---------- helpers métier ---------- */
const isRun = (a) => /RUNNING|TRAIL/.test(a.activityType || '');
const isSwim = (a) => /SWIM/.test(a.activityType || '');
const isStr = (a) => /STRENGTH|TRAINING|FITNESS|YOGA|CARDIO/.test(a.activityType || '') && !isRun(a);
const allRetours = () => [...(S.journal?.retours || []).map((r, i) => ({id: 'c' + i, ...r, origine: 'chat'})), ...S.myRet].sort((a, b) => (a.date < b.date ? 1 : -1));
const allPesees = () => { const m = new Map(); (S.journal?.pesees || []).forEach((p) => m.set(p.date, +p.kg)); S.myPes.forEach((p) => m.set(p.date, +p.kg)); return [...m].map(([date, kg]) => ({date, kg})).sort((a, b) => (a.date < b.date ? -1 : 1)); };
const actsOn = (d) => (S.acts || []).filter((a) => a.local_date === d);
const weekKm = (mon) => (S.acts || []).filter((a) => isRun(a) && monday(a.local_date) === mon).reduce((t, a) => t + (a.distanceInMeters || 0) / 1000, 0);
const retFor = (a) => allRetours().filter((r) => r.date === a.local_date);

/* ---------- dessins ---------- */
function ring(el, frac, label, sub, color) {
 const R = 44, C = 2 * Math.PI * R, f = Math.max(0, Math.min(1, frac || 0));
 el.innerHTML = `<svg viewBox="0 0 100 100" role="img" aria-label="${esc(label + ' ' + sub)}"><defs><linearGradient id="g${el.id}" x1="0" x2="1"><stop offset="0" stop-color="${color[0]}"/><stop offset="1" stop-color="${color[1]}"/></linearGradient></defs><circle class="trk" cx="50" cy="50" r="${R}" fill="none" stroke-width="8"/><circle class="val" cx="50" cy="50" r="${R}" fill="none" stroke="url(#g${el.id})" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" style="filter:drop-shadow(0 0 6px ${color[1]}88)"/></svg><div class="num">${esc(label)}<small>${esc(sub)}</small></div>`;
 const v = el.querySelector('.val');
 requestAnimationFrame(() => requestAnimationFrame(() => { v.style.strokeDashoffset = C * (1 - f); }));
}

function tracePath(pts, W, H, padd) {
 const lat = pts.map((p) => p[0]), lng = pts.map((p) => p[1]);
 const k = Math.cos(((Math.min(...lat) + Math.max(...lat)) / 2) * Math.PI / 180);
 const xs = lng.map((x) => x * k), ys = lat;
 const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
 const s = Math.min((W - 2 * padd) / ((x1 - x0) || 1e-6), (H - 2 * padd) / ((y1 - y0) || 1e-6));
 const ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
 return pts.map((_, i) => `${i ? 'L' : 'M'}${(ox + (xs[i] - x0) * s).toFixed(1)},${(oy + (y1 - ys[i]) * s).toFixed(1)}`).join('');
}
function traceSvg(pts, W, H, big) {
 const d = tracePath(pts, W, H, big ? 28 : 10);
 const grid = big ? Array.from({length: 9}, (_, i) => `<path class="gridl" d="M${(i + 1) * W / 10},0V${H}M0,${(i + 1) * H / 10}H${W}"/>`).join('') : '';
 const [sx, sy] = d.slice(1).split('L')[0].split(',');
 const [ex, ey] = d.split('L').pop().split(',');
 return `<svg class="trace${reduce ? '' : ' anim'}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tracé GPS"><defs><linearGradient id="tg" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stop-color="#ff8a3d"/><stop offset=".55" stop-color="#ffc15e"/><stop offset="1" stop-color="#d4ff3f"/></linearGradient></defs>${grid}<path class="glow" d="${d}" pathLength="1" stroke-dasharray="1"/><path class="core" d="${d}" pathLength="1" stroke-dasharray="1"/>${big ? `<circle cx="${sx}" cy="${sy}" r="6" fill="#ff8a3d"/><circle cx="${ex}" cy="${ey}" r="6" fill="#d4ff3f" style="filter:drop-shadow(0 0 6px #d4ff3f)"/>` : ''}</svg>`;
}
async function getTrace(a) {
 const key = String(a.activityId);
 if (S.traces[key]) return S.traces[key];
 const s = await D('traces/' + key).get();
 const f = s.exists ? (s.data().pts || []) : [];
 const pts = []; for (let i = 0; i + 1 < f.length; i += 2) pts.push([f[i], f[i + 1]]);
 S.traces[key] = pts;
 return pts;
}
const icon = (a) => isSwim(a) ? '<path d="M3 17c2 0 2-1.5 4.5-1.5S9.5 17 12 17s2.5-1.5 4.5-1.5S19 17 21 17M7 12l4-4 3 2 3-3"/><circle cx="16" cy="6" r="1.5"/>' : isRun(a) ? '<circle cx="14" cy="4.5" r="1.6"/><path d="M8 21l3-6 3 2v4M6 12l3-3 4 1 2 3 3 1M11 15l-2-4"/>' : '<path d="M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12"/>';
const iconSvg = (a) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon(a)}</svg>`;
const cleanName = (n) => String(n || 'Activité').replace(/^[^–-]*? - (?=[A-ZÈÉ])/, '');
const feelHtml = (rs) => rs.map((r) => `<div class="feel"><span>Diff ${num(r.difficulte)}</span><span class="${r.plaisir >= 7 ? 'good' : ''}">Plaisir ${num(r.plaisir)}</span><span class="${r.douleur >= 3 ? 'bad' : r.douleur > 0 ? 'warn' : ''}">Douleur ${num(r.douleur)}</span></div>`).join('');

function actCard(a) {
 const km = a.distanceInMeters ? a.distanceInMeters / 1000 : null;
 const rs = retFor(a);
 return `<button class="act" type="button" data-act="${esc(a.activityId)}"><div class="thumb" data-thumb="${esc(a.activityId)}">${iconSvg(a)}</div><div><div class="mut small">${esc(fmtD(a.local_date))}</div><h3>${esc(cleanName(a.activityName))}</h3><div class="stats">${km ? `<span><b>${num(km, 2)}</b> km</span>` : ''}<span><b>${esc(dur(a.durationInSeconds))}</b></span>${isRun(a) ? `<span><b>${pace(a.averageSpeedInMetersPerSecond)}</b> /km</span>` : ''}</div>${rs.length ? feelHtml(rs.slice(0, 1)) : ''}</div></button>`;
}
function fillThumbs(root) {
 $$('[data-thumb]', root).forEach(async (el) => {
  const a = (S.acts || []).find((x) => String(x.activityId) === el.dataset.thumb);
  if (!a || !isRun(a) || /TREADMILL/.test(a.activityType) || el.dataset.done) return;
  el.dataset.done = 1;
  try { const pts = await getTrace(a); if (pts.length > 3) el.innerHTML = traceSvg(pts, 100, 100, false); } catch (e) {}
 });
}

function lineChart(el, rows, o) {
 const draw = () => {
  const W = Math.max(240, el.clientWidth), H = o.h || 160, m = {t: 18, r: 10, b: o.noAxis ? 4 : 24, l: o.noAxis ? 4 : 30};
  if (!rows.length) { el.innerHTML = `<p class="note">${esc(o.empty || 'Pas encore de données.')}</p>`; return; }
  const vals = rows.flatMap((r) => [r.v, r.v2].filter((x) => x != null));
  let lo = Math.min(...vals), hi = Math.max(...vals); const padv = (hi - lo) * .15 || 1; lo -= padv; hi += padv;
  if (o.zero) lo = 0;
  const x = (i) => m.l + (rows.length === 1 ? (W - m.l - m.r) / 2 : i * (W - m.l - m.r) / (rows.length - 1));
  const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const bw = Math.max(3, (W - m.l - m.r) / rows.length * .55);
  let g = '';
  if (!o.noAxis) [lo + padv, (lo + hi) / 2, hi - padv].forEach((t) => { g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="rgba(255,255,255,.06)"/><text x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${esc(num(t, o.dec ?? 0))}</text>`; });
  if (o.bars) rows.forEach((r, i) => { if (r.v == null) return; const c = o.color?.(r) || 'url(#lg' + el.id + ')'; g += `<rect x="${x(i) - bw / 2}" y="${y(r.v)}" width="${bw}" height="${Math.max(1, y(lo) - y(r.v))}" rx="${Math.min(4, bw / 2)}" fill="${c}"/>`; });
  else {
   const d = rows.map((r, i) => r.v == null ? '' : `${i && rows[i - 1].v != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.v).toFixed(1)}`).join('');
   g += `<path d="${d}" fill="none" stroke="url(#lg${el.id})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(212,255,63,.5))"/>`;
   rows.forEach((r, i) => { if (r.v != null && (rows.length < 20 || i === rows.length - 1)) g += `<circle cx="${x(i)}" cy="${y(r.v)}" r="3.2" fill="#d4ff3f"/>`; });
  }
  if (rows.some((r) => r.v2 != null)) g += `<path d="${rows.map((r, i) => r.v2 == null ? '' : `${i && rows[i - 1].v2 != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.v2).toFixed(1)}`).join('')}" fill="none" stroke="#ff8a3d" stroke-width="1.6" stroke-dasharray="4 4"/>`;
  if (o.labels && !o.noAxis) { const step = Math.ceil(rows.length / Math.max(2, Math.floor((W - m.l) / 56))); rows.forEach((r, i) => { if (i % step === 0 || i === rows.length - 1) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(r.l)}</text>`; }); }
  el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.aria)}"><defs><linearGradient id="lg${el.id}" x1="0" x2="1"><stop offset="0" stop-color="#ff8a3d"/><stop offset="1" stop-color="#d4ff3f"/></linearGradient></defs>${g}<rect class="hit" x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent"/></svg><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip'), hit = el.querySelector('.hit');
  const show = (ev) => { const b = el.getBoundingClientRect(); const i = Math.max(0, Math.min(rows.length - 1, Math.round((ev.clientX - b.left - m.l) / ((W - m.l - m.r) / Math.max(1, rows.length - 1))))); tip.textContent = o.tip(rows[i]); tip.hidden = false; tip.style.left = Math.max(0, Math.min(x(i) - tip.offsetWidth / 2, W - tip.offsetWidth)) + 'px'; tip.style.top = Math.max(0, y(rows[i].v ?? rows[i].v2 ?? hi) - 40) + 'px'; };
  hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', () => { tip.hidden = true; });
 };
 draw();
 if (!el._ro) { el._ro = new ResizeObserver(() => el._draw && el._draw()); el._ro.observe(el); }
 el._draw = draw;
}

/* ---------- vues ---------- */
function renderAccueil() {
 const h = new Date().getHours();
 $('#a-hello').innerHTML = `${h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour'} <em>Séb</em>`;
 $('#a-date').textContent = new Date().toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'});
 // séance du jour
 const ses = (S.prog?.seances || []).filter((s) => s.date === TODAY);
 const done = actsOn(TODAY);
 const t = $('#a-today');
 if (!S.prog) t.innerHTML = '<div class="skel" style="width:60%"></div>';
 else if (!ses.length) t.innerHTML = `<span class="lbl">Aujourd'hui</span><div class="mid" style="margin-top:6px">Repos</div><p class="note" style="margin-top:6px">Rien de prévu. Marche ou mobilité si tu as envie.</p>`;
 else t.innerHTML = ses.map((s) => `<div class="row"><span class="lbl">Aujourd'hui</span>${done.length ? '<span class="pill ok">Fait ✓</span>' : '<span class="pill warm">À faire</span>'}</div><div class="mid" style="margin-top:8px">${esc(s.titre)}</div><p class="note" style="margin-top:8px">${esc(s.contenu)}</p>`).join('') + `<button class="btn lime" type="button" data-noter="${esc(TODAY)}" data-titre="${esc(ses[0].titre)}" style="margin-top:14px">Noter mon ressenti</button>`;
 // anneaux
 const mon = monday(TODAY), kmDone = weekKm(mon), kmPrev = S.prog?.semaine === mon ? S.prog.km_prevu : null;
 if (S.acts) ring($('#r-km'), kmPrev ? kmDone / kmPrev : 0, num(kmDone), kmPrev ? `sur ≈${num(kmPrev)} km` : 'km', ['#ff8a3d', '#d4ff3f']);
 const days = (S.daily || []).slice().sort((a, b) => (a.calendarDate < b.calendarDate ? 1 : -1));
 const bb = days.find((d) => d.bodyBatteryAtWakeTime != null);
 if (S.daily) ring($('#r-bb'), bb ? bb.bodyBatteryAtWakeTime / 100 : 0, bb ? String(bb.bodyBatteryAtWakeTime) : '—', bb ? '/100' : 'pas de donnée', ['#ff5a5f', '#ffc15e']);
 const sl = (S.sleep || []).map(normSleep).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
 if (S.sleep) ring($('#r-sl'), sl?.score ? sl.score / 100 : 0, sl?.score ? String(sl.score) : '—', sl ? dur(sl.min * 60) : 'pas de donnée', ['#ffc15e', '#d4ff3f']);
 const er = S.errs.db || (S.acts && !S.acts.length && !S.syncAt ? 'Les données Garmin n’ont pas encore été synchronisées.' : null);
 showErr($('#a-rings-err'), er);
 // VFC
 const hv = hrvRows();
 const last = hv[hv.length - 1];
 $('#a-hrv').innerHTML = `<span class="lbl">VFC cette nuit</span>${last ? `<div style="margin-top:10px"><span class="big">${num(last.v, 0)}</span><span class="unit">ms</span></div><p class="note" style="margin-top:6px">Moy. 7 nuits : <b style="color:var(--ink)">${num(last.v2, 0)} ms</b></p><div class="chart" id="c-hrv-mini" style="min-height:44px;margin-top:8px"></div>` : S.hrv ? `<p class="err">${esc('Pas encore de mesure.')}</p>` : '<div class="skel" style="margin-top:12px"></div>'}`;
 if (last) lineChart($('#c-hrv-mini'), hv.slice(-14), {h: 44, noAxis: true, aria: 'VFC des 14 dernières nuits', tip: (r) => `${r.l} : ${num(r.v, 0)} ms`});
 // prochain objectif
 const nx = nextCourse() || nextCross();
 $('#a-next').innerHTML = `<span class="lbl">Prochain objectif</span>${nx ? `<div style="margin-top:10px"><span class="big" style="color:var(--lime)">J-${nx.j}</span></div><p class="note" style="margin-top:6px"><b style="color:var(--ink)">${esc(nx.nom)}</b><br>${esc(fmtD(nx.date, {day: 'numeric', month: 'long'}))}</p>` : S.obj ? '<p class="note">Aucun objectif daté.</p>' : '<div class="skel" style="margin-top:12px"></div>'}`;
 // dernière séance
 const la = (S.acts || [])[0];
 $('#a-last').innerHTML = la ? `<div class="row" style="margin:6px 2px 10px"><h2>Dernière séance</h2><a href="#seances" class="mut small">Tout voir</a></div>${actCard(la)}` : '';
 fillThumbs($('#a-last'));
}
const nextCourse = () => (S.obj?.courses || []).map((c) => ({...c, j: Math.round((parse(c.date) - parse(TODAY)) / 864e5)})).filter((c) => c.j >= 0).sort((a, b) => a.j - b.j)[0];
const mainCourse = () => { const L = (S.obj?.courses || []).map((c) => ({...c, j: Math.round((parse(c.date) - parse(TODAY)) / 864e5)})).filter((c) => c.j >= 0); return L.find((c) => c.principal) || L.sort((a, b) => a.j - b.j)[0]; };
const nextCross = () => (S.obj?.cross || []).map((c) => ({...c, j: Math.round((parse(c.date) - parse(TODAY)) / 864e5)})).filter((c) => c.j >= 0).sort((a, b) => a.j - b.j)[0];
const hrvRows = () => (S.hrv || []).filter((r) => r.lastNightAvg != null).sort((a, b) => (a.calendarDate < b.calendarDate ? -1 : 1)).map((r) => ({l: fmtD(r.calendarDate, {day: 'numeric', month: 'numeric'}), d: r.calendarDate, v: r.lastNightAvg, v2: r.trailing_7night_avg_ms ?? null}));
const normSleep = (r) => r.woke ? {date: r.woke, min: r.asleep_min, score: r.score} : {date: r.calendarDate, min: r.durationInSeconds != null ? Math.round(r.durationInSeconds / 60) : null, score: r.overallSleepScore?.value ?? null};
function showErr(el, e) { if (!el) return; el.hidden = !e; if (e) el.textContent = e; }

let pDay = null;
function renderProg() {
 const P = S.prog;
 if (!P) return;
 const ses = P.seances || [];
 $('#p-week').textContent = P.semaine ? `Semaine du ${fmtD(P.semaine, {day: 'numeric', month: 'long'})}` : 'Semaine';
 const mon = P.semaine || monday(TODAY);
 const days = Array.from({length: 7}, (_, i) => ymd(addDays(parse(mon), i)));
 if (!pDay || !days.includes(pDay)) pDay = days.includes(TODAY) ? TODAY : days[0];
 $('#p-days').innerHTML = days.map((d) => { const has = ses.some((s) => s.date === d); const dn = actsOn(d).length > 0; return `<button class="chip${d === pDay ? ' on' : ''}${d === TODAY ? ' today' : ''}" role="tab" aria-selected="${d === pDay}" type="button" data-day="${d}"><small>${esc(fmtD(d, {weekday: 'short'}).replace('.', ''))}</small><b>${parse(d).getDate()}</b><span class="dot${dn ? ' done' : ''}" style="${!dn && has ? 'background:rgba(255,255,255,.3)' : ''}"></span></button>`; }).join('');
 const sd = ses.filter((s) => s.date === pDay), ad = actsOn(pDay);
 $('#p-detail').innerHTML = `<div class="row"><span class="lbl">${esc(fmtD(pDay, {weekday: 'long', day: 'numeric', month: 'long'}))}</span>${ad.length ? '<span class="pill ok">Fait ✓</span>' : sd.length && pDay < TODAY ? '<span class="pill">Pas de séance Garmin</span>' : ''}</div>` +
  (sd.length ? sd.map((s) => `<div class="mid" style="margin-top:10px">${esc(s.titre)}</div><p class="note" style="margin-top:8px;color:#cfd0cc">${esc(s.contenu)}</p>`).join('') : '<div class="mid" style="margin-top:10px">Repos</div>') +
  (ad.length ? `<div style="margin-top:14px;display:flex;flex-direction:column;gap:10px">${ad.map(actCard).join('')}</div>` : '') +
  (sd.length ? `<button class="btn lime" type="button" data-noter="${esc(pDay)}" data-titre="${esc(sd[0].titre)}" style="margin-top:14px">Noter mon ressenti</button>` : '');
 fillThumbs($('#p-detail'));
 const kd = weekKm(mon), kp = P.km_prevu;
 $('#p-vol-txt').textContent = `${num(kd)} km${kp ? ` sur ≈${num(kp)}` : ''}`;
 requestAnimationFrame(() => { $('#p-vol-bar').style.width = (kp ? Math.min(100, kd / kp * 100) : 0) + '%'; });
 if (S.acts) {
  const weeks = Array.from({length: 8}, (_, i) => ymd(addDays(parse(monday(TODAY)), -7 * (7 - i))));
  const plan = Object.fromEntries((S.journal?.semaines || []).map((s) => [s.semaine, s.km_prevu]));
  if (P.semaine) plan[P.semaine] = P.km_prevu;
  lineChart($('#c-volume'), weeks.map((w) => ({l: fmtD(w, {day: 'numeric', month: 'numeric'}), v: Math.round(weekKm(w) * 10) / 10, v2: plan[w] ?? null})), {bars: true, zero: true, labels: true, h: 170, aria: 'Kilomètres de course par semaine', tip: (r) => `Sem. du ${r.l} : ${num(r.v)} km${r.v2 != null ? ` (prévu ≈${num(r.v2)})` : ''}`, empty: 'Pas encore de course.'});
 }
}

let sFilter = 'all';
function renderSeances() {
 const L = $('#s-list');
 if (!S.acts) return;
 if (!S.acts.length) { L.innerHTML = '<p class="note">Pas encore de séance synchronisée.</p>'; return; }
 const f = {all: () => true, run: isRun, str: isStr, swim: isSwim}[sFilter];
 const items = S.acts.filter(f);
 L.innerHTML = items.length ? items.map(actCard).join('') : '<p class="note">Rien dans cette catégorie sur les 8 dernières semaines.</p>';
 fillThumbs(L);
}

function renderSante() {
 const hv = hrvRows();
 $('#h-hrv-txt').textContent = hv.length ? `Trait orange : moyenne sur 7 nuits` : '';
 if (S.hrv) lineChart($('#c-hrv'), hv, {labels: true, h: 170, aria: 'VFC nocturne sur 30 nuits', tip: (r) => `${r.l} : ${num(r.v, 0)} ms (moy. 7 n. ${num(r.v2, 0)})`, empty: 'Pas de mesure.'});
 const sl = (S.sleep || []).map(normSleep).filter((r) => r.date).sort((a, b) => (a.date < b.date ? -1 : 1));
 const avg = sl.length ? sl.reduce((t, r) => t + (r.min || 0), 0) / sl.length : null;
 $('#h-sleep-txt').textContent = avg ? `Moyenne ${dur(avg * 60)} par nuit` : '';
 if (S.sleep) lineChart($('#c-sleep'), sl.map((r) => ({l: fmtD(r.date, {day: 'numeric', month: 'numeric'}), v: r.score, min: r.min})), {bars: true, zero: true, labels: true, h: 160, aria: 'Score de sommeil par nuit', color: (r) => r.v >= 80 ? '#d4ff3f' : r.v >= 65 ? '#ffc15e' : '#ff8a3d', tip: (r) => `${r.l} : score ${r.v ?? '—'}, ${dur((r.min || 0) * 60)}`, empty: 'Pas de donnée.'});
 const dd = (S.daily || []).slice().sort((a, b) => (a.calendarDate < b.calendarDate ? -1 : 1));
 const rhr = dd.filter((d) => d.restingHeartRateInBeatsPerMinute != null);
 $('#h-rhr').innerHTML = rhr.length ? `${rhr[rhr.length - 1].restingHeartRateInBeatsPerMinute}<span class="unit">bpm</span>` : '—';
 if (S.daily) lineChart($('#c-rhr'), rhr.map((d) => ({l: fmtD(d.calendarDate, {day: 'numeric', month: 'numeric'}), v: d.restingHeartRateInBeatsPerMinute})), {h: 60, noAxis: true, aria: 'FC au repos sur 14 jours', tip: (r) => `${r.l} : ${r.v} bpm`});
 const bb = dd.filter((d) => d.bodyBatteryAtWakeTime != null);
 $('#h-bb').innerHTML = bb.length ? `${bb[bb.length - 1].bodyBatteryAtWakeTime}<span class="unit">/100</span>` : '—';
 if (S.daily) lineChart($('#c-bb'), bb.map((d) => ({l: fmtD(d.calendarDate, {day: 'numeric', month: 'numeric'}), v: d.bodyBatteryAtWakeTime})), {h: 60, noAxis: true, bars: true, zero: true, aria: 'Body Battery au réveil sur 14 jours', tip: (r) => `${r.l} : ${r.v}`});
 const pw = allPesees();
 const lw = pw[pw.length - 1], pv = pw[pw.length - 2];
 $('#h-w-txt').textContent = lw ? `${num(lw.kg, 2)} kg${pv ? ` (${lw.kg - pv.kg >= 0 ? '+' : ''}${num(lw.kg - pv.kg, 2)})` : ''}` : '';
 lineChart($('#c-weight'), pw.map((p) => ({l: fmtD(p.date, {day: 'numeric', month: 'numeric'}), v: p.kg})), {labels: true, h: 150, dec: 1, aria: 'Évolution du poids', tip: (r) => `${r.l} : ${num(r.v, 2)} kg`, empty: 'Pas encore de pesée.'});
}

function renderObjectifs() {
 const O = S.obj;
 if (!O) return;
 const nx = nextCross();
 const mc = mainCourse();
 $('#o-next').innerHTML = mc ? `<span class="lbl">Objectif principal</span><div style="margin-top:8px"><span class="big" style="font-size:64px;color:var(--lime)">J-${mc.j}</span></div><div class="mid" style="margin-top:8px">${esc(mc.nom)}</div><p class="note" style="margin-top:4px">${esc(fmtD(mc.date, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))}${mc.detail ? ' · ' + esc(mc.detail) : ''}</p>` : nx ? `<span class="lbl">Prochain cross</span><div style="margin-top:8px"><span class="big" style="font-size:64px;color:var(--lime)">J-${nx.j}</span></div><div class="mid" style="margin-top:8px">${esc(nx.nom)}</div>` : '<p class="note">Aucun objectif à venir.</p>';
 $('#o-courses').innerHTML = (O.courses || []).map((c) => { const j = Math.round((parse(c.date) - parse(TODAY)) / 864e5); return `<li style="${j < 0 ? 'opacity:.45' : ''}"><div class="row"><b>${esc(c.nom)}</b><span class="jj">${j < 0 ? 'passé' : 'J-' + j}</span></div><span class="note">${esc(c.role || '')}${c.role ? ' · ' : ''}${esc(fmtD(c.date, {day: 'numeric', month: 'long', year: 'numeric'}))}${c.detail ? ' · ' + esc(c.detail) : ''}</span></li>`; }).join('');
 $('#o-bspp-note').textContent = O.epreuves_note || 'Date exacte des tests encore inconnue.';
 $('#o-cross').innerHTML = (O.cross || []).map((c) => { const j = Math.round((parse(c.date) - parse(TODAY)) / 864e5); return `<li style="${j < 0 ? 'opacity:.45' : ''}"><div class="row"><b>${esc(c.nom)}</b><span class="jj">${j < 0 ? 'passé' : 'J-' + j}</span></div><span class="note">${esc(fmtD(c.date, {day: 'numeric', month: 'long', year: 'numeric'}))} · ${esc(c.detail || '')}</span></li>`; }).join('');
 $('#o-bspp').innerHTML = (O.epreuves || []).map((e) => { const f = e.progression != null ? Math.max(0, Math.min(1, e.progression)) : null; return `<li><div class="row"><b>${esc(e.epreuve)}</b><span class="mut small">Objectif ${esc(e.objectif)}</span></div><div class="row"><span class="mid" style="font-size:20px">${esc(e.dernier)}</span><span class="note" style="text-align:right">${esc(e.quand || '')}</span></div>${f != null ? `<div class="bar"><b style="width:${(f * 100).toFixed(0)}%"></b></div>` : ''}</li>`; }).join('');
}

function render() {
 const v = currentView();
 if (v === 'accueil') renderAccueil();
 if (v === 'prog') renderProg();
 if (v === 'seances') renderSeances();
 if (v === 'sante') renderSante();
 if (v === 'objectifs') renderObjectifs();
}

/* ---------- détail séance ---------- */
async function openAct(id) {
 const a = (S.acts || []).find((x) => String(x.activityId) === String(id));
 if (!a) return;
 const km = a.distanceInMeters ? a.distanceInMeters / 1000 : null;
 const rs = retFor(a);
 const body = $('#act-body');
 body.innerHTML = `<p class="sub" style="margin:0">${esc(fmtD(a.local_date, {weekday: 'long', day: 'numeric', month: 'long'}))}</p><h2 style="font-size:22px;margin:4px 0 14px">${esc(cleanName(a.activityName))}</h2>` +
  (isRun(a) && !/TREADMILL/.test(a.activityType) ? '<div class="big-trace" id="bt"><div class="skel" style="margin:20px"></div></div>' : '') +
  `<div class="grid3" style="margin-top:14px">${km ? `<div class="card k" style="padding:14px"><span class="lbl">Distance</span><span class="mid">${num(km, 2)}<span class="unit">km</span></span></div>` : ''}<div class="card k" style="padding:14px"><span class="lbl">Durée</span><span class="mid">${esc(dur(a.durationInSeconds))}</span></div>${isRun(a) ? `<div class="card k" style="padding:14px"><span class="lbl">Allure moy.</span><span class="mid">${pace(a.averageSpeedInMetersPerSecond)}<span class="unit">/km</span></span></div>` : ''}${a.totalElevationGainInMeters != null ? `<div class="card k" style="padding:14px"><span class="lbl">D+</span><span class="mid">${num(a.totalElevationGainInMeters, 0)}<span class="unit">m</span></span></div>` : ''}${a.averageHeartRateInBeatsPerMinute ? `<div class="card k" style="padding:14px"><span class="lbl">FC moy. (poignet)</span><span class="mid">${a.averageHeartRateInBeatsPerMinute}<span class="unit">bpm</span></span></div>` : ''}${a.steps ? `<div class="card k" style="padding:14px"><span class="lbl">Pas</span><span class="mid">${num(a.steps, 0)}</span></div>` : ''}</div>` +
  `<div class="card" style="margin-top:14px"><h2>Ressenti</h2>${rs.length ? rs.map((r) => `<p style="margin:10px 0 0"><b>${esc(r.seance || '')}</b></p>${feelHtml([r])}${r.note ? `<p class="note" style="margin-top:6px">${esc(r.note)}</p>` : ''}`).join('') : '<p class="note" style="margin-top:6px">Pas encore noté.</p>'}<button class="btn lime" type="button" data-noter="${esc(a.local_date)}" data-titre="${esc(cleanName(a.activityName))}" style="margin-top:12px">Noter mon ressenti</button></div>`;
 openOv('#ov-act');
 const bt = $('#bt');
 if (bt) { try { const pts = await getTrace(a); bt.innerHTML = pts.length > 3 ? traceSvg(pts, 400, 360, true) : '<p class="note" style="padding:20px">Tracé pas encore synchronisé.</p>'; } catch (e) { bt.innerHTML = '<p class="err" style="padding:20px">Tracé indisponible pour le moment.</p>'; } }
}

/* ---------- saisie ---------- */
let lastFocus = null;
function openOv(sel) { lastFocus = document.activeElement; const o = $(sel); o.hidden = false; requestAnimationFrame(() => (o.querySelector('input,button[data-close]') || o).focus()); }
function closeOv(o) { o.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
function openNote(date, titre) {
 $('#ov-act').hidden = true;
 $('#fr-date').value = date || TODAY; $('#fp-date').value = TODAY;
 if (titre) $('#fr-seance').value = titre;
 $('#note-msg').hidden = true;
 setMode('retour');
 openOv('#ov-note');
}
function setMode(m) { $$('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); $('#f-retour').hidden = m !== 'retour'; $('#f-pesee').hidden = m !== 'pesee'; }
function say(ok, txt) { const p = $('#note-msg'); p.hidden = false; p.className = 'msg ' + (ok ? 'good' : 'bad'); p.textContent = txt; }
$$('#f-retour input[type=range]').forEach((r) => { const o = $('#o-' + r.id.slice(3)); const u = () => { o.textContent = num(r.value); }; r.addEventListener('input', u); u(); });
$('#f-retour').addEventListener('submit', async (e) => {
 e.preventDefault();
 const f = e.target, dt = $('#fr-date');
 if (!(dt.value && dt.validity.valid) || !f.checkValidity()) { f.reportValidity(); return; }
 const b = f.querySelector('[type=submit]'); b.disabled = true;
 try {
  await fs.collection('retours').add({date: dt.value, seance: $('#fr-seance').value.trim(), difficulte: +$('#fr-diff').value, plaisir: +$('#fr-plai').value, douleur: +$('#fr-doul').value, note: $('#fr-note').value.trim(), saisi_le: new Date().toISOString()});
  say(true, +$('#fr-doul').value >= 3 ? 'Enregistré. Douleur à 3 ou plus : préviens ton coach dans le chat.' : 'Enregistré ✓');
  f.reset(); $$('#f-retour input[type=range]').forEach((r) => r.dispatchEvent(new Event('input'))); dt.value = TODAY;
 } catch (err) { say(false, "Ça n'a pas été enregistré. Réessaie, ou envoie-le dans le chat."); }
 b.disabled = false;
});
$('#f-pesee').addEventListener('submit', async (e) => {
 e.preventDefault();
 const f = e.target, dt = $('#fp-date');
 if (!(dt.value && dt.validity.valid) || !f.checkValidity()) { f.reportValidity(); return; }
 const b = f.querySelector('[type=submit]'); b.disabled = true;
 try {
  await D('pesees/' + dt.value).set({date: dt.value, kg: +$('#fp-kg').value, saisi_le: new Date().toISOString()});
  say(true, 'Pesée enregistrée ✓'); $('#fp-kg').value = '';
 } catch (err) { say(false, "Ça n'a pas été enregistré. Réessaie, ou envoie-le dans le chat."); }
 b.disabled = false;
});

/* ---------- navigation ---------- */
const VIEWS = ['accueil', 'prog', 'seances', 'sante', 'objectifs'];
const currentView = () => { const h = location.hash.slice(1); return VIEWS.includes(h) ? h : 'accueil'; };
function route() {
 const v = currentView();
 $$('.view').forEach((s) => s.classList.toggle('on', s.id === v));
 $$('nav.dock a').forEach((a) => { a.classList.toggle('on', a.dataset.v === v); a.setAttribute('aria-current', a.dataset.v === v ? 'page' : 'false'); });
 window.scrollTo(0, 0);
 render();
}
addEventListener('hashchange', route);
document.addEventListener('click', (e) => {
 const t = e.target.closest('button,a'); if (!t) return;
 if (t.dataset.act) openAct(t.dataset.act);
 else if (t.dataset.day) { pDay = t.dataset.day; renderProg(); }
 else if (t.dataset.f) { sFilter = t.dataset.f; $$('#s-filter .tab').forEach((b) => b.classList.toggle('on', b === t)); renderSeances(); }
 else if (t.dataset.noter !== undefined) openNote(t.dataset.noter, t.dataset.titre);
 else if (t.id === 'btn-noter') openNote(TODAY, ((S.prog?.seances || []).find((s) => s.date === TODAY) || {}).titre || '');
 else if (t.dataset.m) setMode(t.dataset.m);
 else if (t.hasAttribute('data-close')) closeOv(t.closest('.overlay'));
});
$$('.overlay').forEach((o) => o.addEventListener('click', (e) => { if (e.target === o) closeOv(o); }));
addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.overlay').forEach((o) => { if (!o.hidden) closeOv(o); }); });

/* ---------- connexion ---------- */
const gate = $('#gate');
function lgSay(ok, t) { const p = $('#lg-msg'); p.hidden = false; p.className = 'msg ' + (ok ? 'good' : 'bad'); p.textContent = t; }
if (!ready) { $('#gate-sub').textContent = 'Appli pas encore configurée : il manque la configuration Firebase (firebase-config.js).'; $('#f-login').hidden = true; $('#lg-reset').hidden = true; }
else {
 auth.onAuthStateChanged((u) => {
  stopData();
  if (u) { gate.hidden = true; $('#app-who').textContent = 'Connecté : ' + (u.email || ''); startData(); route(); }
  else { gate.hidden = false; Object.assign(S, {acts: null, hrv: null, sleep: null, daily: null, prog: null, obj: null, journal: null, myRet: [], myPes: [], traces: {}}); }
 });
 $('#f-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = e.target.querySelector('button'); b.disabled = true;
  try { await auth.signInWithEmailAndPassword($('#lg-mail').value.trim(), $('#lg-pass').value); $('#lg-pass').value = ''; $('#lg-msg').hidden = true; }
  catch (err) { lgSay(false, /network/.test(err.code || '') ? 'Pas de connexion Internet.' : 'E-mail ou mot de passe incorrect.'); }
  b.disabled = false;
 });
 $('#lg-reset').addEventListener('click', async () => {
  const m = $('#lg-mail').value.trim();
  if (!m) { lgSay(false, 'Écris ton e-mail au-dessus, puis appuie de nouveau.'); return; }
  try { await auth.sendPasswordResetEmail(m); lgSay(true, 'E-mail de réinitialisation envoyé.'); } catch (err) { lgSay(false, 'Envoi impossible. Vérifie l’adresse.'); }
 });
 $('#btn-logout').addEventListener('click', () => auth.signOut());
}
route();
setInterval(paintSync, 60000);
})();
