// 실제 앱의 입력 검사 규칙 (src/index.js에서 가져옴)
import { DRUGS } from './meds.js';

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

const UUID = /^[0-9a-f-]{36}$/;
function spent(t, now) {
  const run = t.since ? Math.max(0, now - t.since) : 0;
  return [t.left_ms + (t.side === 'r' ? 0 : run), t.right_ms + (t.side === 'r' ? run : 0)];
}
function startedAt(v, now) {
  if (!Number.isInteger(v)) throw bad('시작 시간을 확인해 주세요');
  if (v > now + 5 * 60e3) throw bad('아직 오지 않은 시간은 기록할 수 없어요');
  if (now - v > DAY) throw bad('24시간이 넘었어요. 시작 시간을 확인해 주세요');
  return Math.min(v, now);
}

export { DRUGS, HttpError, bad, cleanEvent, has, number, str, date, spent, startedAt };
