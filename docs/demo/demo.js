// 체험판: 서버 대신 이 화면의 메모리에만 기록한다. 새로 고치면 예시 기록으로 돌아간다.
import { DRUGS, HttpError, bad, cleanEvent, has, number, str, date, spent, startedAt } from './rules.js';
import { stash } from './stash.js';
const DAY = 86400e3, H = 3600e3, M = 60e3, id = () => crypto.randomUUID(), pad = (n) => String(n).padStart(2, '0');
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const now0 = Date.now(), midnight = new Date(now0).setHours(0, 0, 0, 0);
let seed = 7;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return Math.round(a + (seed / 2147483647) * (b - a)); };

const D = {
  baby: { name: '하늘', birth: ymd(midnight - 47 * DAY), due: null, feeding: 'mixed', supp_remind: 1, med_limits: null, backup_date: ymd(now0), backup_folder: null, photo_at: null },
  events: [], periods: [], vaccines: [], stays: [], measures: [], timer: null, photo: null,
};
const add = (t, type, subtype, more = {}) => {
  if (t > now0 || (more.end_at && more.end_at > now0)) return;
  const e = cleanEvent({ type, subtype, start_at: t, ...more });
  D.events.push({ ...e, id: more.id || id(), member: more.member || (rnd(0, 2) ? '엄마' : '아빠'), created_at: t });
};
for (let d = 9; d >= 0; d--) {
  const at = (h, m = 0) => midnight - d * DAY + h * H + (m + rnd(-9, 9)) * M;
  [1, 4, 7, 10, 13, 16, 19, 22].forEach((h, i) => {
    const t = at(h), kind = ['breast_l', 'pumped', 'breast_r', 'breast', 'formula', 'breast_l', 'pumped', 'formula'][i];
    add(t, 'feed', kind, kind.startsWith('breast') ? { end_at: t + rnd(12, 22) * M } : { amount: rnd(8, 11) * 10, end_at: t + rnd(10, 16) * M, detail: kind === 'pumped' ? { from: 'fridge' } : null });
    add(t + rnd(22, 34) * M, 'diaper', ['pee', 'pee', 'both', 'pee', 'poo', 'pee', 'both', 'pee'][i], i === 4 ? { detail: { color: 'yellow' } } : {});
  });
  for (const [h, m, len] of [[-1, 0, 110], [1, 50, 125], [4, 50, 120], [8, 20, 70], [11, 10, 85], [14, 5, 95], [17, 5, 75], [20, 10, 80]]) { const t = at(h, m); add(t, 'sleep', null, { end_at: t + len * M }); }
  for (const [h, m] of [[8, 0], [14, 50], [21, 10]]) { const t = at(h, m); add(t, 'pump', 'pump', { amount: rnd(8, 12) * 10, end_at: t + 15 * M, member: '엄마', detail: { store: h === 21 && d % 2 ? 'freezer' : 'fridge' } }); }
  if (d) add(at(9, 30), 'supp', null, { title: '비타민D' });
  if (d % 2) add(at(19, 45), 'bath', null);
  const t = at(10, 40); add(t, 'tummy', null, { end_at: t + rnd(2, 5) * M });
}
add(midnight - 3 * DAY + 15 * H, 'first', null, { title: '처음 소리 내어 웃은 날' });
[[46, 3.3, 50, 34.2], [30, 4.0, 53, 36.1], [10, 4.9, 56, 37.6]].forEach(([d, weight, height, head]) => D.measures.push({ id: id(), date: ymd(midnight - d * DAY), weight, height, head, note: null }));
D.vaccines.push({ id: id(), name: 'B형간염 2차', date: ymd(midnight - 17 * DAY), place: '튼튼소아과', note: null, done: 1 }, { id: id(), name: '2개월 접종', date: ymd(midnight + 14 * DAY), place: '튼튼소아과', note: null, done: 0 });
D.stays.push({ id: id(), kind: 'hospital', start_date: ymd(midnight - 47 * DAY), end_date: ymd(midnight - 44 * DAY), place: null, note: null }, { id: id(), kind: 'care', start_date: ymd(midnight - 44 * DAY), end_date: ymd(midnight - 30 * DAY), place: null, note: null });

const by = (k, dir = 1) => (a, b) => (a[k] < b[k] ? -dir : a[k] > b[k] ? dir : 0);
const newest = (a, b) => b.start_at - a.start_at || b.created_at - a.created_at;
const inRange = (from, to) => (e) => e.start_at < to && (e.start_at >= from || (e.type === 'sleep' && (!e.end_at || e.end_at > from)));
const only = '체험판에서는 쓸 수 없어요. 내 앱을 만들면 쓸 수 있어요';
function save(eid, body) {
  const e = cleanEvent(body), old = D.events.find((x) => x.id === eid);
  if (e.type === 'sleep' && !e.end_at && D.events.some((x) => x.type === 'sleep' && !x.end_at && x.id !== eid)) throw new HttpError(409, '이미 자고 있는 기록이 있어요');
  if (old) Object.assign(old, e); else D.events.push({ ...e, id: eid, member: '엄마', created_at: Date.now() });
}
function row(kind, rid, b) {
  const list = D[kind], end = () => { const s = date(b.start_date, '시작'), e = has(b.end_date) ? date(b.end_date, '끝') : null; if (e && e < s) throw bad('끝난 날이 시작한 날보다 빨라요'); return { start_date: s, end_date: e }; };
  const hit = (x, r) => x.id !== rid && x.start_date <= (r.end_date || '9999') && (x.end_date || '9999') >= r.start_date;
  let r;
  if (kind === 'periods') { r = end(); if (list.some((x) => hit(x, r))) throw new HttpError(409, '이미 아픈 날로 표시된 기간과 겹쳐요'); }
  if (kind === 'stays') { r = { kind: b.kind, ...end(), place: str(b.place, '이름', 100) }; if (list.some((x) => x.kind === b.kind && hit(x, r))) throw new HttpError(409, '이미 적은 기간과 겹쳐요'); }
  if (kind === 'measures') {
    const num = (k, label, a, z) => (has(b[k]) ? number(b[k], label, a, z) : null);
    r = { date: date(b.date, '잰'), weight: num('weight', '몸무게(kg)', 0.3, 60), height: num('height', '키(cm)', 20, 150), head: num('head', '머리둘레(cm)', 15, 70) };
    if (r.date > ymd(Date.now())) throw bad('아직 오지 않은 날은 기록할 수 없어요');
    if (!r.weight && !r.height && !r.head) throw bad('몸무게, 키, 머리둘레 중 하나는 적어 주세요');
  }
  if (kind === 'vaccines') r = { name: str(b.name, '접종 이름', 100, true), date: date(b.date, '접종'), place: str(b.place, '병원', 100), done: b.done ? 1 : 0 };
  r.note = str(b.note, '메모', 1000);
  const old = list.find((x) => x.id === rid);
  if (old) Object.assign(old, r); else list.push({ id: rid, ...r });
}
function timer(b) {
  const now = Date.now(), t = D.timer;
  if (b.action === 'start') {
    if (t) throw new HttpError(409, '이미 수유 시간을 재고 있어요');
    const from = has(b.started_at) ? startedAt(b.started_at, now) : now, side = b.subtype.startsWith('breast') ? (b.subtype === 'breast_r' ? 'r' : 'l') : null;
    D.timer = { id: 1, event_id: id(), subtype: side ? 'breast' : b.subtype, side, started_at: from, since: from, left_ms: 0, right_ms: 0, member: '엄마' };
    return { ok: true };
  }
  if (!t || t.event_id !== b.id) throw new HttpError(409, '이미 끝난 타이머예요');
  let [l, r] = spent(t, now);
  const set = (more) => { Object.assign(t, { left_ms: l, right_ms: r, since: t.since ? now : null }, more); return { ok: true }; };
  if (b.action === 'cancel') { D.timer = null; return { ok: true }; }
  if (b.action === 'pause') return set({ since: null });
  if (b.action === 'resume') return set({ since: now });
  if (b.action === 'side') return set({ side: b.side, since: now });
  if (b.action === 'shift') {
    const from = startedAt(b.started_at, now), both = [l, r], i = t.side === 'r' ? 1 : 0;
    both[i] += t.started_at - from;
    if (both[i] < 0) { both[1 - i] = Math.max(0, both[1 - i] + both[i]); both[i] = 0; }
    [l, r] = both; return set({ started_at: from });
  }
  const ms = has(b.minutes) ? Math.round(number(b.minutes, '먹은 시간', 0, 1440) * M) : l + r;
  let subtype = t.subtype, sides = null;
  if (t.side) {
    const both = Math.min(l, r) >= 15e3, m = (x) => `${Math.max(1, Math.round(x / M))}분`;
    subtype = both ? 'breast' : r > l ? 'breast_r' : 'breast_l';
    if (both && !has(b.minutes)) sides = `왼쪽 ${m(l)}, 오른쪽 ${m(r)}`;
  }
  const e = cleanEvent({ type: 'feed', subtype, start_at: t.started_at, end_at: t.started_at + ms, amount: t.side ? null : b.amount, detail: b.detail, note: sides });
  D.events.push({ ...e, id: t.event_id, member: '엄마', created_at: now }); D.timer = null;
  return { ...e, id: t.event_id, ms };
}
function answer(method, path, q, b) {
  const route = `${method} ${path}`, from = Number(q.get('from')), to = Number(q.get('to'));
  if (route === 'GET /state') {
    const latest = {}, weight = [...D.measures].filter((x) => x.weight).sort(by('date', -1))[0];
    for (const e of [...D.events].sort(newest)) latest[e.type] ??= e;
    return { me: '엄마', open: false, guest: false, today: q.get('today'), now: Date.now(), timer: D.timer, latest, events: D.events.filter(inRange(from, to)).sort(newest),
      baby: { ...D.baby, first_at: Math.min(...D.events.map((e) => e.start_at)), weight: weight?.weight ?? null, weight_date: weight?.date ?? null },
      sick: D.periods.find((x) => !x.end_date) || null, vaccine: D.vaccines.filter((x) => !x.done).sort(by('date'))[0] || null,
      fever: D.events.filter((e) => ['temp', 'med'].includes(e.type) && e.start_at > Date.now() - 2 * DAY).sort(by('start_at')), stash: stash(D.events.filter((e) => ['pump', 'stash'].includes(e.type) || e.subtype === 'pumped')) };
  }
  if (route === 'GET /stats') return D.events.filter((e) => ['feed', 'pump', 'sleep', 'diaper'].includes(e.type)).filter(inRange(from, to)).sort(by('start_at'));
  if (route === 'GET /calendar') {
    const a = q.get('start'), z = q.get('end'), span = (x) => x.start_date <= z && (!x.end_date || x.end_date >= a), on = (x) => x.date >= a && x.date <= z;
    return { periods: D.periods.filter(span), stays: D.stays.filter(span).sort(by('start_date')), vaccines: D.vaccines.filter(on).sort(by('date')), measures: D.measures.filter(on).sort(by('date')), events: D.events.filter((e) => ['temp', 'med', 'visit', 'first'].includes(e.type) && e.start_at >= from && e.start_at < to).sort(by('start_at')) };
  }
  if (route === 'GET /growth') return { measures: [...D.measures].sort(by('date')), firsts: D.events.filter((e) => e.type === 'first').sort(newest), solids: D.events.filter((e) => e.subtype === 'solid' && e.detail).sort(by('start_at')) };
  if (route === 'GET /devices') return [{ id: 1, kind: 'web', created_at: now0, name: '엄마', current: true }];
  if (route === 'PUT /baby') { Object.assign(D.baby, { name: str(b.name, '아이 이름', 20, true), birth: date(b.birth, '생일'), due: has(b.due) ? date(b.due, '출산 예정') : null }); return { ok: true }; }
  if (route === 'PUT /photo') { D.photo = b.photo ? `data:image/jpeg;base64,${b.photo}` : null; D.baby.photo_at = b.photo ? Date.now() : null; globalThis.demoPhoto = D.photo; return { ok: true }; }
  if (route === 'PUT /feeding') { D.baby.feeding = b.feeding; return { ok: true }; }
  if (route === 'PUT /settings') {
    if (b.supp_remind !== undefined) D.baby.supp_remind = b.supp_remind ? 1 : 0;
    if (b.backup_folder !== undefined) D.baby.backup_folder = str(b.backup_folder, '저장 폴더', 100) || null;
    if (b.med_limits !== undefined) { const m = {}; for (const k of Object.keys(DRUGS)) if (has(b.med_limits?.[k])) m[k] = number(b.med_limits[k], '하루 총량(mg)', 1, 5000); D.baby.med_limits = Object.keys(m).length ? JSON.stringify(m) : null; }
    return { ok: true };
  }
  if (route === 'POST /timer') return timer(b);
  if (route === 'POST /quick') {
    const open = D.events.find((e) => e.type === 'sleep' && !e.end_at);
    if (b.action === 'sleep_end') { if (!open) return '이미 깬 것으로 기록되어 있어요'; open.end_at = Math.max(Date.now(), open.start_at); const m = Math.floor((open.end_at - open.start_at) / M); return `일어났어요. ${m < 1 ? '1분 미만' : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`} 잤어요`; }
    if (open) return '이미 자는 중이에요';
    save(id(), { type: 'sleep', start_at: Date.now() }); return '잠들었어요 기록 완료';
  }
  const item = path.match(/^\/(events|periods|vaccines|stays|measures)\/([0-9a-f-]{36})$/);
  if (item && method === 'DELETE') { D[item[1]] = D[item[1]].filter((x) => x.id !== item[2]); return { ok: true }; }
  if (item && method === 'PUT') { if (item[1] === 'events') save(item[2], b); else row(item[1], item[2], b); return { ok: true }; }
  throw new HttpError(403, only);
}
const real = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  if (url === '/widget.js') return new Response('');
  if (!url.startsWith('/api/')) return real(input, init);
  const [path, query] = url.slice(4).split('?');
  try {
    const out = answer(init.method || 'GET', path, new URLSearchParams(query), init.body ? JSON.parse(init.body) : {});
    return new Response(typeof out === 'string' ? out : JSON.stringify(out), { status: 200 });
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    return new Response(JSON.stringify({ error: e instanceof HttpError ? e.message : '문제가 생겼어요. 새로 고쳐 주세요' }), { status: e.status || 500 });
  }
};
