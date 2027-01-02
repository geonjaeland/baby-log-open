import { openDb, shape, targets } from './db.js';
import { DRUGS } from '../public/meds.js';
import { stash } from './stash.js';

const DAY = 86400e3;
const SUBTYPES = {
  feed: { breast_l: '모유(왼쪽)', breast_r: '모유(오른쪽)', breast: '모유', formula: '분유', pumped: '유축 모유', solid: '이유식' },
  pump: { pump_l: '유축(왼쪽)', pump_r: '유축(오른쪽)', pump: '유축' },
  stash: { move: '보관 모유 옮김', discard: '보관 모유 버림' },
  diaper: { pee: '소변', poo: '대변', both: '소변+대변' },
};
const TYPES = ['feed', 'pump', 'stash', 'sleep', 'diaper', 'temp', 'med', 'visit', 'note', 'supp', 'bath', 'tummy', 'first'];
const STOOL_COLORS = ['yellow', 'brown', 'green', 'red', 'black', 'white'];
const STOOL_TEXTURES = ['loose', 'watery', 'hard', 'mucus'];
const REACTIONS = ['hives', 'swelling', 'vomit', 'diarrhea', 'cough', 'other'];
const COLS = 'e.id, e.type, e.subtype, e.start_at, e.end_at, e.amount, e.title, e.note, e.detail, m.name AS member';
const FROM = 'FROM baby_log.events e JOIN baby_log.members m ON m.id = e.member_id';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (m) => new HttpError(400, m);
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
const text = (s, status = 200) =>
  new Response(s, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomInvite() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789A';
  return [...crypto.getRandomValues(new Uint8Array(10))].map((b) => abc[b % 32]).join('');
}
const cookie = (token) => `s=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${token ? 34560000 : 0}`;

function str(v, label, max, required = false) {
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`${label} 칸을 채워 주세요`);
    return null;
  }
  const s = String(v).replaceAll('\0', '').trim();
  if (!s && required) throw bad(`${label} 칸을 채워 주세요`);
  if (s.length > max) throw bad(`${label} 칸은 ${max}자까지 쓸 수 있어요`);
  return s || null;
}
function date(v, label) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw bad(`${label} 날짜를 확인해 주세요`);
  const d = new Date(`${v}T00:00:00Z`);
  if (isNaN(d) || d.toISOString().slice(0, 10) !== v) throw bad(`${label} 날짜를 확인해 주세요`);
  return v;
}
function number(v, label, min, max) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${label} 값은 ${min}~${max} 사이로 입력해 주세요`);
  return n;
}
const has = (v) => v !== undefined && v !== null && v !== '';

// 대변 색·묽기와 이유식 재료·반응. 모르는 값은 버리지 않고 거절한다.
function cleanDetail(type, subtype, d) {
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { throw bad('요청 형식이 잘못됐어요'); } }
  if (!d || typeof d !== 'object') return null;
  const out = {}, wrong = () => bad('고른 값을 확인해 주세요');
  if (type === 'diaper' && subtype !== 'pee') {
    if (has(d.color)) { if (!STOOL_COLORS.includes(d.color)) throw wrong(); out.color = d.color; }
    if (has(d.texture)) { if (!STOOL_TEXTURES.includes(d.texture)) throw wrong(); out.texture = d.texture; }
  }
  // 유축한 모유를 둔 곳(store), 먹인 모유를 꺼낸 곳(from), 옮기거나 버린 모유가 있던 곳(place)
  const spot = (k, list) => { if (has(d[k])) { if (!list.includes(d[k])) throw wrong(); out[k] = d[k]; } };
  if (type === 'pump') spot('store', ['fridge', 'freezer', 'none']);
  if (type === 'feed' && subtype === 'pumped') spot('from', ['fridge', 'freezer', 'none']);
  if (type === 'stash') spot('place', ['fridge', 'freezer']);
  if ((out.place || out.from) && has(d.batch)) { if (!UUID.test(d.batch)) throw wrong(); out.batch = d.batch; }
  if (type === 'feed' && subtype === 'solid') {
    if (d.foods !== undefined && !Array.isArray(d.foods) || d.reactions !== undefined && !Array.isArray(d.reactions)) throw wrong();
    const foods = [...new Set((d.foods || []).map((x) => str(x, '재료', 20)).filter(Boolean))];
    if (foods.length > 20) throw bad('재료는 20가지까지 적을 수 있어요');
    const reactions = [...new Set(d.reactions || [])];
    if (reactions.some((x) => !REACTIONS.includes(x))) throw wrong();
    if (foods.length) out.foods = foods;
    if (reactions.length) out.reactions = reactions;
    // 재료마다 먹은 양, 잘 먹은 재료, 반응을 일으킨 것 같은 재료. 적은 재료에 있는 것만 받는다.
    const pick = (list) => { if (list !== undefined && !Array.isArray(list)) throw wrong(); return foods.filter((x) => (list || []).includes(x)); };
    if (has(d.grams)) {
      if (typeof d.grams !== 'object' || Array.isArray(d.grams)) throw wrong();
      const grams = Object.fromEntries(foods.filter((x) => Object.hasOwn(d.grams, x) && has(d.grams[x])).map((x) => [x, number(d.grams[x], `${x} 양(g)`, 0.1, 1000)]));
      if (Object.keys(grams).length) out.grams = grams;
    }
    const liked = pick(d.liked), suspects = reactions.length ? pick(d.suspects) : [];
    if (liked.length) out.liked = liked;
    if (suspects.length) out.suspects = suspects;
  }
  // other는 해열제가 아니라고 고른 약
  if (type === 'med' && d.drug === 'other') {
    out.drug = 'other';
    if (has(d.name)) out.name = str(d.name, '약 이름', 100); // 지운 기록을 되돌릴 때 이름과 양이 겹치지 않게
    if (has(d.ml)) out.ml = number(d.ml, '먹인 양(ml)', 0.1, 200);
    else if (has(d.g)) out.g = number(d.g, '먹인 양(g)', 0.01, 50);
  }
  else if (type === 'med' && has(d.drug)) {
    if (!Object.hasOwn(DRUGS, d.drug)) throw wrong();
    out.drug = d.drug;
    if (has(d.ml)) {
      out.ml = number(d.ml, '먹인 양(ml)', 0.1, 100); out.conc = number(d.conc, '1ml에 든 양(mg)', 1, 200);
      out.mg = Math.round(out.ml * out.conc * 10) / 10;
    } else if (has(d.g)) {
      // 가루약의 g은 가루 전체 무게다. 1g에 든 성분을 모르면 mg을 0으로 두고, 화면에서 총량에 빠졌다고 알린다.
      out.g = number(d.g, '먹인 양(g)', 0.01, 50);
      if (has(d.conc)) out.conc = number(d.conc, '1g에 든 양(mg)', 1, 1000);
      out.mg = out.conc ? Math.round(out.g * out.conc * 10) / 10 : 0;
    } else out.mg = number(d.mg, '먹인 양(mg)', 1, 2000);
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

function cleanEvent(b) {
  if (!TYPES.includes(b.type)) throw bad('알 수 없는 기록 종류예요');
  const e = { type: b.type, subtype: null, end_at: null, amount: null, title: null, note: str(b.note, '메모', 1000) };
  if (!Number.isInteger(b.start_at) || b.start_at < 9e11) throw bad('시간을 확인해 주세요');
  if (b.start_at > Date.now() + 5 * 60e3) throw bad('아직 오지 않은 시간은 기록할 수 없어요');
  e.start_at = b.start_at;
  if (SUBTYPES[b.type]) {
    if (!Object.hasOwn(SUBTYPES[b.type], b.subtype)) throw bad('종류를 골라 주세요');
    e.subtype = b.subtype;
  }
  if ((b.type === 'sleep' || b.type === 'feed' || b.type === 'pump' || b.type === 'tummy') && has(b.end_at)) {
    if (!Number.isInteger(b.end_at) || b.end_at < b.start_at) throw bad('끝난 시간이 시작보다 빨라요');
    if (b.end_at > Date.now() + 5 * 60e3 && b.type === 'sleep') throw bad('아직 오지 않은 시간은 기록할 수 없어요');
    if (b.end_at - b.start_at > DAY) throw bad('24시간이 넘는 기록이에요. 시간을 확인해 주세요');
    e.end_at = b.end_at;
  }
  if (b.type === 'feed' && has(b.amount)) e.amount = number(b.amount, '양', 0, 1000);
  if (b.type === 'pump') e.amount = number(b.amount, '유축량', 1, 1000);
  if (b.type === 'stash') e.amount = number(b.amount, '양', 1, 20000);
  if (b.type === 'temp') e.amount = Math.round(number(b.amount, '체온', 34, 43) * 10) / 10;
  if (b.type === 'visit') e.title = str(b.title, '병원 이름', 100, true);
  if (b.type === 'supp') e.title = str(b.title, '영양제 이름', 100, true);
  if (b.type === 'first') e.title = str(b.title, '처음 한 일', 100, true);
  e.detail = cleanDetail(b.type, b.subtype, b.detail);
  if (b.type === 'stash' && !e.detail) throw bad('보관한 곳을 골라 주세요');
  if (b.type === 'med') {
    const m = e.detail && JSON.parse(e.detail);
    const amount = m?.ml ? `${m.ml}ml` : m?.g ? `${m.g}g` : m?.mg ? `${m.mg}mg` : '';
    const name = DRUGS[m?.drug]?.name || m?.name || str(b.title, '약 이름', 100, true);
    if (m?.drug === 'other' && amount) e.detail = JSON.stringify({ ...m, name });
    e.title = [name, amount].filter(Boolean).join(' ');
  }
  if (b.type === 'note' && !e.note) throw bad('메모를 입력해 주세요');
  return e;
}

async function saveEvent(db, id, e, memberId) {
  try {
    // 수정할 때 처음 기록한 사람은 그대로 둔다.
    await db.prepare(
      `INSERT INTO baby_log.events (id, type, subtype, start_at, end_at, amount, title, note, detail, member_id, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET subtype=excluded.subtype, start_at=excluded.start_at, end_at=excluded.end_at,
         amount=excluded.amount, title=excluded.title, note=excluded.note, detail=excluded.detail WHERE events.type = excluded.type`
    ).bind(id, e.type, e.subtype, e.start_at, e.end_at, e.amount, e.title, e.note, e.detail, memberId, Date.now()).run();
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, '이미 자고 있는 기록이 있어요');
    throw err;
  }
}

function ago(ms) {
  const min = Math.max(0, Math.floor(ms / 60e3));
  if (min < 1) return '방금';
  if (min < 60) return `${min}분`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h}시간${min % 60 ? ` ${min % 60}분` : ''}` : `${Math.floor(h / 24)}일`;
}

async function saveRow(db, kind, id, body) {
  if (kind === 'periods') {
    const start = date(body.start_date, '시작'), end = has(body.end_date) ? date(body.end_date, '끝') : null;
    if (end && end < start) throw bad('끝난 날이 시작한 날보다 빨라요');
    const clash = await db.prepare(
      `SELECT 1 FROM baby_log.sick_periods WHERE id<>?1 AND start_date <= COALESCE(?3,'9999-12-31') AND COALESCE(end_date,'9999-12-31') >= ?2`
    ).bind(id, start, end).first();
    if (clash) throw new HttpError(409, '이미 아픈 날로 표시된 기간과 겹쳐요');
    await db.prepare(`INSERT INTO baby_log.sick_periods VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      start_date=excluded.start_date, end_date=excluded.end_date, note=excluded.note`)
      .bind(id, start, end, str(body.note, '메모', 1000)).run();
  }
  if (kind === 'measures') {
    const day = date(body.date, '잰');
    if (day > new Date(Date.now() + 14 * 3600e3).toISOString().slice(0, 10)) throw bad('아직 오지 않은 날은 기록할 수 없어요');
    const num = (k, label, a, b) => (has(body[k]) ? number(body[k], label, a, b) : null);
    const v = [num('weight', '몸무게(kg)', 0.3, 60), num('height', '키(cm)', 20, 150), num('head', '머리둘레(cm)', 15, 70)];
    if (v.every((x) => x === null)) throw bad('몸무게, 키, 머리둘레 중 하나는 적어 주세요');
    await db.prepare(`INSERT INTO baby_log.measures (id,date,weight,height,head,note) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      date=excluded.date, weight=excluded.weight, height=excluded.height, head=excluded.head, note=excluded.note`)
      .bind(id, day, ...v, str(body.note, '메모', 1000)).run();
  }
  if (kind === 'stays') {
    if (!['hospital', 'care'].includes(body.kind)) throw bad('종류를 골라 주세요');
    const start = date(body.start_date, '시작'), end = has(body.end_date) ? date(body.end_date, '끝') : null;
    if (end && end < start) throw bad('끝난 날이 시작한 날보다 빨라요');
    const clash = await db.prepare(
      `SELECT 1 FROM baby_log.stays WHERE id<>?1 AND kind=?4 AND start_date <= COALESCE(?3,'9999-12-31') AND COALESCE(end_date,'9999-12-31') >= ?2`
    ).bind(id, start, end, body.kind).first();
    if (clash) throw new HttpError(409, `이미 적은 ${body.kind === 'care' ? '조리원' : '입원'} 기간과 겹쳐요`);
    await db.prepare(`INSERT INTO baby_log.stays (id,kind,start_date,end_date,place,note) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      kind=excluded.kind, start_date=excluded.start_date, end_date=excluded.end_date, place=excluded.place, note=excluded.note`)
      .bind(id, body.kind, start, end, str(body.place, '이름', 100), str(body.note, '메모', 1000)).run();
  }
  if (kind === 'vaccines') {
    await db.prepare(`INSERT INTO baby_log.vaccines (id,name,date,place,note,done) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, date=excluded.date, place=excluded.place, note=excluded.note, done=excluded.done`)
      .bind(id, str(body.name, '접종 이름', 100, true), date(body.date, '접종'), str(body.place, '병원', 100),
        str(body.note, '메모', 1000), body.done ? 1 : 0).run();
  }
}

/* ---------- 백업 불러오기 ---------- */
const PHOTO = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;
const UUID = /^[0-9a-f-]{36}$/;
const TABLES = { events: 'events', periods: 'sick_periods', vaccines: 'vaccines', stays: 'stays', measures: 'measures' };
// 없는 것만 더한다. 이미 있는 기록은 고치거나 지우지 않아서 여러 번 불러와도 안전하다.
async function importRows(db, user, { kind, rows }) {
  if (!Object.hasOwn(TABLES, kind) || !Array.isArray(rows) || rows.length > 300) throw bad('백업 파일을 확인해 주세요');
  const good = rows.filter((x) => x && typeof x === 'object' && UUID.test(x.id));
  const { results } = await db.prepare(`SELECT id FROM baby_log.${TABLES[kind]} WHERE id = ANY(?)`).bind(good.map((x) => x.id)).all();
  const had = new Set(results.map((x) => x.id)), fresh = good.filter((x) => !had.has(x.id));
  const out = { added: 0, same: good.length - fresh.length, failed: rows.length - good.length };
  if (kind !== 'events') {
    for (const x of fresh) try { await saveRow(db, kind, x.id, x); out.added++; } catch (e) { if (!(e instanceof HttpError)) throw e; out.failed++; }
    return out;
  }
  const ready = [];
  for (const x of fresh) try { ready.push({ ...cleanEvent(x), id: x.id, member: str(x.member, '이름', 20) || user.name }); } catch (e) { if (!(e instanceof HttpError)) throw e; out.failed++; }
  if (!ready.length) return out;
  await db.prepare('INSERT INTO baby_log.members (name) SELECT DISTINCT unnest(?::text[]) ON CONFLICT DO NOTHING').bind(ready.map((x) => x.member)).run();
  // 기록이 많아도 빠르게 한 번에 넣는다. 자는 중인 기록이 이미 있으면 그 하나만 건너뛴다.
  const { meta } = await db.prepare(`INSERT INTO baby_log.events (id, type, subtype, start_at, end_at, amount, title, note, detail, member_id, created_at)
    SELECT x.id, x.type, x.subtype, x.start_at, x.end_at, x.amount, x.title, x.note, x.detail, m.id, ? FROM ROWS FROM (jsonb_to_recordset(?::jsonb)
      AS (id text, type text, subtype text, start_at bigint, end_at bigint, amount float8, title text, note text, detail text, member text)) WITH ORDINALITY AS x
    JOIN baby_log.members m ON m.name = x.member ORDER BY x.ordinality ON CONFLICT DO NOTHING`).bind(Date.now(), JSON.stringify(ready)).run();
  out.added = meta.changes; out.failed += ready.length - meta.changes;
  return out;
}
// 아이 정보가 없으면 백업대로 만들고, 있으면 비어 있는 사진과 약 총량만 채운다.
async function importBaby(db, b) {
  if (!b || typeof b !== 'object') throw bad('백업 파일을 확인해 주세요');
  let limits = {};
  try { limits = JSON.parse(b.med_limits) || {}; } catch { /* 정한 양 없음 */ }
  const m = {}, photo = typeof b.photo === 'string' && b.photo.length < 200000 && PHOTO.test(b.photo) ? b.photo : null;
  for (const k of Object.keys(DRUGS)) if (has(limits[k])) m[k] = number(limits[k], '하루 총량(mg)', 1, 5000);
  const made = await db.prepare('INSERT INTO baby_log.baby (id,name,birth,due,feeding) VALUES (1,?,?,?,?) ON CONFLICT DO NOTHING')
    .bind(str(b.name, '아이 이름', 20, true), date(b.birth, '생일'), has(b.due) ? date(b.due, '출산 예정') : null, ['breast', 'mixed', 'formula'].includes(b.feeding) ? b.feeding : 'mixed').run();
  await db.prepare('UPDATE baby_log.baby SET photo_at=CASE WHEN photo IS NULL AND ?1::text IS NOT NULL THEN ?2::bigint ELSE photo_at END, photo=COALESCE(photo, ?1), med_limits=COALESCE(med_limits, ?3)')
    .bind(photo, Date.now(), Object.keys(m).length ? JSON.stringify(m) : null).run();
  return { made: !!made.meta.changes };
}

/* ---------- 수유 타이머 ---------- */
const getTimer = (db) => db.prepare('SELECT t.*, m.name AS member FROM baby_log.feed_timer t JOIN baby_log.members m ON m.id=t.member_id').first();
// 지금 구간까지 더한 [왼쪽, 오른쪽] 시간
function spent(t, now) {
  const run = t.since ? Math.max(0, now - t.since) : 0;
  return [t.left_ms + (t.side === 'r' ? 0 : run), t.right_ms + (t.side === 'r' ? run : 0)];
}
// 깜빡하고 늦게 켤 때 적는 시작 시간
function startedAt(v, now) {
  if (!Number.isInteger(v)) throw bad('시작 시간을 확인해 주세요');
  if (v > now + 5 * 60e3) throw bad('아직 오지 않은 시간은 기록할 수 없어요');
  if (now - v > DAY) throw bad('24시간이 넘었어요. 시작 시간을 확인해 주세요');
  return Math.min(v, now);
}
// 보관 모유. 화면이 20초마다 새로 고치므로, 기록이 바뀌었을 때만 전부 읽어 다시 센다.
const STASH_ROWS = `FROM baby_log.events WHERE type IN ('pump','stash') OR (type='feed' AND subtype='pumped')`;
const STASH_MARK = `SELECT COUNT(*) || ':' || COALESCE(SUM(hashtextextended(concat_ws('|', id, subtype, start_at, amount, detail), 0)), 0) AS mark ${STASH_ROWS}`;
let stashed = {};
async function getStash(db, mark) {
  if (stashed.mark !== mark) {
    const { results } = await db.prepare(`SELECT id, type, subtype, start_at, amount, detail ${STASH_ROWS}`).all();
    stashed = { mark, list: stash(results) };
  }
  return stashed.list;
}
async function startTimer(db, subtype, memberId, now, from = now) {
  if (!Object.hasOwn(SUBTYPES.feed, subtype)) throw bad('종류를 골라 주세요');
  const side = subtype.startsWith('breast') ? (subtype === 'breast_r' ? 'r' : 'l') : null;
  const r = await db.prepare('INSERT INTO baby_log.feed_timer (id, event_id, subtype, side, started_at, since, member_id) VALUES (1,?,?,?,?,?,?) ON CONFLICT DO NOTHING')
    .bind(crypto.randomUUID(), side ? 'breast' : subtype, side, from, from, memberId).run();
  if (!r.meta.changes) throw new HttpError(409, '이미 수유 시간을 재고 있어요');
}
// 방향을 바꾸거나(side) 멈추고 잇는다(run). 그사이 다른 가족이 바꿨으면 덮어쓰지 않는다.
async function moveTimer(db, t, now, { side = t.side, run = true }) {
  const [l, r] = spent(t, now);
  const res = await db.prepare('UPDATE baby_log.feed_timer SET side=?, since=?, left_ms=?, right_ms=? WHERE event_id=? AND since IS NOT DISTINCT FROM ? AND side IS NOT DISTINCT FROM ?')
    .bind(side, run ? now : null, l, r, t.event_id, t.since, t.side).run();
  if (!res.meta.changes) throw new HttpError(409, '다른 가족이 방금 타이머를 바꿨어요');
}
// 시작 시간을 고친다. 그만큼 먹은 시간도 늘거나 준다(지금 먹는 쪽부터).
async function shiftTimer(db, t, now, from) {
  const both = spent(t, now), i = t.side === 'r' ? 1 : 0;
  both[i] += t.started_at - from;
  if (both[i] < 0) { both[1 - i] = Math.max(0, both[1 - i] + both[i]); both[i] = 0; }
  const res = await db.prepare('UPDATE baby_log.feed_timer SET started_at=?, since=?, left_ms=?, right_ms=? WHERE event_id=? AND started_at=? AND since IS NOT DISTINCT FROM ? AND side IS NOT DISTINCT FROM ?')
    .bind(from, t.since ? now : null, both[0], both[1], t.event_id, t.started_at, t.since, t.side).run();
  if (!res.meta.changes) throw new HttpError(409, '다른 가족이 방금 타이머를 바꿨어요');
}
async function endTimer(db, t, now, { amount, minutes, note, detail } = {}) {
  const [l, r] = spent(t, now);
  const ms = has(minutes) ? Math.round(number(minutes, '먹은 시간', 0, 1440) * 60e3) : l + r;
  let subtype = t.subtype, sides = null;
  if (t.side) {
    // 잘못 눌러 잠깐 켜진 쪽(15초 미만)은 빼고 본다.
    const both = Math.min(l, r) >= 15e3;
    subtype = both ? 'breast' : r > l ? 'breast_r' : 'breast_l';
    if (both && !has(minutes)) sides = `왼쪽 ${minuteText(l)}, 오른쪽 ${minuteText(r)}`;
  }
  const e = cleanEvent({ type: 'feed', subtype, start_at: t.started_at, end_at: t.started_at + ms, amount: t.side ? null : amount, detail, note: [sides, note].filter(has).join(' · ') });
  const [saved] = await db.batch([
    db.prepare(`INSERT INTO baby_log.events (id, type, subtype, start_at, end_at, amount, title, note, detail, member_id, created_at)
      SELECT event_id, 'feed', ?::text, ?::bigint, ?::bigint, ?::float8, NULL, ?::text, ?::text, member_id, ?::bigint FROM baby_log.feed_timer WHERE event_id=? FOR UPDATE`)
      .bind(e.subtype, e.start_at, e.end_at, e.amount, e.note, e.detail, now, t.event_id),
    db.prepare('DELETE FROM baby_log.feed_timer WHERE event_id=?').bind(t.event_id),
  ]);
  if (!saved.meta.changes) throw new HttpError(409, '다른 가족이 이미 끝냈어요');
  return { ...e, id: t.event_id, ms };
}
const minuteText = (ms) => ago(ms).replace('방금', '1분 미만');

// 단축어 위젯용. 결과를 아이폰 알림에 그대로 띄울 수 있게 한 줄 글로 답한다.
async function quick(db, env, user, body) {
  const { action, value } = body;
  const now = Date.now();
  const clock = (t) => new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: env.TIME_ZONE }).format(t);
  const dayOf = (t) => dayIn(env.TIME_ZONE, t);
  const lastSupp = () => db.prepare(`SELECT title, start_at FROM baby_log.events WHERE type='supp' ORDER BY start_at DESC LIMIT 1`).first();
  if (action === 'supp_check') {
    const s = await lastSupp();
    return s && dayOf(s.start_at) === dayOf(now) ? `오늘 영양제를 먹였어요. ${s.title} (${clock(s.start_at)})` : '오늘 영양제를 아직 안 먹였어요';
  }
  if (action === 'status') {
    const { results } = await db.prepare(
      `SELECT DISTINCT ON (type) type, subtype, amount, end_at, title, start_at FROM baby_log.events
       WHERE type IN ('feed','diaper','sleep','temp','med') ORDER BY type, start_at DESC, created_at DESC`).all();
    const by = Object.fromEntries(results.map((r) => [r.type, r]));
    const suffix = (t) => (now - t < 60e3 ? '방금' : `${ago(now - t)} 전`);
    const lines = [], timer = await getTimer(db);
    if (timer) { const [l, r] = spent(timer, now); lines.push(`먹는 중 ${minuteText(l + r)}${timer.since ? '' : ' (멈춤)'}`); }
    if (by.feed) lines.push(`수유 ${suffix(by.feed.start_at)}`);
    if (by.diaper) lines.push(`기저귀 ${suffix(by.diaper.start_at)}`);
    if (by.sleep) lines.push(by.sleep.end_at ? `깬 지 ${ago(now - by.sleep.end_at)}` : `자는 중 ${ago(now - by.sleep.start_at)}`);
    if (by.temp && now - by.temp.start_at < DAY) lines.push(`체온 ${by.temp.amount.toFixed(1)}° (${suffix(by.temp.start_at)})`);
    if (by.med && now - by.med.start_at < DAY) lines.push(`약 ${by.med.title} (${suffix(by.med.start_at)})`);
    const remind = await db.prepare('SELECT supp_remind FROM baby_log.baby').first(), supp = await lastSupp();
    if (remind?.supp_remind && !(supp && dayOf(supp.start_at) === dayOf(now))) lines.push('영양제 아직 안 먹였어요');
    return lines.join('\n') || '아직 기록이 없어요';
  }

  if (action === 'timer_l' || action === 'timer_r' || action === 'timer_bottle') {
    const t = await getTimer(db), side = { timer_l: 'l', timer_r: 'r' }[action] || null, name = { l: '왼쪽', r: '오른쪽' }[side] || '젖병';
    if (!t) {
      const { feeding } = (await db.prepare('SELECT feeding FROM baby_log.baby').first()) || {};
      await startTimer(db, side ? `breast_${side}` : feeding === 'breast' ? 'pumped' : 'formula', user.member_id, now);
      return `${name} 수유 시작 (${clock(now)})`;
    }
    if (!side !== !t.side) return '다른 수유 시간을 재고 있어요. 먼저 끝내 주세요';
    if (t.side === side && t.since) return `이미 ${name} 재는 중이에요`;
    await moveTimer(db, t, now, { side });
    return t.side === side ? `${name} 다시 시작했어요` : `${name}으로 바꿨어요`;
  }
  if (action === 'timer_end') {
    const t = await getTimer(db);
    if (!t) return '재고 있는 수유가 없어요';
    const e = await endTimer(db, t, now, { amount: value });
    return `${SUBTYPES.feed[e.subtype]}${e.amount ? ` ${e.amount}${e.subtype === 'solid' ? 'g' : 'ml'}` : ''} ${minuteText(e.ms)} 기록 완료`;
  }

  // 위젯 버튼을 잘못 눌렀을 때. 그 버튼이 방금 만든 기록 하나만, 10분 안에 되돌린다.
  if (action === 'undo') {
    const [, woke, id] = String(value ?? '').match(/^(woke:)?([0-9a-f-]{36})$/) || [], since = now - 10 * 60e3;
    if (!id) throw bad('취소할 수 없는 기록이에요');
    const open = woke && await db.prepare(`SELECT 1 FROM baby_log.events WHERE type='sleep' AND end_at IS NULL`).first();
    if (open) return '다시 잠든 기록이 있어 취소하지 않았어요';
    const done = woke
      ? await db.prepare(`UPDATE baby_log.events SET end_at=NULL WHERE id=? AND type='sleep' AND end_at > ?`).bind(id, since).run()
      : await db.prepare('DELETE FROM baby_log.events WHERE id=? AND member_id=? AND created_at > ?').bind(id, user.member_id, since).run();
    return done.meta.changes ? '방금 기록을 취소했어요' : '이미 지워진 기록이에요';
  }

  const map = {
    breast: ['feed', 'breast'], breast_l: ['feed', 'breast_l'], breast_r: ['feed', 'breast_r'],
    formula: ['feed', 'formula'], pumped: ['feed', 'pumped'], solid: ['feed', 'solid'],
    pump: ['pump', 'pump'], pump_l: ['pump', 'pump_l'], pump_r: ['pump', 'pump_r'],
    pee: ['diaper', 'pee'], poo: ['diaper', 'poo'], both: ['diaper', 'both'],
    sleep: ['sleep'], sleep_start: ['sleep'], sleep_end: ['sleep'], temp: ['temp'], med: ['med'], note: ['note'],
    supp: ['supp'], bath: ['bath'], tummy: ['tummy'],
  };
  if (!Object.hasOwn(map, action)) throw bad('알 수 없는 동작이에요. 단축어의 action 값을 확인해 주세요');
  const [type, subtype] = map[action];

  if (type === 'sleep') {
    const open = await db.prepare(`SELECT id, start_at FROM baby_log.events WHERE type='sleep' AND end_at IS NULL`).first();
    if (action === 'sleep_start' && open) return `이미 자는 중이에요 (${clock(open.start_at)}부터)`;
    if (action === 'sleep_end' && !open) return '이미 깬 것으로 기록되어 있어요';
    if (open) {
      if (action === 'sleep' && now - open.start_at < 20e3) return '방금 잠든 것으로 기록했어요';
      await db.prepare('UPDATE baby_log.events SET end_at=? WHERE id=? AND end_at IS NULL').bind(now, open.id).run();
      body.made = `woke:${open.id}`;
      return `일어났어요. ${minuteText(now - open.start_at)} 잤어요`;
    }
    const last = await db.prepare(`SELECT MAX(end_at) AS t FROM baby_log.events WHERE type='sleep'`).first();
    if (action === 'sleep' && last?.t && now >= last.t && now - last.t < 20e3) return '방금 일어난 것으로 기록했어요';
  }

  const isText = type === 'med' || type === 'note';
  // 터미타임에 분을 넣으면 지금 막 끝난 것으로 본다.
  const spentMs = type === 'tummy' && has(value) ? number(value, '시간(분)', 0, 180) * 60e3 : 0;
  const e = cleanEvent({
    type, subtype, start_at: now - Math.round(spentMs), end_at: spentMs ? now : null,
    amount: isText ? null : value,
    title: type === 'med' ? value : type === 'supp' ? (has(value) ? value : (await lastSupp())?.title || '비타민D') : null,
    note: type === 'note' ? value : null,
  });
  // 위젯을 두 번 누른 경우. 내용까지 같을 때만 막는다.
  const dup = await db.prepare(
    `SELECT 1 FROM baby_log.events WHERE type=? AND subtype IS NOT DISTINCT FROM ? AND amount IS NOT DISTINCT FROM ? AND title IS NOT DISTINCT FROM ? AND note IS NOT DISTINCT FROM ? AND created_at > ? AND start_at > ?`
  ).bind(e.type, e.subtype, e.amount, e.title, e.note, now - 20e3, now - 20e3).first();
  if (dup) return '방금 같은 기록을 남겼어요';
  body.made = crypto.randomUUID(); // 위젯에서 취소할 때 쓸 번호
  await saveEvent(db, body.made, e, user.member_id);
  // 링크로 기록하면 시리가 읽기 좋은 말로 답한다: 하늘 쉬 쌌어를 기록했어요
  if (body.say) {
    const { name } = (await db.prepare('SELECT name FROM baby_log.baby').first()) || { name: '아기' };
    const ate = e.amount ? ` ${e.amount}${subtype === 'solid' ? 'g' : 'ml'}` : '';
    const said = {
      pee: '쉬 쌌어', poo: '똥 쌌어', both: '쉬랑 똥 쌌어', breast: '밥 먹었어', breast_l: '왼쪽 밥 먹었어', breast_r: '오른쪽 밥 먹었어',
      formula: `분유${ate} 먹었어`, pumped: `유축 모유${ate} 먹었어`, solid: `이유식${ate} 먹었어`, sleep: '잠들었어', sleep_start: '잠들었어', supp: `${e.title} 먹었어`, bath: '목욕했어', tummy: '터미타임 했어',
    }[action];
    if (said) return `${name} ${said}를 기록했어요`;
  }
  const label = {
    feed: () => SUBTYPES.feed[subtype] + (e.amount ? ` ${e.amount}${subtype === 'solid' ? 'g' : 'ml'}` : ''),
    pump: () => `${SUBTYPES.pump[subtype]} ${e.amount}ml`, diaper: () => SUBTYPES.diaper[subtype],
    sleep: () => '잠들었어요', temp: () => `체온 ${e.amount.toFixed(1)}°`, med: () => `약 ${e.title}`, note: () => '메모',
    supp: () => `영양제 ${e.title}`, bath: () => '목욕', tummy: () => `터미타임${spentMs ? ` ${minuteText(spentMs)}` : ''}`,
  }[type]();
  return `${label} 기록 완료 (${clock(now)})`;
}

const dayIn = (timeZone, t) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(t);
// 로그인이 기본이다. 연습할 때만 OPEN_ACCESS=yes로 로그인 없이 연다.
const isOpen = (env) => env.OPEN_ACCESS === 'yes' && !env.SETUP_CODE;
const MIN_CODE = 12;
function checkSetup(env) {
  if (isOpen(env)) return;
  const how = 'Vercel의 Settings → Environment Variables에서 SETUP_CODE를 넣고 Redeploy 해 주세요';
  if (!env.SETUP_CODE) throw new HttpError(503, `설정 코드가 아직 없어요. ${how}`);
  if (env.SETUP_CODE.length < MIN_CODE) throw new HttpError(503, `설정 코드가 너무 짧아요. ${MIN_CODE}자 이상으로 바꿔 주세요. ${how}`);
}
async function guest(db) {
  const find = () => db.prepare(`SELECT id FROM baby_log.members WHERE name='가족'`).first();
  let m = await find();
  if (!m) { await db.prepare(`INSERT INTO baby_log.members (name) VALUES ('가족') ON CONFLICT DO NOTHING`).run(); m = await find(); }
  return { member_id: m.id, name: '가족', kind: 'guest' };
}

// 단축어에 주소 하나만 붙여 넣어 쓰는 링크: /api/w/<위젯 키>/<동작>
const LINK = /^\/w\/([0-9a-f]{64})\/([a-z_]{1,20})$/;
const VIEW = /^\/v\/([0-9a-f]{64})(\/photo)?$/;
async function auth(req, db, linkKey, kind = 'widget') {
  const bearer = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const token = linkKey || bearer || req.headers.get('cookie')?.match(/(?:^|;\s*)s=([0-9a-f]{64})/)?.[1];
  if (!token) return null;
  const row = await db.prepare(
    'SELECT t.id, t.kind, t.member_id, m.name FROM baby_log.tokens t JOIN baby_log.members m ON m.id=t.member_id WHERE t.hash=?'
  ).bind(await sha256(token)).first();
  // 쿠키는 웹, Bearer는 위젯 전용. 보기 전용 키(view)는 /v 주소에서만 통한다.
  return row && row.kind === (linkKey || bearer ? kind : 'web') ? { ...row, token } : null;
}

async function join(req, env, db, body) {
  const ip = req.headers.get('x-real-ip') || 'local';
  const since = Date.now() - 15 * 60e3;
  await db.prepare('DELETE FROM baby_log.join_fails WHERE at < ?').bind(since).run();
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM baby_log.join_fails WHERE ip=?').bind(ip).first();
  if (n >= 10) throw new HttpError(429, '여러 번 틀렸어요. 15분 뒤에 다시 해 주세요');
  const name = str(body.name, '이름', 20, true);
  const code = str(body.code, '코드', 200, true);
  if (!env.SETUP_CODE) throw new HttpError(403, '로그인이 꺼져 있어요');
  let ok = (await sha256(code)) === (await sha256(env.SETUP_CODE));
  if (!ok) {
    const hash = await sha256(code.toUpperCase().replace(/[\s-]/g, ''));
    ok = !!(await db.prepare('DELETE FROM baby_log.invites WHERE hash=? AND expires_at>? RETURNING hash').bind(hash, Date.now()).first());
  }
  if (!ok) {
    await db.prepare('INSERT INTO baby_log.join_fails VALUES (?,?)').bind(ip, Date.now()).run();
    throw new HttpError(403, '코드가 맞지 않거나 만료됐어요');
  }
  await db.prepare('INSERT INTO baby_log.members (name) VALUES (?) ON CONFLICT DO NOTHING').bind(name).run();
  const m = await db.prepare('SELECT id FROM baby_log.members WHERE name=?').bind(name).first();
  const token = await issue(db, m.id, 'web');
  return json({ ok: true }, 200, { 'set-cookie': cookie(token) });
}
async function issue(db, memberId, kind) {
  const token = randomToken();
  await db.prepare('INSERT INTO baby_log.tokens (hash, member_id, kind, created_at) VALUES (?,?,?,?)')
    .bind(await sha256(token), memberId, kind, Date.now()).run();
  return token;
}

const EVENT_RANGE = `e.start_at < ?2 AND (e.start_at >= ?1 OR (e.type='sleep' AND (e.end_at IS NULL OR e.end_at > ?1)))`;

async function photo(db) {
  const row = await db.prepare('SELECT photo FROM baby_log.baby').first();
  if (!row?.photo) throw new HttpError(404, '사진이 없어요');
  // 사진이 바뀌면 주소의 v가 바뀐다.
  return new Response(Buffer.from(row.photo, 'base64'), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable' } });
}
/* ---------- 홈 화면 위젯에 보여줄 내용 ---------- */
// 메모 내용, 약 이름, 적은 사람은 홈 화면에 나오지 않게 보내지 않는다.
async function board(db, env) {
  const now = Date.now(), tz = env.TIME_ZONE, day = dayIn(tz, now);
  const clock = (t) => new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(t);
  const minutes = (t) => { const [h, m] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(t).split(':'); return h * 60 + Number(m); };
  const from = Math.floor(now / 60e3) * 60e3 - minutes(now) * 60e3;
  const [baby, list, last, timer, milk, can] = await db.batch([
    db.prepare('SELECT name, birth, photo_at FROM baby_log.baby'),
    db.prepare(`SELECT e.type, e.subtype, e.start_at, e.end_at, e.amount, e.detail FROM baby_log.events e WHERE ${EVENT_RANGE} ORDER BY e.start_at, e.created_at`).bind(from, now + 5 * 60e3),
    db.prepare(`SELECT DISTINCT ON (type) type, subtype, start_at, end_at, amount FROM baby_log.events WHERE type IN ('feed','diaper','sleep') ORDER BY type, start_at DESC, created_at DESC`),
    db.prepare('SELECT 1 FROM baby_log.feed_timer'),
    db.prepare(STASH_MARK),
    db.prepare(`SELECT amount FROM baby_log.events WHERE type='feed' AND subtype='formula' AND amount IS NOT NULL ORDER BY start_at DESC LIMIT 1`),
  ]);
  const b = baby.results[0], events = list.results, of = (type, sub) => events.filter((e) => e.type === type && (!sub || e.subtype === sub));
  const sum = (l) => l.reduce((n, e) => n + (e.amount || 0), 0), dur = (ms) => minuteText(Math.max(0, ms));
  const nap = (e) => { const m = minutes((e.start_at + (e.end_at ?? now)) / 2); return m >= 480 && m < 1140; };
  const row = (e) => {
    const took = e.end_at ? dur(e.end_at - e.start_at) : '', amount = e.amount ? `${e.amount}${e.subtype === 'solid' ? 'g' : 'ml'}` : '';
    let main = { temp: '체온', med: '약', visit: '병원', note: '메모', supp: '영양제', bath: '목욕', tummy: '터미타임', first: '처음 한 순간' }[e.type] || SUBTYPES[e.type]?.[e.subtype], sub = took;
    if (e.type === 'feed') { main = main.replace(/\((.+)\)/, ' $1'); sub = [took, amount].filter(Boolean).join(' · '); }
    if (e.type === 'pump') { main = main.replace(/\((.+)\)/, ' $1'); sub = `${amount}${{ freezer: ' · 냉동', none: '' }[(JSON.parse(e.detail || '{}')).store] ?? ' · 냉장'}`; }
    if (e.type === 'stash') sub = amount;
    if (e.type === 'temp') sub = `${e.amount.toFixed(1)}°`;
    if (e.type === 'sleep') { main = nap(e) ? '낮잠' : '밤잠'; sub = e.end_at ? took : '자는 중'; }
    return { kind: e.type === 'sleep' && nap(e) ? 'nap' : e.type === 'stash' ? 'pump' : e.type, time: clock(e.start_at), main, sub };
  };
  const diff = b ? Math.round((Date.parse(day) - Date.parse(b.birth)) / DAY) : 0, label = !b ? '' : diff < 0 ? `D-${-diff}` : `D+${diff + 1}`;
  const slept = of('sleep').reduce((n, e) => n + Math.max(0, Math.min(e.end_at ?? now, now) - Math.max(e.start_at, from)), 0);
  const chips = [b && ['', label], ['수유', `${of('feed').length}번`], sum(of('feed', 'formula')) && ['분유', `${sum(of('feed', 'formula'))}ml`], sum(of('feed', 'pumped')) && ['유축 모유', `${sum(of('feed', 'pumped'))}ml`], ['수면', slept ? dur(slept) : '0분'], ['기저귀', `${of('diaper').length}번`]].filter(Boolean);
  const { feed: f, diaper, sleep } = Object.fromEntries(last.results.map((e) => [e.type, e])), r = f && row(f), left = (await getStash(db, milk.results[0].mark)).reduce((n, x) => n + x.ml, 0);
  const [, m, d] = day.split('-').map(Number);
  return { name: b?.name || '', day: label, date: `${m}월 ${d}일`, time: clock(now), photo_at: b?.photo_at ?? null, chips, rows: events.slice(-7).map(row),
    feed: f ? { at: f.start_at, text: [r.main, r.sub].filter(Boolean).join(' '), when: `${r.time}, ${r.main.replace(/^모유 (?=.)/, '')}` } : null, diaper: diaper ? { at: diaper.start_at, when: `${clock(diaper.start_at)}, ${row(diaper).main}` } : null,
    sleep: sleep ? { at: sleep.end_at ?? sleep.start_at, when: `${clock(sleep.end_at ?? sleep.start_at)}부터` } : null, formula: can.results[0]?.amount ?? null, age: !b ? '' : diff < 0 ? `예정일 ${label}` : `생후 ${diff + 1}일`, feeding: !!timer.results.length, sleeping: !!sleep && !sleep.end_at, stash: Math.round(left * 10) / 10 };
}

async function api(req, env) {
  const db = env.DB;
  const url = new URL(req.url);
  const path = url.pathname.slice(4);
  const write = req.method !== 'GET';
  let body = {};
  if (write) {
    const origin = req.headers.get('origin');
    if (origin && origin.replace(/^https?:\/\//, '') !== (req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host)) throw new HttpError(403, '허용되지 않은 요청이에요');
    const raw = await req.text();
    if (raw.length > ({ '/photo': 200000, '/import': 800000 }[path] || 20000)) throw new HttpError(413, '내용이 너무 길어요');
    try { body = raw ? JSON.parse(raw) : {}; } catch { throw bad('요청 형식이 잘못됐어요'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('요청 형식이 잘못됐어요');
  }
  const route = `${req.method} ${path}`;
  if (route === 'POST /join') return join(req, env, db, body);

  const link = req.method === 'GET' && path.match(LINK);
  if (link) {
    // 브라우저로 열거나 다른 사이트가 불러온 것은 기록하지 않는다. 단축어는 이 헤더를 보내지 않는다.
    if (/^(navigate|no-cors)$/.test(req.headers.get('sec-fetch-mode') || '')) return text('단축어 앱에 붙여 넣는 링크예요. 여기서는 기록되지 않아요.');
    const owner = await auth(req, db, link[1]);
    if (!owner) throw new HttpError(401, '끊긴 링크예요. 앱에서 새로 만들어 주세요');
    return text(await quick(db, env, owner, { action: link[2], value: url.searchParams.get('value') ?? undefined, say: true }));
  }

  const view = req.method === 'GET' && path.match(VIEW);
  if (view) {
    if (!await auth(req, db, view[1], 'view')) throw new HttpError(401, '끊긴 위젯이에요');
    return view[2] ? photo(db) : json(await board(db, env));
  }

  const user = (await auth(req, db)) || (isOpen(env) ? await guest(db) : null);
  if (!user) throw new HttpError(401, '로그인이 필요해요');
  if (route === 'POST /quick') {
    delete body.made;
    const res = text(await quick(db, env, user, body));
    if (body.made) res.headers.set('x-made', body.made);
    return res;
  }
  if (user.kind === 'widget') throw new HttpError(403, '위젯 키로는 쓸 수 없는 기능이에요');

  // 로그인이 꺼진 동안 만든 초대 코드나 키가, 나중에 로그인을 켠 뒤에도 통하는 일을 막는다.
  if (user.kind === 'guest' && /^\/(invite|widget-token|devices)(\/|$)/.test(path)) throw new HttpError(403, '로그인을 켠 뒤에 쓸 수 있어요');

  if (route === 'GET /state') {
    const from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to'));
    const today = date(url.searchParams.get('today'), '오늘');
    if (!(from > 0 && to > from && to - from < 3 * DAY)) throw bad('날짜를 확인해 주세요');
    const [baby, events, latest, sick, vaccines, fever, timer, milk] = await db.batch([
      db.prepare(`SELECT name, birth, feeding, due, supp_remind, med_limits, backup_date, backup_folder, photo_at, (SELECT MIN(start_at) FROM baby_log.events) AS first_at, w.weight, w.date AS weight_date FROM baby_log.baby
        LEFT JOIN (SELECT weight, date FROM baby_log.measures WHERE weight IS NOT NULL ORDER BY date DESC LIMIT 1) w ON true`),
      db.prepare(`SELECT ${COLS} ${FROM} WHERE ${EVENT_RANGE} ORDER BY e.start_at DESC, e.created_at DESC`).bind(from, to),
      db.prepare(`SELECT ${COLS} ${FROM} WHERE e.id IN (
        SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY type ORDER BY start_at DESC, created_at DESC) AS nth FROM baby_log.events) r WHERE nth=1)`),
      db.prepare('SELECT * FROM baby_log.sick_periods WHERE end_date IS NULL'),
      db.prepare('SELECT * FROM baby_log.vaccines WHERE done=0 ORDER BY date LIMIT 1'),
      db.prepare(`SELECT ${COLS} ${FROM} WHERE e.type IN ('temp','med') AND e.start_at > ? ORDER BY e.start_at`).bind(Date.now() - 2 * DAY),
      db.prepare('SELECT t.*, m.name AS member FROM baby_log.feed_timer t JOIN baby_log.members m ON m.id=t.member_id'),
      db.prepare(STASH_MARK),
    ]);
    return json({
      me: user.name, open: isOpen(env), guest: user.kind === 'guest', today, now: Date.now(), timer: timer.results[0] || null, baby: baby.results[0] || null, events: events.results,
      latest: Object.fromEntries(latest.results.map((e) => [e.type, e])),
      sick: sick.results[0] || null, vaccine: vaccines.results[0] || null, fever: fever.results,
      stash: await getStash(db, milk.results[0].mark),
    }, 200, user.token ? { 'set-cookie': cookie(user.token) } : {});
  }
  if (route === 'GET /stats') {
    const from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to'));
    if (!(from > 0 && to > from && to - from < 65 * DAY)) throw bad('날짜를 확인해 주세요');
    const { results } = await db.prepare(`SELECT e.id, e.type, e.subtype, e.start_at, e.end_at, e.amount FROM baby_log.events e
      WHERE e.type IN ('feed','pump','sleep','diaper') AND ${EVENT_RANGE} ORDER BY e.start_at`).bind(from, to).all();
    return json(results);
  }
  if (route === 'GET /calendar') {
    const p = url.searchParams;
    const a = date(p.get('start'), '시작'), b = date(p.get('end'), '끝');
    const from = Number(p.get('from')), to = Number(p.get('to'));
    if (!(from > 0 && to > from && to - from < 50 * DAY)) throw bad('날짜를 확인해 주세요');
    const [periods, vaccines, events, stays, measures] = await db.batch([
      db.prepare('SELECT * FROM baby_log.sick_periods WHERE start_date <= ?2 AND (end_date IS NULL OR end_date >= ?1) ORDER BY start_date').bind(a, b),
      db.prepare('SELECT * FROM baby_log.vaccines WHERE date BETWEEN ? AND ? ORDER BY date').bind(a, b),
      db.prepare(`SELECT ${COLS} ${FROM} WHERE e.type IN ('temp','med','visit','first') AND e.start_at >= ? AND e.start_at < ? ORDER BY e.start_at`).bind(from, to),
      db.prepare('SELECT * FROM baby_log.stays WHERE start_date <= ?2 AND (end_date IS NULL OR end_date >= ?1) ORDER BY start_date').bind(a, b),
      db.prepare('SELECT * FROM baby_log.measures WHERE date BETWEEN ? AND ? ORDER BY date').bind(a, b),
    ]);
    return json({ measures: measures.results, stays: stays.results, periods: periods.results, vaccines: vaccines.results, events: events.results });
  }
  if (route === 'PUT /baby') {
    await db.prepare(`INSERT INTO baby_log.baby (id,name,birth,due) VALUES (1,?,?,?) ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, birth=excluded.birth, due=excluded.due`)
      .bind(str(body.name, '아이 이름', 20, true), date(body.birth, '생일'), has(body.due) ? date(body.due, '출산 예정') : null).run();
    return json({ ok: true });
  }

  // 사진은 브라우저에서 작은 정사각형 JPEG로 줄여 보낸 것만 받는다. null이면 지운다.
  if (route === 'PUT /photo') {
    const photo = body.photo ?? null;
    if (photo !== null && !(typeof photo === 'string' && PHOTO.test(photo))) throw bad('사진 파일을 확인해 주세요');
    const done = await db.prepare('UPDATE baby_log.baby SET photo=?, photo_at=?').bind(photo, photo && Date.now()).run();
    if (!done.meta.changes) throw bad('아이 정보를 먼저 적어 주세요');
    return json({ ok: true });
  }
  if (route === 'GET /photo') return photo(db);

  if (route === 'PUT /settings') {
    if (body.supp_remind !== undefined) await db.prepare('UPDATE baby_log.baby SET supp_remind=?').bind(body.supp_remind ? 1 : 0).run();
    if (body.backup_folder !== undefined) await db.prepare('UPDATE baby_log.baby SET backup_folder=?').bind(str(body.backup_folder, '저장 폴더', 100) || null).run();
    if (body.backup_done) await db.prepare('UPDATE baby_log.baby SET backup_date=?').bind(dayIn(env.TIME_ZONE, Date.now())).run();
    if (body.med_limits !== undefined) {
      const m = {};
      for (const k of Object.keys(DRUGS)) if (has(body.med_limits?.[k])) m[k] = number(body.med_limits[k], '하루 총량(mg)', 1, 5000);
      await db.prepare('UPDATE baby_log.baby SET med_limits=?').bind(Object.keys(m).length ? JSON.stringify(m) : null).run();
    }
    return json({ ok: true });
  }
  // 전체 내려받기. 한 번에 보낼 수 있는 크기에 한도가 있어 기록은 나눠서 보낸다. 로그인 정보는 넣지 않는다.
  if (route === 'GET /export') {
    const after = Number(url.searchParams.get('after')) || 0, limit = 4000;
    const { results } = await db.prepare(`SELECT e.n, ${COLS} ${FROM} WHERE e.n > ? ORDER BY e.n LIMIT ?`).bind(after, limit).all();
    const next = results.length === limit ? results.at(-1).n : null;
    if (after) return json({ events: results, next });
    const [baby, measures, vaccines, periods, stays] = await db.batch(['SELECT name, birth, due, feeding, med_limits, photo FROM baby_log.baby', 'SELECT * FROM baby_log.measures ORDER BY date', 'SELECT * FROM baby_log.vaccines ORDER BY date', 'SELECT * FROM baby_log.sick_periods ORDER BY start_date', 'SELECT * FROM baby_log.stays ORDER BY start_date'].map((q) => db.prepare(q)));
    return json({ baby: baby.results[0] || null, measures: measures.results, vaccines: vaccines.results, sick_periods: periods.results, stays: stays.results, events: results, next });
  }
  if (route === 'POST /import') return json(body.kind === 'baby' ? await importBaby(db, body.baby) : await importRows(db, user, body));
  // 모아보기: 성장 기록, 처음 한 순간, 먹어 본 재료
  if (route === 'GET /growth') {
    const [measures, firsts, solids] = await db.batch([
      db.prepare('SELECT * FROM baby_log.measures ORDER BY date'),
      db.prepare(`SELECT ${COLS} ${FROM} WHERE e.type='first' ORDER BY e.start_at DESC`),
      db.prepare(`SELECT ${COLS} ${FROM} WHERE e.type='feed' AND e.subtype='solid' AND e.detail IS NOT NULL ORDER BY e.start_at, e.created_at`),
    ]);
    return json({ measures: measures.results, firsts: firsts.results, solids: solids.results });
  }
  if (route === 'PUT /feeding') {
    if (!['breast', 'mixed', 'formula'].includes(body.feeding)) throw bad('수유 방식을 골라 주세요');
    await db.prepare('UPDATE baby_log.baby SET feeding=?').bind(body.feeding).run();
    return json({ ok: true });
  }

  const item = path.match(/^\/(events|periods|vaccines|stays|measures)\/([0-9a-f-]{36})$/);
  if (item && req.method === 'DELETE') {
    await db.prepare(`DELETE FROM baby_log.${TABLES[item[1]]} WHERE id=?`).bind(item[2]).run();
    return json({ ok: true });
  }
  if (item && req.method === 'PUT') {
    const id = item[2];
    if (item[1] === 'events') await saveEvent(db, id, cleanEvent(body), user.member_id);
    else await saveRow(db, item[1], id, body);
    return json({ ok: true });
  }

  if (route === 'POST /timer') {
    const now = Date.now();
    if (body.action === 'start') { await startTimer(db, body.subtype, user.member_id, now, has(body.started_at) ? startedAt(body.started_at, now) : now); return json({ ok: true }); }
    const t = await getTimer(db);
    // id를 함께 받아서, 오래된 화면에서 누른 버튼이 새 타이머를 건드리지 않게 한다.
    if (!t || t.event_id !== body.id) throw new HttpError(409, '다른 가족이 이미 끝냈어요');
    if (body.action === 'end') return json(await endTimer(db, t, now, body));
    if (body.action === 'cancel') await db.prepare('DELETE FROM baby_log.feed_timer WHERE event_id=?').bind(t.event_id).run();
    else if (body.action === 'shift') await shiftTimer(db, t, now, startedAt(body.started_at, now));
    else if (body.action === 'pause') { if (t.since) await moveTimer(db, t, now, { run: false }); }
    else if (body.action === 'resume') { if (!t.since) await moveTimer(db, t, now, {}); }
    else if (body.action === 'side' && t.side && ['l', 'r'].includes(body.side)) { if (t.side !== body.side || !t.since) await moveTimer(db, t, now, { side: body.side }); }
    else throw bad('알 수 없는 동작이에요');
    return json({ ok: true });
  }
  if (route === 'POST /invite') {
    const code = randomInvite();
    await db.batch([
      db.prepare('DELETE FROM baby_log.invites WHERE expires_at < ?').bind(Date.now()),
      db.prepare('INSERT INTO baby_log.invites VALUES (?,?)').bind(await sha256(code), Date.now() + DAY),
    ]);
    return json({ code: `${code.slice(0, 5)}-${code.slice(5)}` });
  }
  if (route === 'POST /widget-token') return json({ token: await issue(db, user.member_id, body.view ? 'view' : 'widget') });
  if (route === 'GET /devices') {
    const { results } = await db.prepare(
      'SELECT t.id, t.kind, t.created_at, m.name FROM baby_log.tokens t JOIN baby_log.members m ON m.id=t.member_id ORDER BY t.created_at DESC').all();
    return json(results.map((d) => ({ ...d, current: d.id === user.id })));
  }
  const dev = path.match(/^\/devices\/(\d+)$/);
  if (dev && req.method === 'DELETE') {
    await db.prepare('DELETE FROM baby_log.tokens WHERE id=?').bind(Number(dev[1])).run();
    return json({ ok: true });
  }
  throw new HttpError(404, '없는 주소예요');
}

// 주소나 비밀번호가 섞일 수 있는 원문은 보내지 않고 종류만 알린다.
export function errorKind(e) {
  const m = String(e?.message || ''), kinds = [['paused', /paused|project.*(not active|inactive)/i], ['tenant', /tenant or user not found|tenant.*not found/i], ['max-clients', /max ?clients|too many (clients|connections)|remaining connection slots/i], ['circuit', /circuit ?breaker|too many authentication/i], ['auth', /password authentication|SASL|SCRAM|authentication/i], ['ssl', /ssl|certificate/i], ['timeout', /time(d )?-?out/i], ['closed', /terminated|ECONNRESET|closed/i], ['read-only', /read-only/i], ['url', /invalid url/i]];
  return [kinds.find(([, re]) => re.test(m))?.[0], /^[A-Z0-9_]{2,30}$/.test(e?.code || '') && e.code].filter(Boolean).join(' ') || 'unknown';
}

export async function handle(req, vars) {
  const { pathname } = new URL(req.url);
  if (!pathname.startsWith('/api/')) return text('없는 페이지예요', 404);
  try {
    const env = { SETUP_CODE: vars.SETUP_CODE?.trim(), OPEN_ACCESS: vars.OPEN_ACCESS?.trim(), TIME_ZONE: vars.TIME_ZONE || 'Asia/Seoul' };
    checkSetup(env);
    const db = await openDb(vars);
    if (!db) throw new HttpError(503, '데이터베이스가 아직 연결되지 않았어요. README의 “잘 안 될 때”를 확인해 주세요');
    return await api(req, { ...env, DB: db });
  } catch (e) {
    const known = e instanceof HttpError;
    if (!known) console.error(e);
    const message = known ? e.message : `서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요 (${errorKind(e)}${/^tenant/.test(errorKind(e)) ? ` ${targets(vars).join(' ')}` : /^url/.test(errorKind(e)) ? ` ${shape(vars.POSTGRES_URL || '')}` : ''})`;
    return pathname === '/api/quick' || pathname.startsWith('/api/w/') ? text(message, known ? e.status : 500) : json({ error: message }, known ? e.status : 500);
  }
}
