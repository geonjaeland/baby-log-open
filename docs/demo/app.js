import './demo.js';
import { summarize, tips, ageMonths, isNap, report, bedtimes, MIN_REPORT_DAYS } from './stats.js';
import { growthDays, stage } from './growth.js';
import { HOUR, DRUGS, FAMILY, doseRange, dayMax, status, check, mlOf } from './meds.js';

const $ = (s) => document.querySelector(s);
// 직접 넣은 그림이 들어갈 자리를 나타내는 글자. h()와 sticker()가 그림으로 바꾼다.
const CAN = '\uE000', PUMPER = '\uE001', TUMMY = '\uE002', BOTH = '\uE003';
const PICTURES = { [CAN]: './formula.png', [PUMPER]: './pump.png', [TUMMY]: './tummy.png', [BOTH]: './both.svg' };
const FEED = { breast_l: ['🍼', '모유 왼쪽'], breast_r: ['🍼', '모유 오른쪽'], breast: ['🍼', '모유 양쪽'], formula: [CAN, '분유'], pumped: [PUMPER, '유축 모유'], solid: ['🥣', '이유식'] };
const PUMP = { pump_l: [PUMPER, '왼쪽'], pump_r: [PUMPER, '오른쪽'], pump: [PUMPER, '양쪽'] };
const STASH = { move: ['🧊', '옮김'], discard: ['🗑️', '버림'] };
const PLACE = { fridge: ['🥛', '냉장'], freezer: ['🧊', '냉동'] };
// 이유식은 g, 나머지는 ml
const unit = (subtype) => (subtype === 'solid' ? 'g' : 'ml');
const lastAmount = (subtype) => { const f = S.latest.feed; return f?.amount && unit(f.subtype) === unit(subtype) ? f.amount : null; };
const MODES = { breast: ['🍼', '모유수유'], mixed: ['🍼', '혼합수유'], formula: [CAN, '분유수유'] };
const FEED_BY_MODE = { breast: ['breast_l', 'breast_r', 'breast', 'pumped', 'solid'], mixed: Object.keys(FEED), formula: ['formula', 'solid'] };
const DIAPER = { pee: ['💧', '소변'], poo: ['💩', '대변'], both: [BOTH, '둘 다'] };
const KIND = { feed: ['🍼', '수유'], pump: [PUMPER, '유축'], stash: ['🥛', '보관 모유'], sleep: ['😴', '수면'], diaper: ['💩', '기저귀'], note: ['📝', '메모'], temp: ['🌡️', '체온'], med: ['💊', '약'], visit: ['🏥', '병원'], supp: ['☀️', '영양제'], bath: ['🛁', '목욕'], tummy: [TUMMY, '터미타임'], first: ['✨', '처음 한 순간'] };
const COLOR = { yellow: '🟡 노란색', brown: '🟤 갈색', green: '🟢 초록색', red: '🔴 빨간색', black: '⚫️ 검은색', white: '⚪️ 흰색·회색' };
const TEXTURE = { loose: '묽어요', watery: '물 같아요', hard: '딱딱해요', mucus: '점액이 있어요' };
const REACTION = { hives: '두드러기·발진', swelling: '붓기', vomit: '구토', diarrhea: '설사', cough: '기침·쌕쌕거림', other: '그 밖의 반응' };
const SUPPS = ['비타민D', '유산균', '철분', '종합비타민'];
const FIRSTS = ['첫 웃음', '목 가누기', '뒤집기', '되집기', '배밀이', '혼자 앉기', '기기', '첫 이', '잡고 서기', '첫걸음', '첫 말', '첫 이유식', '첫 이발'];
const STAY = { hospital: ['🏥', '입원'], care: ['💗', '조리원'] };
const VACCINES = ['BCG', 'B형간염', 'DTaP', '폴리오(IPV)', 'Hib', '폐렴구균', '로타바이러스', '독감(인플루엔자)', 'MMR', '수두', 'A형간염', '일본뇌염', '영유아 건강검진'];
const DAY = 86400e3;

/* ---------- 도구 ---------- */
function pictures(x) {
  if (typeof x !== 'string') return [x];
  return x.split(/([\uE000-\uE003])/).filter(Boolean).map((part) => (PICTURES[part] ? h('img', { src: PICTURES[part], alt: '', class: part === TUMMY ? 'pic lie' : part === BOTH ? 'pic drop' : 'pic' }) : part));
}
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).flatMap(pictures));
  return el;
}
const em = (e) => h('span', { class: 'em', 'aria-hidden': 'true' }, e);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
const hm = (t) => `${pad(new Date(t).getHours())}:${pad(new Date(t).getMinutes())}`;
const local = (t) => `${ymd(t)}T${hm(t)}`;
const dayName = (s) => parse(s).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
function dur(ms) {
  const m = Math.max(0, Math.floor(ms / 60e3));
  if (m < 60) return `${m}분`;
  if (m < 1440) return `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
  return `${Math.floor(m / 1440)}일`;
}
const ago = (t) => (Date.now() - t < 60e3 ? '방금' : `${dur(Date.now() - t)} 전`);

async function call(method, path, body) {
  let res;
  try {
    res = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  } catch { throw new Error('인터넷 연결을 확인해 주세요'); }
  const raw = await res.text();
  let data = raw;
  try { data = JSON.parse(raw); } catch { /* 일반 글 응답 */ }
  if (res.status === 401) { showJoin(); throw new Error('다시 로그인해 주세요'); }
  if (!res.ok) throw new Error(data.error || raw);
  return data;
}
let toastTimer;
function toast(msg, label, fn) {
  clearTimeout(toastTimer);
  $('#toast').replaceChildren(h('span', {}, msg), ...(fn ? [h('button', { onclick: () => { toast(''); attempt(fn); } }, label)] : []));
  if (!msg) $('#toast').replaceChildren();
  else toastTimer = setTimeout(() => $('#toast').replaceChildren(), 5000);
}
async function attempt(fn) { try { await fn(); } catch (e) { toast(e.message); } }

/* ---------- 상태 ---------- */
let tab = 'today', day = ymd(Date.now()), S = null, C = null, month = day.slice(0, 7), picked = day, ready = false;
let lastToday = day, skew = 0; // skew: 서버와 이 기기의 시계 차이

async function loadState() {
  const want = day, next = parse(shift(day, 1)).getTime();
  const data = await call('GET', `/state?from=${parse(day).getTime()}&to=${next}&today=${ymd(Date.now())}`);
  skew = data.now - Date.now();
  if (want === day) S = data;
}
function gridRange() {
  const first = parse(month + '-01'), start = shift(month + '-01', -first.getDay());
  const lastDate = ymd(new Date(first.getFullYear(), first.getMonth() + 1, 0));
  return { start, end: shift(lastDate, 6 - parse(lastDate).getDay()), lastDate };
}
async function loadCalendar() {
  const want = month, { start, end } = gridRange();
  const data = await call('GET', `/calendar?start=${start}&end=${end}&from=${parse(start).getTime()}&to=${parse(shift(end, 1)).getTime()}`);
  if (want === month) C = data;
}
async function refresh() {
  const today = ymd(Date.now());
  if (today !== lastToday) { if (day === lastToday) day = today; lastToday = today; } // 자정이 지나면 오늘로
  await Promise.all([loadState(), tab === 'calendar' && loadCalendar(), tab === 'stats' && loadStats()]);
  ready = true;
  render();
}
function render() {
  if (!ready) return;
  if (!S.baby) return showBabySetup();
  document.title = `${S.baby.name}의 하루`;
  $('#tabs').hidden = false;
  $('#tabs').replaceChildren(...[['today', '🏠', '오늘'], ['stats', '📊', '패턴'], ['calendar', '📅', '달력'], ['settings', '⚙️', '설정']].map(([id, e, name]) =>
    h('button', { 'aria-current': tab === id && 'page', onclick: () => attempt(async () => { tab = id; if (id === 'today') day = ymd(Date.now()); await refresh(); scrollTo(0, 0); }) }, h('span', { 'aria-hidden': 'true' }, e), name)));
  $('#app').replaceChildren(...{ today: viewToday, stats: viewStats, calendar: viewCalendar, settings: viewSettings }[tab]());
}

/* ---------- 타이머 ---------- */
const stopwatch = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), hh = Math.floor(s / 3600); return `${hh ? `${hh}:` : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
// since가 있으면 1초마다 늘어나는 시간. 화면 전체를 다시 그리지 않고 글자만 바꾼다.
const ticking = (base, since, cls) => h('span', { class: `clock ${cls || ''}`, 'data-base': base, 'data-since': since || null }, stopwatch(base + (since ? Date.now() + skew - since : 0)));
setInterval(() => { for (const el of document.querySelectorAll('[data-since]')) el.textContent = stopwatch(Number(el.dataset.base) + Date.now() + skew - Number(el.dataset.since)); }, 1000);
const timerDo = (action, more) => attempt(async () => {
  try { await call('POST', '/timer', { action, id: S.timer?.event_id, ...more }); } finally { await refresh(); }
});
function feedSpent(t) {
  const run = t.since ? Math.max(0, Date.now() + skew - t.since) : 0;
  return t.left_ms + t.right_ms + run;
}
async function endFeed(more) {
  const e = await call('POST', '/timer', { action: 'end', id: S.timer.event_id, ...more });
  await refresh();
  toast(`${describe(e).main} 기록했어요`, '고치기', () => editEvent('feed', e));
}
function finishFeed() {
  const t = S.timer, ms = feedSpent(t);
  // 모유는 바로 저장. 젖병·이유식은 양을 묻고, 2시간이 넘으면 끄는 걸 잊었을 수 있어 시간을 확인한다.
  if (t.side && ms < 2 * 3600e3) return attempt(() => endFeed().catch(async (x) => { await refresh(); throw x; }));
  const amount = stepper(lastAmount(t.subtype), 10, t.subtype === 'solid' ? 50 : 100, 0, `양(${unit(t.subtype)})`), start = String(Math.max(1, Math.round(ms / 60e3)));
  const mins = stepper(start, 1, 10, 0, '먹은 시간(분)');
  const solid = t.subtype === 'solid' && solidFields(null, (g) => { amount.input.value = g; }), milk = t.subtype === 'pumped' && milkFrom();
  openSheet(`${FEED[t.subtype][0]} ${solid ? '이유식' : '수유'} 끝`, [ms >= 2 * 3600e3 && h('p', { class: 'hint' }, '2시간 넘게 켜져 있었어요. 먹은 시간이 맞는지 확인해 주세요.'), !t.side && field(`양 (${unit(t.subtype)}, 비워도 돼요)`, amount.el), milk && milk.el, field('먹은 시간 (분)', mins.el), solid && solid.el], {
    save: () => endFeed({ detail: solid ? solid.value() : milk ? milk.value() : null, amount: amount.input.value, minutes: mins.input.value === start && ms < 2 * 3600e3 ? null : mins.input.value }),
  });
}
function viewTimers() {
  const t = S.timer, s = S.latest.sleep, out = [];
  if (t) {
    const side = (k, name, ms) => h('button', { class: 'side', 'aria-pressed': String(t.side === k), onclick: () => timerDo('side', { side: k }) }, h('span', {}, name), ticking(ms, t.side === k && t.since));
    out.push(h('section', { class: 'card timer feed', 'aria-label': '수유 타이머' },
      h('div', { class: 'row' }, h('b', {}, `${FEED[t.subtype][0]} ${t.side ? '모유' : FEED[t.subtype][1]} ${t.since ? '먹는 중' : '잠깐 멈춤'}`), h('span', { class: 'sub' }, `${hm(t.started_at)} 시작 · ${t.member}`)),
      ticking(t.left_ms + t.right_ms, t.since, 'big'),
      t.side && h('div', { class: 'sides' }, side('l', '왼쪽', t.left_ms), side('r', '오른쪽', t.right_ms)),
      h('div', { class: 'acts' }, h('button', { class: 'btn soft', onclick: () => timerDo(t.since ? 'pause' : 'resume') }, t.since ? '잠깐 멈춤' : '이어서'), h('button', { class: 'btn', onclick: finishFeed }, '다 먹었어요')),
      h('div', { class: 'links' }, h('button', { class: 'link quiet', onclick: () => lateSheet('feed') }, '시작 시간 고치기'),
      h('button', { class: 'link quiet', onclick: () => openSheet('타이머 취소', h('p', {}, '지금까지 잰 시간을 기록하지 않고 지울까요?'), { saveLabel: '지우기', save: async () => { await call('POST', '/timer', { action: 'cancel', id: t.event_id }); await refresh(); } }) }, '기록하지 않고 취소'))));
  }
  if (s && !s.end_at) out.push(h('section', { class: 'card timer sleep', 'aria-label': '수면 타이머' },
    h('div', { class: 'row' }, h('b', {}, `😴 ${isNap(s.start_at, Date.now()) ? '낮잠' : '밤잠'} 자는 중`), h('span', { class: 'sub' }, `${hm(s.start_at)} 시작 · ${s.member}`)),
    ticking(0, s.start_at, 'big'),
    h('div', { class: 'acts' }, h('button', { class: 'btn soft', onclick: () => editEvent('sleep', s) }, '시간 고치기'), h('button', { class: 'btn', onclick: () => toggleSleep(true) }, '깼어요'))));
  return out;
}
const toggleSleep = (asleep) => attempt(async () => {
  const msg = await call('POST', '/quick', { action: asleep ? 'sleep_end' : 'sleep_start' });
  await refresh(); toast(msg);
});

/* ---------- 한 번에 남기기 ---------- */
let sending = false;
const record = (body, message, label, fn) => attempt(async () => {
  if (sending) return;
  sending = true;
  try {
    const id = uuid(), e = { ...body, start_at: Date.now() };
    await call('PUT', `/events/${id}`, e); await refresh();
    toast(message, label || '실행 취소', fn ? () => fn({ ...e, id }) : async () => { await call('DELETE', `/events/${id}`); await refresh(); });
  } finally { sending = false; }
});
const giveSupp = (title) => record({ type: 'supp', title }, `${title} 먹였어요`);
const instant = (type) => (type === 'bath' ? record({ type }, '목욕을 기록했어요') : record({ type }, '터미타임을 기록했어요', '몇 분 했는지 적기', (e) => editEvent('tummy', e)));

/* ---------- 오늘 ---------- */
function viewToday() {
  const { latest, sick, baby } = S, today = ymd(Date.now());
  const age = daysBetween(baby.birth, today);
  const tile = (type, sub, cls = '', action, name) => h('button', { class: `tile t-${type} ${cls}`, onclick: action || (() => editEvent(type)) }, em(KIND[type][0]), h('span', { class: `name ${name?.length > 12 ? 'long' : ''}` }, name || KIND[type][1]), h('b', {}, sub));
  const since = (t) => (latest[t] ? ago(latest[t].start_at) : '기록 없음');
  const s = latest.sleep, asleep = s && !s.end_at;
  const sleepTile = tile('sleep', asleep ? dur(Date.now() - s.start_at) : s ? dur(Date.now() - s.end_at) : '눌러서 시작', asleep ? 'on' : '', () => toggleSleep(asleep), asleep ? '자는 중 · 깨면 누르기' : s ? '깬 지 · 누르면 재기' : '수면 타이머');
  const feedTile = S.timer ? tile('feed', dur(feedSpent(S.timer)), 'on', finishFeed, '먹는 중 · 끝나면 누르기') : tile('feed', since('feed'));
  const gaveSupp = latest.supp && ymd(latest.supp.start_at) >= today;
  const recentFever = latest.temp && latest.temp.amount >= 38 && Date.now() - latest.temp.start_at < DAY;

  return [
    h('header', { class: 'home' }, h('button', { class: 'avatar', 'aria-label': '아이 정보와 사진', onclick: () => babySheet() }, face()), h('div', { class: 'grow' }, h('h1', {}, `${baby.name}의 하루`), h('p', { class: 'sub' }, age >= 0 ? `태어난 지 ${age + 1}일 · ${ageText(age)}` : `만나기까지 ${-age}일`))),
    h('div', { class: 'seg', role: 'group', 'aria-label': '모드' },
      h('button', { class: 'happy', 'aria-pressed': String(!sick), onclick: () => sick && setSick(false) }, '😊 일상'),
      h('button', { class: 'ill', 'aria-pressed': String(!!sick), onclick: () => !sick && setSick(true) }, '🤒 아파요')),
    ...viewTimers(),
    !!baby.supp_remind && age >= 0 && !gaveSupp && h('div', { class: 'card remind', role: 'status' }, em('☀️'), h('span', { class: 'grow' }, h('b', {}, '오늘 영양제를 아직 안 먹였어요'), latest.supp && h('span', { class: 'sub line' }, `지난번: ${latest.supp.title}, ${ago(latest.supp.start_at)}`)), h('button', { class: 'pill', onclick: () => (latest.supp ? giveSupp(latest.supp.title) : editEvent('supp')) }, '먹였어요')),
    sick && h('div', { class: 'tiles three' },
      tile('temp', since('temp'), '', null, latest.temp && `체온 ${latest.temp.amount.toFixed(1)}°`),
      tile('med', since('med')), tile('visit', since('visit'))),
    sick && medCard(),
    h('div', { class: 'tiles' }, feedTile, sleepTile, tile('diaper', since('diaper')), baby.feeding !== 'formula' && tile('pump', since('pump')), baby.feeding === 'formula' && tile('note', since('note'))),
    h('div', { class: 'tiles mini' }, tile('supp', gaveSupp ? '오늘 먹였어요' : '오늘 아직'), tile('bath', since('bath'), '', () => instant('bath')), tile('tummy', since('tummy'), '', () => instant('tummy'))),
    baby.feeding !== 'formula' && h('div', { class: 'tiles', style: 'margin-top:12px' }, tile('note', since('note'), 'wide')),
    stashCard(),
    h('button', { class: 'btn soft late', onclick: () => lateSheet() }, '⏰ 깜빡한 잠·수유 시간 적기'),
    !sick && recentFever && h('button', { class: 'card care', onclick: () => setSick(true) }, em('🌡️'), h('span', { class: 'grow' }, h('b', {}, `${latest.temp.amount.toFixed(1)}° 열이 있어요`), h('br'), '아파요 모드 켜기')),
    backupDue() && h('div', { class: 'card remind backup', role: 'status' }, em('☁️'), h('span', { class: 'grow' }, h('b', {}, '이번 분기 백업할 때예요'), h('span', { class: 'sub line' }, baby.backup_date ? `지난 백업: ${dayName(baby.backup_date)}` : '아직 백업한 적이 없어요'), h('button', { class: 'link', onclick: () => { snoozed = shift(ymd(Date.now()), 7); try { localStorage.backupLater = snoozed; } catch { /* 저장 불가 */ } render(); } }, '일주일 뒤에')), h('button', { class: 'pill', onclick: backupSheet }, '백업')),
    S.vaccine && vaccineCard(S.vaccine),
    ...(sick ? viewCare() : []),
    ...viewDay(),
  ].filter(Boolean);
}
function vaccineCard(v) {
  const d = daysBetween(ymd(Date.now()), v.date);
  const when = d === 0 ? '오늘이에요' : d > 0 ? `${d}일 남았어요` : '예정일이 지났어요';
  return h('button', { class: 'card t-vaccine', onclick: () => editVaccine(v) }, em('💉'), h('span', { class: 'grow' }, h('b', {}, v.name), h('br'), h('span', { class: d < 0 ? 'hot' : 'sub' }, `${dayName(v.date)} · ${when}`)));
}
function viewCare() {
  const list = S.fever;
  let prev = null;
  const rows = list.map((e) => {
    let diff = '';
    if (e.type === 'temp') {
      if (prev !== null) { const d = Math.round((e.amount - prev) * 10) / 10; diff = d ? `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}` : '그대로'; }
      prev = e.amount;
    }
    return h('button', { class: `item k-${e.type}`, onclick: () => editEvent(e.type, e) }, em(KIND[e.type][0]),
      h('span', { class: `grow ${e.type === 'temp' && e.amount >= 38 ? 'hot' : ''}` }, e.type === 'temp' ? `${e.amount.toFixed(1)}°` : e.title, ' ', h('span', { class: 'sub' }, diff)),
      h('span', { class: 'end' }, `${ymd(e.start_at) === ymd(Date.now()) ? '' : `${new Date(e.start_at).getMonth() + 1}/${new Date(e.start_at).getDate()} `}${hm(e.start_at)}`));
  }).reverse();
  return [h('h2', {}, '열과 약, 최근 48시간'), h('div', { class: 'list' }, rows.length ? rows : h('p', { class: 'empty' }, '체온이나 약을 기록하면 여기에 모여요'))];
}
/* ---------- 해열제 ---------- */
const medLimits = () => (S.baby.med_limits ? JSON.parse(S.baby.med_limits) : {});
const feverDoses = () => S.fever.filter((e) => e.type === 'med' && DRUGS[detailOf(e).drug]).map((e) => ({ id: e.id, at: e.start_at, by: e.member, ...detailOf(e) }));
const medWho = (t) => ({ kg: S.baby.weight, months: ageMonths(S.baby.birth, ymd(t)), own: medLimits() });
const mlText = (mg, drug) => `${mlOf(mg, DRUGS[drug].conc)}ml`;
function whenText(t) {
  const d = ymd(t) === ymd(Date.now()) ? '' : ymd(t) === shift(ymd(Date.now()), 1) ? '내일 ' : `${dayName(ymd(t))} `;
  return d + hm(t);
}
// 최근 24시간에 먹은 양과 남은 양, 다음에 먹일 수 있는 시각
const MED_NOTICE = 'medNotice1';
let medSeen = false;
try { medSeen = !!localStorage.getItem(MED_NOTICE); } catch { /* 저장 불가 */ }
const medNotice = () => h('section', {}, h('h2', {}, '💊 해열제'), h('div', { class: 'card doses notice' }, h('b', {}, '⚠️ 쓰기 전에 꼭 읽어 주세요'),
  h('p', {}, '여기 나오는 양과 시간은 일반적인 기준으로 계산한 참고용이에요. 의료 조언이 아니고, 의사나 약사가 검토하지 않았어요.'),
  h('p', {}, '우리 아이에게 맞는 양과 간격을 약국이나 소아과에서 먼저 확인하세요. 약 설명서나 의사의 말과 다르면 그쪽을 따르세요.'),
  h('p', {}, '3개월 미만인데 38도 이상이거나, 아이가 처지거나 잘 먹지 못하면 앱을 보지 말고 바로 병원에 연락하세요.'),
  h('button', { class: 'btn', onclick: () => { medSeen = true; try { localStorage.setItem(MED_NOTICE, '1'); } catch { /* 저장 불가 */ } render(); } }, '읽었어요')));
function medCard() {
  if (!medSeen) return medNotice();
  const now = Date.now(), doses = feverDoses(), { kg, months, own } = medWho(now);
  const unknown = S.fever.filter((e) => e.type === 'med' && !detailOf(e).drug && e.start_at > now - DAY).length;
  const powder = doses.filter((d) => !d.mg && d.at > now - DAY).length;
  const rows = Object.entries(FAMILY).map(([key, f]) => {
    const s = status(key, doses, now, kg, own), over = s.used > 1.001, full = s.count >= f.times || s.used > 0.999;
    const drugs = f.drugs.filter((d) => key === 'acet' || !s.count || s.list.some((x) => x.drug === d));
    return h('div', { class: 'dose' },
      h('div', { class: 'row' }, h('b', {}, f.name), h('span', { class: s.count > f.times ? 'hot' : 'sub' }, `${s.count}/${f.times}번`)),
      s.used !== null && h('div', { class: `meter ${over ? 'over' : full ? 'full' : ''}`, role: 'img', 'aria-label': `하루 총량의 ${Math.round(s.used * 100)}%` }, h('i', { style: `width:${Math.min(100, s.used * 100)}%` })),
      drugs.map((d) => {
        const max = dayMax(d, kg, own[d]), range = months >= DRUGS[d].months && doseRange(d, kg), t = s.next[d];
        return h('p', { class: 'dose-line' }, drugs.length > 1 && h('b', {}, `${DRUGS[d].name} `),
          max && s.used !== null ? [over ? h('span', { class: 'hot' }, '하루 총량을 넘었어요') : `남은 양 ${mlText(Math.max(0, 1 - s.used) * max, d)}`, h('span', { class: 'sub' }, ` / 하루 ${mlText(max, d)}${own[d] && max === own[d] ? ' (정한 양)' : ''}`)] : '',
          months < DRUGS[d].months ? h('span', { class: 'sub line' }, `보통 ${DRUGS[d].months}개월부터 먹여요. 먼저 소아과에 물어보세요.`)
            : [range && h('span', { class: 'sub line' }, `한 번에 ${Math.ceil(range[0] / DRUGS[d].conc * 10 - 1e-6) / 10}~${mlText(range[1], d)}`), doses.length > 0 && h('span', { class: `line ${t > now ? 'wait' : 'go'}` }, t > now ? `⏳ ${whenText(t)}부터 먹일 수 있어요` : '✅ 간격은 지났어요')]);
      }));
  });
  return h('section', {}, h('h2', {}, '💊 해열제, 최근 24시간'), h('div', { class: 'card doses' },
    !kg && h('button', { class: 'hint ask', onclick: () => editMeasure({ date: ymd(now) }) }, '몸무게를 적으면 한 번에 먹일 양과 하루 총량을 계산해 줘요 ›'),
    rows,
    unknown > 0 && h('p', { class: 'hint' }, `성분을 고르지 않은 약 ${unknown}개는 계산에 안 들어갔어요. 아래 목록에서 눌러 성분을 골라 주세요.`),
    powder > 0 && h('p', { class: 'hint' }, `가루약 ${powder}개는 1g에 든 성분을 몰라서 횟수만 세고 총량에는 안 들어갔어요. 남은 양이 실제보다 많게 보일 수 있어요.`),
    h('p', { class: 'sub fine' }, `${kg ? `몸무게 ${kg}kg (${dayName(S.baby.weight_date)}) 기준. ` : ''}ml는 시럽 농도 32·20·12mg/ml 기준이에요. 참고용이니 약 설명서와 의사의 안내를 먼저 따르세요.`),
    h('div', { class: 'acts' }, h('button', { class: 'btn soft', onclick: () => editMeds() }, '💊 약 먹였어요'), h('button', { class: 'btn soft', onclick: limitSheet }, '하루 총량 정하기'))));
}
function limitSheet() {
  const kg = S.baby.weight, own = medLimits();
  const inputs = Object.fromEntries(Object.keys(DRUGS).map((d) => [d, h('input', { inputmode: 'decimal', value: own[d] ? mlOf(own[d], DRUGS[d].conc) : '', placeholder: kg ? `비워두면 ${mlText(dayMax(d, kg), d)}` : '예: 10' })]));
  openSheet('하루 총량 정하기', [h('p', {}, kg ? `몸무게 ${kg}kg에 맞춰 자동으로 계산돼요. 의사가 더 적게 먹이라고 했을 때만 적으세요.` : '몸무게를 적으면 자동으로 계산돼요. 의사에게 들은 양이 있으면 적으세요.'),
    Object.entries(DRUGS).map(([d, x]) => h('div', {}, field(`${x.name} (24시간에 ml, ${x.conc}mg/ml 시럽)`, inputs[d]), kg && h('p', { class: 'or left' }, `자동 계산: ${mlText(dayMax(d, kg), d)}`))),
    h('p', { class: 'hint' }, '안전을 위해 자동 계산보다 많이 적으면 자동 계산한 양을 써요.')], {
    save: async () => {
      const m = {};
      for (const [d, i] of Object.entries(inputs)) if (i.value.trim()) { const v = parseFloat(i.value.replace(',', '.')); if (!(v > 0)) throw new Error(`${DRUGS[d].name} 양을 확인해 주세요`); m[d] = Math.round(v * DRUGS[d].conc * 10) / 10; }
      await call('PUT', '/settings', { med_limits: m }); await refresh(); toast('저장했어요');
    },
  });
}
// 약을 한 번에 여러 개 적는다. 약마다 따로 저장해서 하나씩 고치거나 지울 수 있다.
const editMeds = (ev) => attempt(async () => {
  await loadState(); // 다른 가족이 방금 먹인 약까지 보고 계산한다.
  const start = h('input', { type: 'datetime-local', value: local(ev?.start_at ?? (day === ymd(Date.now()) || tab !== 'today' ? Date.now() : parse(day).getTime() + 12 * HOUR)) });
  const note = h('textarea', { maxlength: 1000, placeholder: '예: 38.5도라서 먹임, 조금 토함' }); note.value = ev?.note || '';
  const box = h('div'), warn = h('div', { role: 'status' }), rows = [];
  const time = () => { const t = new Date(start.value).getTime(); if (!Number.isFinite(t)) throw new Error('시간을 입력해 주세요'); return t; };
  const num = (i) => parseFloat(i.value.replace(',', '.'));
  function row(from) {
    const d = from ? detailOf(from) : {}, r = { id: from?.id || uuid(), kind: d.drug || (from ? 'other' : null), unit: d.g ? 'g' : d.mg && !d.ml ? 'mg' : 'ml' };
    const inputs = { ml: stepper(d.ml, 0.5, 3, 1, '먹인 양(ml)'), g: stepper(d.g, 0.1, 0.5, 1, '먹인 양(g)'), mg: stepper(d.ml || d.g ? null : d.mg, 10, 80, 0, '먹인 양(mg)') };
    const conc = h('input', { inputmode: 'decimal', value: (d.ml && d.conc) || '' }), perG = h('input', { inputmode: 'decimal', value: (d.g && d.conc) || '', placeholder: '모르면 비워두세요' });
    const name = h('input', { maxlength: 100, value: from && !DRUGS[d.drug] ? d.name || from.title : '', placeholder: '예: 항생제' });
    const body = h('div'), concText = h('span'), concBox = h('div', { hidden: true }, field('1ml에 든 양 (mg)', conc)), advice = h('p', { class: 'or left' });
    const strength = () => (r.unit === 'ml' ? num(conc) : r.unit === 'g' ? num(perG) : 1), amount = () => num(inputs[r.unit].input);
    // 가루약에 든 성분을 모르면 0mg으로 두어 횟수와 간격만 센다.
    const mgNow = () => (r.unit === 'g' && !(strength() > 0) ? 0 : amount() * strength());
    const advise = () => {
      const x = DRUGS[r.kind], { kg, months } = medWho(Date.now()), range = x && months >= x.months && doseRange(r.kind, kg), c = strength();
      advice.textContent = !x ? '' : r.unit === 'g' && !(c > 0) ? '1g에 든 성분을 적어야 권장량과 하루 총량을 계산할 수 있어요.'
        : range && c > 0 ? `한 번 권장량: ${{ ml: () => `${Math.ceil(range[0] / c * 10 - 1e-6) / 10}~${mlOf(range[1], c)}ml`, g: () => `${Math.ceil(range[0] / c * 100 - 1e-6) / 100}~${Math.floor(range[1] / c * 100 + 1e-6) / 100}g`, mg: () => `${Math.ceil(range[0])}~${Math.floor(range[1])}mg` }[r.unit]()} (몸무게 ${kg}kg)` : '';
      concText.textContent = `1ml에 ${num(conc) || '?'}mg`;
    };
    const draw = () => {
      const x = DRUGS[r.kind], units = { ml: 'ml (시럽)', g: 'g (가루약)', ...(x && { mg: 'mg (좌약)' }) };
      if (!r.kind) return body.replaceChildren();
      if (!units[r.unit]) r.unit = 'ml';
      body.replaceChildren(...[x ? h('p', { class: 'or left' }, `예: ${x.brands}`) : field('약 이름', name),
        h('div', { class: 'seg units', role: 'group', 'aria-label': '단위' }, Object.entries(units).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(r.unit === k), onclick: () => { r.unit = k; draw(); review(); } }, t))),
        field(`먹인 양 (${r.unit}${x ? '' : ', 비워도 돼요'})`, inputs[r.unit].el), x && r.unit === 'g' && field('1g에 든 성분 (mg, 약 봉투나 설명서에 있어요)', perG), advice,
        x && r.unit === 'ml' && h('div', { class: 'tools' }, h('button', { type: 'button', class: 'link', onclick: () => { concBox.hidden = !concBox.hidden; } }, concText, ' · 약병과 다르면 고치기')), x && r.unit === 'ml' && concBox].filter(Boolean));
      advise();
    };
    r.dose = () => (DRUGS[r.kind] && amount() > 0 && mgNow() >= 0 ? { id: r.id, drug: r.kind, mg: mgNow() } : null);
    r.empty = () => !r.kind;
    r.body = () => {
      const x = DRUGS[r.kind], typed = inputs[r.unit].input.value.trim();
      if (!x && !name.value.trim()) throw new Error('약 이름을 적어 주세요');
      if ((x || typed) && !(amount() > 0)) throw new Error(`${x ? x.name : name.value} 먹인 양을 확인해 주세요`);
      if (!x) return { title: name.value, detail: { drug: 'other', ...(typed && { [r.unit]: amount() }) } };
      if (r.unit === 'ml' && !(num(conc) > 0)) throw new Error('1ml에 든 양을 확인해 주세요');
      if (r.unit === 'g' && perG.value.trim() && !(num(perG) > 0)) throw new Error('1g에 든 성분을 확인해 주세요');
      return { detail: { drug: r.kind, [r.unit]: amount(), ...(r.unit !== 'mg' && strength() > 0 && { conc: strength() }) } };
    };
    for (const i of [...Object.values(inputs).map((x) => x.input), conc, perG]) i.addEventListener('input', () => { advise(); review(); });
    const pick = chips({ ...Object.fromEntries(Object.entries(DRUGS).map(([k, x]) => [k, x.name])), other: '그 밖의 약' }, r.kind ? [r.kind] : [], false, ([k]) => { r.kind = k || null; if (DRUGS[k]) conc.value = DRUGS[k].conc; perG.value = ''; draw(); review(); });
    r.el = h('div', { class: 'med' }, h('div', { class: 'row' }, h('p', { class: 'f-title' }, ''), h('button', { type: 'button', class: 'link rm', onclick: () => { rows.splice(rows.indexOf(r), 1); layout(); review(); } }, '빼기')), pick, body);
    draw(); rows.push(r);
  }
  function layout() {
    rows.forEach((r, i) => { r.el.querySelector('.f-title').textContent = rows.length > 1 ? `약 ${i + 1}` : '어떤 약인가요?'; r.el.querySelector('.rm').hidden = rows.length < 2; });
    box.replaceChildren(...rows.map((r) => r.el));
  }
  let notes = [], seen = '';
  function review() {
    const t = new Date(start.value).getTime();
    const mine = rows.map((r) => r.dose()).filter(Boolean).map((d) => ({ ...d, at: t })), ids = new Set(rows.map((r) => r.id));
    // 48시간보다 오래된 기록은 불러오지 않으므로, 하루 안의 약만 견준다.
    notes = Number.isFinite(t) && t > Date.now() - DAY ? check(mine, feverDoses().filter((d) => !ids.has(d.id)), medWho(t)) : [];
    if (mine.length && ageMonths(S.baby.birth, ymd(t)) < 3) notes.unshift('3개월 미만 아기가 열이 나면 약보다 진료가 먼저예요. 지금 병원에 연락하세요.');
    warn.replaceChildren(...(notes.length ? [h('div', { class: 'hint' }, h('b', {}, '⚠️ 먹이기 전에 확인하세요'), notes.map((x) => h('p', {}, x)))] : []));
  }
  start.addEventListener('input', review);
  row(ev); layout(); review();
  const last = feverDoses().filter((d) => d.id !== ev?.id).sort((a, b) => b.at - a.at)[0];
  openSheet('💊 약', [!ev && last && h('p', { class: 'hint' }, `마지막 해열제: ${DRUGS[last.drug].name} ${last.ml ? `${last.ml}ml` : last.g ? `${last.g}g` : `${last.mg}mg`}, ${ago(last.at)} (${last.by})`),
    box, !ev && h('button', { type: 'button', class: 'btn soft', onclick: () => { row(); layout(); review(); } }, '+ 약 더 넣기'), warn,
    h('p', { class: 'or' }, '종합감기약에도 해열제가 들어 있을 수 있어요. 들어 있으면 그 성분으로 골라 주세요. 권장량과 간격은 의료 조언이 아닌 참고용이에요.'), field('먹인 시간', start), field('메모', note)], {
    save: async () => {
      const used = rows.length > 1 ? rows.filter((r) => !r.empty()) : rows;
      if (!used.length || used.some((r) => r.empty())) throw new Error('어떤 약인지 골라 주세요');
      const t = time(), items = used.map((r) => [r.id, { type: 'med', start_at: t, note: note.value, ...r.body() }]);
      await loadState(); review();
      const key = notes.join('|');
      if (key && key !== seen) { seen = key; warn.scrollIntoView({ block: 'center' }); throw new Error('⚠️ 안내를 확인해 주세요. 이미 먹였다면 저장을 한 번 더 누르세요.'); }
      for (const [id, b] of items) await call('PUT', `/events/${id}`, b);
      await refresh();
      if (ev) toast('수정했어요');
      else toast(items.length > 1 ? `약 ${items.length}개를 기록했어요` : '기록했어요', '실행 취소', async () => { for (const [id] of items) await call('DELETE', `/events/${id}`); await refresh(); });
    },
    remove: ev && (async () => {
      await call('DELETE', `/events/${ev.id}`); await refresh();
      toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/events/${ev.id}`, ev); await refresh(); });
    }),
  });
});
function detailOf(e) {
  if (!e?.detail) return {};
  return typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
}
// 근거: Johns Hopkins, Cleveland Clinic, Children's Colorado, Akron Children's 대변 색 안내
function stoolHint({ color, texture }, at) {
  const days = daysBetween(S.baby.birth, ymd(at));
  if (color === 'white') return { hot: true, text: '흰색이나 회색 변은 간이나 담도 문제의 신호일 수 있어요. 바로 소아과에 연락하세요. 사진을 찍어 두면 도움이 돼요.' };
  if (color === 'red') return { hot: true, text: '토마토 같은 음식이나 약 때문이 아니라면 피일 수 있어요. 소아과에 연락하세요. 피가 많거나 아이가 처지면 바로 응급실로 가세요.' };
  if (color === 'black') return days <= 3 ? { text: '태어나고 2~3일은 검고 끈적한 태변이 정상이에요. 그 뒤에도 검으면 소아과에 물어보세요.' } : { hot: true, text: '철분제나 철분 강화 분유 때문이 아니라면 피일 수 있어요. 소아과에 연락하세요.' };
  if (texture === 'watery' && days < 183) return { hot: true, text: '6개월 전 아기가 설사하면 소아과에 연락하세요. 소변이 줄거나 처지면 바로 진료를 받으세요.' };
  return null;
}
function describe(e) {
  const label = { feed: FEED, pump: PUMP, diaper: DIAPER, stash: STASH }[e.type]?.[e.subtype];
  const [emoji, name] = label || KIND[e.type];
  let main = name;
  if (e.type === 'feed') main += (e.amount ? ` ${e.amount}${unit(e.subtype)}` : '') + (e.end_at ? ` ${e.end_at - e.start_at < 60e3 ? '1분 미만' : dur(e.end_at - e.start_at)}` : '');
  if (e.type === 'pump') main = `유축 ${name} ${e.amount}ml`;
  if (e.type === 'sleep') main = e.end_at ? `${isNap(e.start_at, e.end_at) ? '낮잠' : '밤잠'} ${dur(e.end_at - e.start_at)}` : '자는 중';
  if (e.type === 'temp') main = `${e.amount.toFixed(1)}°`;
  if (e.type === 'tummy') main = `터미타임${e.end_at ? ` ${dur(e.end_at - e.start_at)}` : ''}`;
  if (e.title) main = e.title;
  const d = detailOf(e), more = [], plain = (x) => x.split(' ').slice(1).join(' ');
  if (d.color) main += ` · ${plain(COLOR[d.color])}`;
  if (d.texture) main += ` · ${TEXTURE[d.texture]}`;
  if (e.type === 'pump') more.push({ freezer: '냉동 보관', none: '보관 안 함' }[d.store] || '냉장 보관');
  if (e.type === 'stash') main = e.subtype === 'move' ? `모유 ${e.amount}ml ${d.place === 'freezer' ? '냉장실로 옮겨 녹임' : '냉동실로 옮김'}` : `${PLACE[d.place][1]} 모유 ${e.amount}ml 버림`;
  if (d.from && d.from !== 'none') more.push(`${PLACE[d.from][1]}실에서 꺼냄`);
  if (d.foods) more.push(foodText(d));
  if (d.reactions) more.push(`⚠️ ${d.reactions.map((x) => REACTION[x]).join(', ')}`);
  if (e.type === 'note') main = e.note;
  return { emoji, main, hot: !!(d.reactions || stoolHint(d, e.start_at)?.hot), note: e.type === 'note' ? null : [...more, e.note].filter(Boolean).join(' · ') };
}
// 왼쪽으로 밀면 수정과 삭제가 나온다. 하나를 밀면 열려 있던 다른 줄은 닫는다.
const swiped = () => [...document.querySelectorAll('.swipe')].filter((x) => x.scrollLeft > 8);
function swipeRow(e, item) {
  const act = (name, cls, fn) => h('button', { type: 'button', class: cls, 'aria-label': `${describe(e).main} ${name}`, onclick: fn }, name);
  return h('div', { class: 'swipe', onpointerdown: (x) => { for (const o of swiped()) if (o !== x.currentTarget) o.scrollTo({ left: 0, behavior: 'smooth' }); } }, item,
    act('수정', 'fix', (x) => { x.currentTarget.parentNode.scrollLeft = 0; editEvent(e.type, e); }),
    act('삭제', 'del', () => attempt(async () => {
      await call('DELETE', `/events/${e.id}`); await refresh();
      toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/events/${e.id}`, e); await refresh(); });
    })));
}
function eventRow(e) {
  const d = describe(e);
  return swipeRow(e, h('button', { class: `item k-${e.type === 'sleep' && isNap(e.start_at, e.end_at || Date.now()) ? 'nap' : e.type}`, onclick: (x) => { const row = x.currentTarget.parentNode; if (row.scrollLeft > 8) row.scrollTo({ left: 0, behavior: 'smooth' }); else editEvent(e.type, e); } }, em(d.emoji),
    h('span', { class: 'grow note' }, h('span', { class: d.hot || (e.type === 'temp' && e.amount >= 38) ? 'hot' : e.type === 'note' ? 'text' : '' }, d.main), h('br'), h('span', { class: 'sub' }, [d.note, e.member].filter(Boolean).join(' · '))),
    h('span', { class: 'end' }, e.type === 'first' ? '✨' : hm(e.start_at) + (e.type === 'sleep' && e.end_at ? `–${hm(e.end_at)}` : ''))));
}
function viewDay() {
  const isToday = day === ymd(Date.now()), from = parse(day).getTime(), to = parse(shift(day, 1)).getTime();
  const of = (t) => S.events.filter((e) => e.type === t);
  const pumps = of('pump'), feeds = of('feed'), sum = (u) => feeds.filter((e) => unit(e.subtype) === u).reduce((a, e) => a + (e.amount || 0), 0), ml = sum('ml'), g = sum('g');
  const slept = of('sleep').reduce((a, e) => a + Math.max(0, Math.min(e.end_at || Date.now(), to) - Math.max(e.start_at, from)), 0);
  const go = (n) => attempt(async () => { day = shift(day, n); await refresh(); });
  return [
    h('div', { class: 'row daynav' }, h('button', { 'aria-label': '전날', onclick: () => go(-1) }, '‹'), h('h2', {}, isToday ? '오늘 기록' : dayName(day)), h('button', { 'aria-label': '다음 날', disabled: isToday, onclick: () => go(1) }, '›')),
    h('div', { class: 'totals' }, h('span', {}, `🍼 ${feeds.length}번${ml ? ` ${ml}ml` : ''}`), g > 0 && h('span', {}, `🥣 ${g}g`), h('span', {}, `😴 ${dur(slept)}`), h('span', {}, `💩 ${of('diaper').length}번`), pumps.length > 0 && h('span', {}, `${PUMPER} 유축 ${pumps.length}번 ${pumps.reduce((a, e) => a + e.amount, 0)}ml`),
      h('button', { class: 'link', onclick: () => attempt(async () => { tab = 'stats'; span = 'day'; anchor = day; await refresh(); scrollTo(0, 0); }) }, '도표로 보기 ›')),
    h('div', { class: 'list' }, S.events.length ? S.events.map(eventRow) : h('p', { class: 'empty' }, isToday ? '위 버튼을 눌러 첫 기록을 남겨 보세요' : '이날은 기록이 없어요')),
  ];
}
function setSick(on) {
  return attempt(async () => {
    const today = ymd(Date.now());
    if (on) {
      // 오늘 껐다가 다시 켜면 새 기간을 만들지 않고 이어간다.
      const { periods } = await call('GET', `/calendar?start=${today}&end=${today}&from=${parse(today).getTime()}&to=${parse(shift(today, 1)).getTime()}`);
      const p = periods[0];
      await call('PUT', `/periods/${p?.id || uuid()}`, p ? { ...p, end_date: null } : { start_date: today });
    } else await call('PUT', `/periods/${S.sick.id}`, { ...S.sick, end_date: today });
    await refresh();
    toast(on ? '아파요 모드를 켰어요. 달력에도 표시돼요' : '아파요 모드를 껐어요. 오늘까지 아픈 날로 남겨요');
  });
}

/* ---------- 달력 ---------- */
const inPeriod = (p, d) => p.start_date <= d && d <= (p.end_date || ymd(Date.now()));
// 끝난 날이 비어 있으면 오늘까지. 아직 시작 전이면 시작일만 표시한다.
const inStay = (x, d) => { const t = ymd(Date.now()); return x.start_date <= d && d <= (x.end_date || (x.start_date > t ? x.start_date : t)); };
// 저장한 날짜가 보이도록 달력을 옮긴다.
const showOn = async (d) => { if (d.slice(0, 7) !== month) month = d.slice(0, 7); picked = d; await refresh(); };
function viewCalendar() {
  const { start, end, lastDate } = gridRange(), today = ymd(Date.now());
  const sickOn = (d) => C.periods.find((p) => inPeriod(p, d));
  const move = (n) => attempt(async () => { const f = parse(month + '-01'); month = ymd(new Date(f.getFullYear(), f.getMonth() + n, 1)).slice(0, 7); picked = month === today.slice(0, 7) ? today : month + '-01'; await refresh(); });
  const cells = [];
  let sickDays = 0;
  for (let d = start; d <= end; d = shift(d, 1)) {
    if (d.slice(0, 7) !== month) { cells.push(h('span')); continue; }
    const date = d, sick = sickOn(d), col = parse(d).getDay();
    const vac = C.vaccines.filter((v) => v.date === d), ev = C.events.filter((e) => ymd(e.start_at) === d);
    const visit = ev.some((e) => e.type === 'visit'), fever = ev.some((e) => e.type === 'temp' && e.amount >= 38);
    if (sick) sickDays++;
    const born = d === S.baby.birth, bars = Object.keys(STAY).map((k) => {
      const on = (x) => C.stays.some((s) => s.kind === k && inStay(s, x)), cut = (n, wd) => col === wd || shift(d, n).slice(0, 7) !== month || !on(shift(d, n));
      return on(d) && h('i', { class: `bar-${k} ${cut(-1, 0) ? 'first' : ''} ${cut(1, 6) ? 'last' : ''}` });
    });
    const first = ev.some((e) => e.type === 'first'), size = C.measures.some((x) => x.date === d);
    const marks = [born && '🥳', first && '✨', sick && '🤒', fever && '🌡️', visit && '🏥', vac.length && '💉', size && '📏'].filter(Boolean);
    const words = [born && '태어난 날', first && '처음 한 순간', size && '성장 기록', ...Object.keys(STAY).map((k, i) => bars[i] && STAY[k][1]), sick && '아픈 날', fever && '열', visit && '병원', vac.length && '예방접종'].filter(Boolean);
    const edge = (n, wd) => col === wd || shift(d, n).slice(0, 7) !== month || !sickOn(shift(d, n));
    cells.push(h('button', {
      class: `day ${sick ? 'sick' : ''} ${sick && edge(-1, 0) ? 'first' : ''} ${sick && edge(1, 6) ? 'last' : ''} ${d === today ? 'today' : ''}`,
      'aria-pressed': String(d === picked), 'aria-label': [dayName(d), ...words].join(', '),
      onclick: () => { picked = date; render(); },
    }, h('span', { class: 'n' }, String(Number(d.slice(8)))), h('span', { class: `m ${marks.length === 3 ? 'three' : ''}` }, marks.length > 3 ? `${marks.slice(0, 2).join('')}+` : marks.join('')), bars.some(Boolean) && h('span', { class: 'stays' }, bars.map((x) => x || h('i')))));
  }
  const p = sickOn(picked), vac = C.vaccines.filter((v) => v.date === picked), ev = C.events.filter((e) => ymd(e.start_at) === picked), stays = C.stays.filter((x) => inStay(x, picked)), born = picked === S.baby.birth, sizes = C.measures.filter((x) => x.date === picked);
  const [y, m] = month.split('-').map(Number);
  return [
    h('div', { class: 'row' }, h('h1', {}, `${y}년 ${m}월`), h('div', { class: 'daynav', style: 'margin:0' }, h('button', { 'aria-label': '이전 달', onclick: () => move(-1) }, '‹'), h('button', { 'aria-label': '다음 달', onclick: () => move(1) }, '›'))),
    h('p', { class: 'sub' }, sickDays ? `이번 달 아픈 날 ${sickDays}일` : '이번 달 아픈 날이 없어요'),
    h('div', { class: 'cal' }, [...'일월화수목금토'].map((w) => h('span', { class: 'wd' }, w)), cells),
    h('div', { class: 'legend lines' },
      h('div', {}, h('span', {}, '🥳 태어난 날'), Object.entries(STAY).map(([k, [e, name]]) => h('span', {}, h('i', { class: `l-${k}` }), `${e} ${name}`)), h('span', {}, '🤒 아픈 날')),
      h('div', {}, ['🌡️ 38° 이상', '🏥 병원 방문', '💉 예방접종'].map((x) => h('span', {}, x))),
      h('div', {}, ['✨ 처음 한 순간', '📏 성장 기록'].map((x) => h('span', {}, x)))),
    h('h2', {}, dayName(picked)),
    h('div', { class: 'list' },
      born && h('button', { class: 'item', onclick: birthSheet }, em('🥳'), h('span', { class: 'grow' }, `${S.baby.name} 태어난 날`), h('span', { class: 'end' }, '수정')),
      sizes.map(measureRow),
      stays.map((x) => h('button', { class: 'item', onclick: () => editStay(x) }, em(STAY[x.kind][0]), h('span', { class: 'grow note' }, `${STAY[x.kind][1]}${x.place ? ` · ${x.place}` : ''}`, h('br'), h('span', { class: 'sub' }, `${dayName(x.start_date)} ~ ${x.end_date ? `${dayName(x.end_date)} (${daysBetween(x.start_date, x.end_date) + 1}일)` : '아직'}${x.note ? ` · ${x.note}` : ''}`)), h('span', { class: 'end' }, '수정'))),
      p && h('button', { class: 'item', onclick: () => editPeriod(p) }, em('🤒'), h('span', { class: 'grow note' }, '아픈 날', h('br'), h('span', { class: 'sub' }, `${dayName(p.start_date)} ~ ${p.end_date ? dayName(p.end_date) : '지금'}${p.note ? ` · ${p.note}` : ''}`)), h('span', { class: 'end' }, '수정')),
      vac.map((v) => h('button', { class: 'item', onclick: () => editVaccine(v) }, em('💉'), h('span', { class: 'grow note' }, v.name, h('br'), h('span', { class: 'sub' }, [v.place, v.note].filter(Boolean).join(' · '))), h('span', { class: 'end' }, v.done ? '✅ 완료' : '예정'))),
      ev.map(eventRow),
      !p && !vac.length && !ev.length && !stays.length && !born && !sizes.length && h('p', { class: 'empty' }, picked > today ? '일정이 없어요' : '😊 아프지 않았어요')),
    h('div', { class: 'two' },
      h('button', { class: 'btn soft', onclick: () => editVaccine({ date: picked }) }, '💉 접종 추가'),
      picked <= today && !p && h('button', { class: 'btn soft', onclick: () => editPeriod({ start_date: picked, end_date: picked }) }, '🤒 아픈 날 표시'),
      h('button', { class: 'btn soft', onclick: () => editStay({ kind: 'hospital', start_date: picked }) }, '🏥 입원 기간'),
      h('button', { class: 'btn soft', onclick: () => editStay({ kind: 'care', start_date: picked }) }, '💗 조리원 기간'),
      h('button', { class: 'btn soft', onclick: birthSheet }, '🥳 출산일'),
      picked <= today && h('button', { class: 'btn soft', onclick: () => editMeasure({ date: picked }) }, '📏 키·몸무게'),
      picked <= today && h('button', { class: 'btn soft', onclick: () => editFirst(null, picked) }, '✨ 처음 한 순간')),
    picked <= today && h('button', { class: 'btn soft', onclick: () => attempt(async () => { day = picked; tab = 'today'; await refresh(); $('.daynav').scrollIntoView(); }) }, '이날 기록 전체 보기'),
    h('h2', {}, '모아보기'),
    h('div', { class: 'list' }, [['📏', '성장 그래프', growthSheet], ['✨', '처음 한 순간', firstsSheet], ['🥕', '먹어 본 재료', () => foodsSheet()]].map(([e, name, fn]) => h('button', { class: 'item', onclick: () => attempt(fn) }, em(e), h('span', { class: 'grow' }, name), h('span', { class: 'end' }, '›')))),
  ].filter(Boolean);
}

/* ---------- 패턴 ---------- */
const SPAN = { day: 1, week: 7, month: 30 };
const RING = { sleep: [122, 20], feed: [93, 30], diaper: [61, 28] };
const sticker = (x, y, emoji, size) => (PICTURES[emoji]
  ? svg('image', { href: PICTURES[emoji], x: x - size * 0.62, y: y - size * 0.62, width: size * 1.24, height: size * 1.24, class: 'sticker' })
  : svg('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'sticker', style: `font-size:${size}px` }, emoji));
let span = 'day', anchor = day, P = null;
const daysEnding = (end, n) => Array.from({ length: n }, (_, i) => { const d = shift(end, i - n + 1); return [parse(d).getTime(), parse(shift(d, 1)).getTime()]; });
// 하루가 끝나지 않은 오늘은 주간·월간 평균에서 뺀다.
const lastEnd = () => (span === 'day' ? ymd(Date.now()) : shift(ymd(Date.now()), -1));
async function loadStats() {
  if (anchor > lastEnd()) anchor = lastEnd();
  const key = span + anchor, n = SPAN[span], days = daysEnding(anchor, n), before = daysEnding(shift(anchor, -n), Math.max(n, 7));
  const recent = daysEnding(shift(ymd(Date.now()), -1), 7);
  const get = (a, b) => call('GET', `/stats?from=${a[0][0]}&to=${b.at(-1)[1]}`);
  const first = shift(anchor, 1 - n);
  const [ev, last, cal] = await Promise.all([get(before, days), get(recent, recent),
    span !== 'day' && call('GET', `/calendar?start=${first}&end=${anchor}&from=${days[0][0]}&to=${days.at(-1)[1]}`)]);
  const now = Date.now();
  const sum = (d) => ({ ...summarize(ev, d, now), beds: bedtimes(ev, d, now) });
  if (key === span + anchor) P = { key, periods: cal ? cal.periods : [], fevers: cal ? cal.events.filter((e) => e.type === 'temp' && e.amount >= 38).map((e) => ymd(e.start_at)) : [], cur: sum(days), prev: sum(before), recent: summarize(last, recent, now) };
}
function svg(tag, props, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  el.append(...kids.flat());
  return el;
}
const point = (r, turn) => [160 + r * Math.sin(turn * 2 * Math.PI), 160 - r * Math.cos(turn * 2 * Math.PI)];
function arc(r, a, b) {
  const [x, y] = point(r, a), [X, Y] = point(r, Math.min(b, a + 0.9999));
  return `M${x} ${y}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${X} ${Y}`;
}
const hourName = (n) => (n === 0 ? '밤 12시' : n === 12 ? '낮 12시' : `${n < 12 ? '오전' : '오후'} ${n % 12}시`);
function clock(s) {
  const isDay = span === 'day', from = s.rows[0].from, turn = (t) => (t - from) / DAY;
  const start = isDay ? '이모지나 색칠된 부분을 누르면 시간이 나와요' : '시간대를 누르면 자세히 나와요';
  const read = h('p', { class: 'read', role: 'status' }, start);
  const interactive = (el, text) => {
    const show = () => { read.replaceChildren(h('span', {}, text.split(' · ').map((x, i) => [i ? ' · ' : '', h('span', { style: 'white-space:nowrap' }, x)]).flat())); el.parentNode.querySelectorAll('.pick').forEach((x) => x.classList.remove('pick')); el.classList.add('pick'); };
    for (const type of ['pointerenter', 'click', 'focus']) el.addEventListener(type, show);
    el.setAttribute('tabindex', 0); el.setAttribute('role', 'img'); el.setAttribute('aria-label', text.replace(/[\uE000-\uE003]/g, '').trim());
    return el;
  };
  const marks = [];
  for (const [k, [r, w]] of Object.entries(RING)) marks.push(svg('circle', { cx: 160, cy: 160, r, class: `track ${isDay ? `tr-${k}` : ''}`, 'stroke-width': w }));
  if (isDay) {
    const row = s.rows[0];
    for (const [a, b, nap] of row.sleeps) marks.push(interactive(svg('path', { d: arc(RING.sleep[0], turn(a), turn(b)), class: `${nap ? 'c-nap' : 'c-sleep'} arc`, 'stroke-width': RING.sleep[1] }), `😴 ${nap ? '낮잠' : '밤잠'} ${hm(a)}–${hm(b)} · ${dur(b - a)}`));
    // 시침은 이모지보다 먼저 그려서, 이모지를 가리지 않게 한다.
    // 시침은 위쪽(밤 12시)을 보고 그린 뒤 지금 시각만큼 돌린다. 가운데 글자와 겹치지 않게 안쪽은 비운다.
    if (Date.now() < from + DAY && Date.now() >= from) marks.push(
      svg('defs', {}, svg('linearGradient', { id: 'hand', gradientUnits: 'userSpaceOnUse', x1: 160, y1: 100, x2: 160, y2: 34 }, svg('stop', { offset: 0, 'stop-color': '#ffe04a' }), svg('stop', { offset: 1, 'stop-color': '#ffc400' }))),
      svg('path', { d: 'M156.1 39.5Q160 33.5 163.9 39.5L172.6 53.5Q175.8 60 169 60L165.6 60L165.6 94A5.6 5.6 0 0 1 154.4 94L154.4 60L151 60Q144.2 60 147.4 53.5Z', transform: `rotate(${turn(Date.now()) * 360} 160 160)`, class: 'now' }));
    for (const [type, list, map] of [['feed', row.feeds, FEED], ['diaper', row.diapers, DIAPER]]) {
      // 시간이 붙어 있으면 안팎으로 엇갈리게 놓아 겹침을 줄인다.
      const near = type === 'feed' ? 45 * 60e3 : 65 * 60e3;
      let prev = -Infinity, side = 0;
      for (const e of [...list].sort((x, y) => x.start_at - y.start_at)) {
        side = e.start_at - prev < near ? (side === 1 ? -1 : 1) : 0;
        prev = e.start_at;
        const [x, y] = point(RING[type][0] + side * 7, turn(e.start_at)), [emoji, name] = map[e.subtype];
        marks.push(interactive(svg('g', {}, svg('circle', { cx: x, cy: y, r: 12, class: 'spot' }), sticker(x, y, emoji, type === 'feed' || e.subtype === 'both' ? 17 : 14)),
          `${emoji} ${hm(e.start_at)} · ${name}${e.amount ? ` ${e.amount}${type === 'feed' ? unit(e.subtype) : ''}` : ''}`));
      }
    }
  } else {
    s.hours.forEach((v, i) => {
      const share = { sleep: v.sleep, feed: s.fedDays ? v.feed / s.fedDays : 0, diaper: s.diaperDays ? v.diaper / s.diaperDays : 0 };
      const cells = Object.entries(RING).filter(([k]) => share[k] > 0.02).map(([k, [r, w]]) => {
        const pad = 1 / (2 * Math.PI * r), step = Math.min(4, Math.floor(share[k] * 5));
        return svg('path', { d: arc(r, i / 24 + pad, (i + 1) / 24 - pad), class: `c-${k === 'sleep' && v.nap > v.sleep / 2 ? 'nap' : k} arc`, 'stroke-width': w, 'stroke-opacity': [0.18, 0.36, 0.56, 0.78, 1][step] });
      });
      const text = `${hourName(i)}대 · 😴 평균 ${Math.round(v.sleep * 60)}분 · 🍼 ${s.fedDays}일 중 ${v.feed}일 · 💩 ${s.diaperDays}일 중 ${v.diaper}일`;
      marks.push(interactive(svg('g', {}, svg('path', { d: arc(88, i / 24, (i + 1) / 24), class: 'hit', 'stroke-width': 88 }), cells), text));
    });
  }
  const label = (x, y, t, cls = '') => svg('text', { x, y, 'text-anchor': 'middle', class: `hour ${cls}` }, t);
  const noon = (y, half) => svg('text', { x: 160, y, 'text-anchor': 'middle', class: 'hour' }, `${half} `, svg('tspan', { class: 'hour big' }, '12시'));
  // 1시간마다 숫자를 적고, 3시간마다 크게 쓴다. 12시와 6시는 오전·오후를 알 수 있게 따로 적는다.
  const hours = Array.from({ length: 24 }, (_, i) => i).filter((i) => i % 6).map((i) => { const [x, y] = point(144, i / 24); return label(x, y + 3.6, String(i % 12), i % 3 ? '' : 'big'); });
  return h('figure', { class: 'clock' },
    svg('svg', { viewBox: '-22 -22 364 364', role: 'group', 'aria-label': '24시간 원형 도표' }, marks,
      hours, label(160, -7, '🌙', 'sky'), noon(8, '오전'), label(160, 322, '☀️', 'sky'), noon(337, '오후'), label(310, 156, '오전'), label(310, 171, '6시', 'big'), label(10, 156, '오후'), label(10, 171, '6시', 'big'),
      svg('text', { x: 160, y: 157, 'text-anchor': 'middle', class: 'mid' }, isDay ? '하루' : '평균'), svg('text', { x: 160, y: 173, 'text-anchor': 'middle', class: 'mid2' }, s.slept ? `${(s.slept / 3600e3).toFixed(1)}시간 잠` : '')),
    h('figcaption', {}, read, h('div', { class: 'legend' }, h('span', {}, h('i', { class: 'c-sleep' }), '밤잠 ', h('i', { class: 'c-nap' }), '낮잠'), h('span', {}, !isDay && h('i', { class: 'c-feed' }), isDay && s.rows[0].feeds.length ? [['breast', '🍼 수유'], ['formula', `${CAN} 분유`], ['pumped', `${PUMPER} 유축 모유`], ['solid', '🥣 이유식']].filter(([k]) => s.rows[0].feeds.some((e) => e.subtype.startsWith(k))).map(([, x]) => x).join(' ') : '🍼 수유'), h('span', {}, !isDay && h('i', { class: 'c-diaper' }), isDay ? `💧 소변 💩 대변${s.rows[0].diapers.some((e) => e.subtype === 'both') ? ` ${BOTH} 둘 다` : ''}` : '💩 기저귀')),
      !isDay && h('p', { class: 'sub' }, '색이 진할수록 그 시간에 자주 먹고, 자고, 갈았어요.')));
}
function viewStats() {
  const { cur, prev } = P, end = lastEnd(), n = SPAN[span], first = shift(anchor, 1 - n);
  const go = (fn) => attempt(async () => { fn(); await refresh(); });
  const short = (d) => `${parse(d).getMonth() + 1}/${parse(d).getDate()}`;
  const title = span === 'day' ? (anchor === ymd(Date.now()) ? '오늘' : dayName(anchor)) : `${short(first)} ~ ${short(anchor)}`;
  const versus = { day: '앞선 7일 평균', week: '그 전 7일', month: '그 전 30일' }[span];
  const live = span === 'day' && anchor === ymd(Date.now());
  const one = (v) => String(Math.round(v * 10) / 10);
  const stat = (e, name, key, f) => {
    if (cur[key] === null) return null;
    let cmp = live ? '아직 하루가 안 끝났어요' : `${versus} 기록 없음`;
    if (!live && prev[key] !== null) {
      const diff = Math.abs(cur[key] - prev[key]);
      cmp = f(diff) === f(0) ? `${versus}과 비슷해요` : `${cur[key] > prev[key] ? '▲' : '▼'} ${f(diff)} (${versus}보다)`;
    }
    return h('div', { class: 'item' }, em(e), h('span', { class: 'grow' }, h('span', { class: 'topic' }, name), h('span', { class: 'sub line' }, cmp)), h('b', {}, f(cur[key])));
  };
  const times = (v) => `${one(v)}번`, mls = (v) => `${Math.round(v)}ml`;
  const stats = [stat('🍼', '수유 횟수 (전체)', 'feeds', times),
    stat('🍼', '모유 직접', 'nursed', times), stat(CAN, '분유 횟수', 'formula', times), stat(CAN, '분유량', 'formulaMl', mls), stat(PUMPER, '유축 모유 먹은 양', 'bottleMl', mls), stat(PUMPER, '유축 횟수', 'pumps', times), stat(PUMPER, '유축한 양', 'pumpMl', mls), stat('🥣', '이유식 양', 'solidG', (v) => `${Math.round(v)}g`), stat('⏱️', '수유 간격', 'gap', dur), stat('😴', '수면 (전체)', 'slept', dur), stat('🌙', '밤잠', 'night', dur), stat('☀️', '낮잠', 'nap', dur), stat('💧', '소변 기저귀', 'wet', times), stat('💩', '기저귀 (전체)', 'diapers', times)].filter(Boolean);
  const steady = span !== 'day' && cur.fedDays >= 3 ? cur.hours.map((v, i) => [v.feed / cur.fedDays, i]).filter(([x]) => x >= 0.7).map(([, i]) => hourName(i)) : null;
  return [
    h('h1', {}, '패턴'),
    h('div', { class: 'seg', role: 'group', 'aria-label': '기간' }, [['day', '하루'], ['week', '일주일'], ['month', '한 달']].map(([k, l]) => h('button', { 'aria-pressed': String(span === k), onclick: () => go(() => { span = k; anchor = lastEnd(); }) }, l))),
    h('div', { class: 'row daynav' }, h('button', { 'aria-label': '이전', onclick: () => go(() => { anchor = shift(anchor, -n); }) }, '‹'), h('h2', {}, title), h('button', { 'aria-label': '다음', disabled: anchor >= end, onclick: () => go(() => { anchor = shift(anchor, n); }) }, '›')),
    stats.length ? clock(cur) : h('p', { class: 'empty' }, span === 'day' ? '이날은 수유·수면·기저귀 기록이 없어요' : '아직 모인 기록이 없어요. 오늘 기록은 내일부터 여기에 들어가요'),
    steady && h('div', { class: 'card' }, h('b', {}, steady.length ? '🔁 수유 시간이 잘 맞아요' : '🔁 아직 일정한 수유 시간이 없어요'), h('p', { class: 'sub' }, steady.length ? `10일 중 7일 이상 먹는 시간대: ${steady.join(', ')}` : '시간대가 날마다 달라요. 어린 아기일수록 자연스러운 일이에요.')),
    ...(span !== 'day' && stats.length ? viewReport() : []),
    stats.length && h('h2', {}, span === 'day' ? '이날 합계' : '하루 평균'),
    stats.length && h('div', { class: 'list sums' }, stats),
    ...viewTips(),
    span !== 'day' && stats.length && h('h2', {}, '날짜별'),
    span !== 'day' && stats.length && h('div', { class: 'list scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['날짜', '수유', '양', '수면', '기저귀'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, [...cur.rows].reverse().map((r) => h('tr', {}, h('th', { scope: 'row' }, short(ymd(r.from))), h('td', {}, r.feeds.length ? `${r.feeds.length}번` : '–'), h('td', {}, r.ml ? `${r.ml}ml` : '–'), h('td', {}, r.slept ? `${(r.slept / 3600e3).toFixed(1)}시간` : '–'), h('td', {}, r.diapers.length ? `${r.diapers.length}번` : '–')))))),
  ].filter(Boolean);
}
// 성장 해석에 쓰는 나이(일). 이른둥이는 교정 나이.
function ageOn(date) {
  const { birth, due } = S.baby;
  return growthDays(daysBetween(birth, date), due ? daysBetween(birth, due) : 0);
}
const ageText = (d) => (d < 0 ? '예정일 전' : `${Math.floor(d / 7)}주${d % 7 ? ` ${d % 7}일` : ''}`);
const LEVEL = { growth: ['🌱', '성장 변화일 수 있어요'], watch: ['👀', '지켜봐 주세요'], check: ['🩺', '확인이 필요해요'] };
const why = (w) => w && h('span', { class: `why l-${w.level}` }, h('b', {}, `${LEVEL[w.level][0]} ${LEVEL[w.level][1]}`), w.text);
function viewReport() {
  const sickOn = (t) => { const d = ymd(t); return P.periods.some((p) => inPeriod(p, d)) || P.fevers.includes(d); };
  const r = report(P.cur, P.prev, { ageAt: (t) => ageOn(ymd(t)), sickAt: sickOn }), title = span === 'week' ? '📋 일주일 리포트' : '📋 한 달 리포트', before = span === 'week' ? '그 전 7일' : '그 전 30일';
  if (!r.ready) return [h('h2', {}, title), h('div', { class: 'card' }, h('b', {}, '기록을 모으는 중이에요'), h('p', { class: 'sub' }, `수유와 수면을 모두 적은 날이 ${MIN_REPORT_DAYS}일 이상이면 리포트가 나와요. 지금은 ${r.recorded}일이에요.`))];
  const off = r.off.filter((d) => d.recorded), count = (l) => off.filter((d) => d.level === l).length;
  const good = r.recorded - off.length, parts = ['growth', 'watch', 'check'].filter(count).map((l) => `${LEVEL[l][0]} ${{ growth: '성장 변화', watch: '지켜볼 날', check: '확인할 날' }[l]} ${count(l)}일`);
  const age = ageOn(anchor), guide = stage(age);
  const icon = { feed: '🍼', formula: CAN, gap: '⏱️', night: '🌙', nap: '☀️', bed: '🛏️', wet: '💧' };
  const open = (d) => attempt(async () => { span = 'day'; anchor = d; await refresh(); scrollTo(0, 0); });
  const rows = [...r.off].reverse().map((d) => {
    const date = ymd(d.from), sick = P.periods.some((p) => inPeriod(p, date));
    return h('button', { class: 'item', onclick: () => open(date) }, em(sick ? '🤒' : d.level ? LEVEL[d.level][0] : '📌'),
      h('span', { class: 'grow' }, h('b', { class: 'date' }, dayName(date)), sick && h('span', { class: 'sub' }, ' · 아픈 날'), d.notes.flatMap((n) => [h('span', { class: 'line' }, n.text), why(n.why)])), h('span', { class: 'end' }, '›'));
  });
  return [
    h('h2', {}, title),
    h('div', { class: 'card' }, h('b', {}, r.off.length ? `기록한 ${r.recorded}일 중 ${good}일은 보통 날과 비슷했어요` : '모든 날이 비슷하게 잘 지켜졌어요'),
      parts.length && h('p', { class: 'parts' }, parts.join('  ')),
      h('p', { class: 'sub' }, `보통 날은 이 기간의 중간값이에요.${r.missing ? ` 수유나 수면 기록이 없는 날이 ${r.missing}일 있어요.` : ''}`)),
    guide.length && h('div', { class: 'card stage' }, h('b', {}, `🌱 ${ageText(age)}에 흔한 변화`), guide.map((g) => h('p', {}, g)), age !== daysBetween(S.baby.birth, anchor) && h('p', { class: 'sub' }, '일찍 태어나서 교정 주수로 봤어요.')),
    h('p', { class: 'f-title rep' }, `${before}과 달라진 점`),
    h('div', { class: 'list' }, r.changes.length ? r.changes.map((c) => h('div', { class: 'item' }, em(icon[c.emoji]), h('span', { class: 'grow text' }, c.text, why(c.why)))) : h('p', { class: 'empty' }, r.enough ? '크게 달라진 점이 없어요' : '비교할 앞 기간의 기록이 부족해요')),
    rows.length && h('p', { class: 'f-title rep' }, '보통과 달랐던 날'),
    rows.length && h('div', { class: 'list' }, rows.slice(0, 5), rows.length > 5 && h('details', {}, h('summary', {}, `${rows.length - 5}일 더 보기`), rows.slice(5))),
    rows.length && h('p', { class: 'sub', style: 'margin:8px 4px 0' }, '기록을 빠뜨린 날도 다르게 보일 수 있어요. 날짜를 누르면 그날 도표가 열려요.'),
    h('p', { class: 'sub', style: 'margin:8px 4px 0' }, '주수에 흔한 변화를 바탕으로 한 참고용 해석이고 진단이 아니에요. 걱정되면 해석과 상관없이 소아과에 물어보세요.'),
  ].filter(Boolean);
}
function viewTips() {
  const { birth, weight, weight_date: at } = S.baby, today = ymd(Date.now()), months = ageMonths(birth, today);
  if (months < 0) return [];
  const mark = { ok: '✅', low: '🔎', high: '🔎', info: '💬', weight: '⚖️' };
  const old = weight && months < 6 && !P.recent.breast && daysBetween(at, today) > 21;
  return [h('h2', {}, `💡 ${months}개월 Tip`),
    ...tips({ months, days: daysBetween(birth, today), weight }, P.recent).map((t) => h(t.state === 'weight' ? 'button' : 'div', { class: `card tip t-${t.kind}`, onclick: t.state === 'weight' ? () => editMeasure({ date: ymd(Date.now()) }) : null }, em(mark[t.state]), h('span', { class: 'grow' }, h('b', {}, t.title), h('br'), t.body))),
    old && h('button', { class: 'card tip t-note', onclick: () => editMeasure({ date: ymd(Date.now()) }) }, em('⚖️'), h('span', { class: 'grow' }, h('b', {}, '체중을 새로 재 주세요'), h('br'), `${dayName(at)}에 잰 ${weight}kg으로 계산했어요.`)),
    h('p', { class: 'sub', style: 'margin-top:10px' }, '최근 7일(오늘 제외) 기록과 비교했어요. 미국소아과학회·미국 CDC·미국수면의학회의 일반 기준이라 진단이 아니에요. 잘 먹지 않거나 처지고, 소변이 줄거나 체중이 늘지 않으면 소아과에 가 주세요.')].filter(Boolean);
}

/* ---------- 입력 창 ---------- */
const uuid = () => crypto.randomUUID();
const field = (label, input) => h('label', { class: 'f' }, h('span', {}, label), input);
function openSheet(title, content, { save, remove, saveLabel = '저장' } = {}) {
  const err = h('p', { class: 'err', role: 'alert' });
  let busy = false;
  const run = async (fn) => {
    if (busy) return;
    busy = true; err.textContent = '';
    try { await fn(); $('#sheet').close(); } catch (e) { err.textContent = e.message; } finally { busy = false; }
  };
  const form = h('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); if (save) run(save); } },
    h('div', { class: 'bar' }, h('button', { type: 'button', class: 'link', onclick: () => $('#sheet').close() }, save ? '취소' : '닫기'), h('b', {}, title), save ? h('button', { class: 'link save' }, saveLabel) : h('span')),
    content, err,
    save && h('button', { class: 'btn' }, saveLabel),
    remove && h('button', { type: 'button', class: 'btn soft danger', onclick: () => run(remove) }, '삭제'));
  $('#sheet').replaceChildren(form);
  if (!$('#sheet').open) $('#sheet').showModal();
}
function choices(map, value, onpick) {
  const box = h('div', { class: 'choices' });
  const draw = () => box.replaceChildren(...Object.entries(map).map(([k, [e, name]]) => h('button', { type: 'button', 'aria-pressed': String(k === value), onclick: () => { value = k; draw(); onpick(k); } }, h('span', { 'aria-hidden': 'true' }, e), name)));
  draw();
  return box;
}
function stepper(value, step, base, digits, label) {
  const input = h('input', { inputmode: 'decimal', 'aria-label': label, placeholder: base.toFixed(digits), value: value ?? '' });
  const add = (n) => { const v = parseFloat(input.value.replace(',', '.')); input.value = Number.isFinite(v) ? Math.max(0, v + n).toFixed(digits) : base.toFixed(digits); input.dispatchEvent(new Event('input')); };
  return { input, el: h('div', { class: 'step' }, h('button', { type: 'button', 'aria-label': '줄이기', onclick: () => add(-step) }, '−'), input, h('button', { type: 'button', 'aria-label': '늘리기', onclick: () => add(step) }, '+')) };
}
function editEvent(type, ev) {
  if (type === 'first') return editFirst(ev);
  if (type === 'med') return editMeds(ev);
  const defaultTime = day === ymd(Date.now()) || tab !== 'today' ? Date.now() : parse(day).getTime() + 12 * 3600e3;
  const start = h('input', { type: 'datetime-local', value: local(ev?.start_at ?? defaultTime) });
  const note = h('textarea', { maxlength: 1000, placeholder: { visit: '진단, 처방받은 약, 다음 진료일', note: '구토, 발진, 오늘 처음 한 일 등' }[type] || '' });
  note.value = ev?.note || '';
  const parts = [], b = { type, subtype: ev?.subtype ?? null };
  const at = (input, label) => { const t = new Date(input.value).getTime(); if (!Number.isFinite(t)) throw new Error(`${label}을 입력해 주세요`); return t; };
  let extra = () => ({}), each = null; // each: 한 번에 여러 개를 저장할 때 각각의 내용
  if (type === 'feed') {
    let mode = S.baby.feeding;
    const last = S.latest.feed?.subtype;
    b.subtype ??= FEED_BY_MODE[mode].includes(last) ? last : FEED_BY_MODE[mode][0];
    const amount = stepper(ev ? (ev.subtype === 'solid' ? null : ev.amount) : lastAmount('formula'), 10, 100, 0, '양(ml)');
    const grams = stepper(ev ? (ev.subtype === 'solid' ? ev.amount : null) : lastAmount('solid'), 10, 50, 0, '양(g)');
    const mins = stepper(ev?.end_at ? Math.round((ev.end_at - ev.start_at) / 60e3) : null, 5, 10, 0, '먹은 시간(분)');
    const milk = milkFrom(ev), aBox = h('div', {}, field('양 (ml)', amount.el), milk.el), solid = solidFields(ev, (g) => { grams.input.value = g; }), gBox = h('div', {}, solid.el, field('모두 먹은 양 (g)', grams.el)), mBox = h('div', {}, field('먹은 시간 (분, 비워도 돼요)', mins.el));
    const breast = () => b.subtype.startsWith('breast');
    const sync = () => { milk.el.hidden = b.subtype !== 'pumped'; aBox.hidden = breast() || b.subtype === 'solid'; gBox.hidden = b.subtype !== 'solid'; if (!gBox.hidden) solid.load(); };
    sync();
    const box = h('div'), seg = h('div', { class: 'seg', role: 'group', 'aria-label': '수유 방식' });
    const draw = () => {
      const keys = FEED_BY_MODE[mode];
      if (!keys.includes(b.subtype) && !ev) b.subtype = keys[0];
      // 지난 기록을 고칠 때는 지금 방식에 없는 종류도 보여준다.
      box.replaceChildren(choices(Object.fromEntries(Object.entries(FEED).filter(([k]) => keys.includes(k) || k === ev?.subtype)), b.subtype, (k) => { b.subtype = k; sync(); }));
      seg.replaceChildren(...Object.entries(MODES).map(([k, [, name]]) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => attempt(async () => { await call('PUT', '/feeding', { feeding: k }); mode = S.baby.feeding = k; draw(); }) }, name)));
      sync();
    };
    draw();
    const timerBtn = !ev && !S.timer && h('button', { type: 'button', class: 'btn soft start', onclick: () => attempt(async () => {
      $('#sheet').close();
      try { await call('POST', '/timer', { action: 'start', subtype: b.subtype }); } finally { tab = 'today'; await refresh(); scrollTo(0, 0); }
    }) }, '⏱️ 지금부터 시간 재기');
    parts.push(!ev && seg, box, timerBtn, timerBtn && h('p', { class: 'or' }, '이미 먹었다면 아래에 적어 주세요'), aBox, gBox, mBox);
    extra = (t) => {
      const n = parseFloat(mins.input.value);
      const end_at = n > 0 ? t + Math.round(n * 60e3) : null;
      return breast() ? { end_at } : { end_at, detail: b.subtype === 'solid' ? solid.value() : b.subtype === 'pumped' ? milk.value() : null, amount: (b.subtype === 'solid' ? grams : amount).input.value };
    };
  }
  if (type === 'pump') {
    b.subtype ??= 'pump';
    const amount = stepper(ev?.amount, 10, 80, 0, '유축량(ml)');
    const mins = stepper(ev?.end_at ? Math.round((ev.end_at - ev.start_at) / 60e3) : null, 5, 15, 0, '걸린 시간(분)');
    let store = detailOf(ev || S.latest.pump).store || 'fridge';
    if (!ev && store === 'none') store = 'fridge'; // 지난번에 바로 먹였어도 다음 유축은 보관으로 시작한다
    parts.push(choices(PUMP, b.subtype, (k) => { b.subtype = k; }), field('유축량 (ml)', amount.el), h('p', { class: 'f-title' }, '어디에 보관했나요?'), choices({ ...PLACE, none: ['🍼', '보관 안 함'] }, store, (k) => { store = k; }), field('걸린 시간 (분, 비워도 돼요)', mins.el));
    extra = (t) => { const n = parseFloat(mins.input.value); return { amount: amount.input.value, detail: { store }, end_at: n > 0 ? t + Math.round(n * 60e3) : null }; };
  }
  if (type === 'stash') {
    const amount = stepper(ev.amount, 10, 50, 0, '양(ml)');
    parts.push(h('p', { class: 'hint' }, describe(ev).main), field('양 (ml)', amount.el));
    extra = () => ({ amount: amount.input.value, detail: detailOf(ev) });
  }
  if (type === 'diaper') {
    const d = { ...detailOf(ev) }, hint = h('p', { class: 'hint', role: 'status' });
    const warn = () => { const w = stoolHint(d, new Date(start.value).getTime() || Date.now()); hint.hidden = !w; hint.textContent = w?.text || ''; };
    const more = h('div', { class: 'more', hidden: !(d.color || d.texture) }, h('p', { class: 'f-title' }, '색'), chips(COLOR, d.color ? [d.color] : [], false, ([k]) => { d.color = k; warn(); }), h('p', { class: 'f-title' }, '묽기'), chips(TEXTURE, d.texture ? [d.texture] : [], false, ([k]) => { d.texture = k; warn(); }), hint);
    const plus = h('button', { type: 'button', class: 'btn soft', onclick: () => { more.hidden = false; plus.hidden = true; } }, '+ 색과 묽기 적기'), sub = h('p', { class: 'or' }, '평소와 같으면 안 적어도 돼요');
    const box = h('div', {}, plus, sub, more), sync = () => { box.hidden = !b.subtype || b.subtype === 'pee'; };
    plus.hidden = !more.hidden; warn(); sync();
    parts.push(choices(DIAPER, b.subtype, (k) => { b.subtype = k; sync(); }), box);
    extra = () => ({ detail: b.subtype === 'pee' ? null : d });
  }
  if (type === 'supp') {
    const last = S.latest.supp, gave = last && ymd(last.start_at) === ymd(Date.now());
    const title = h('input', { maxlength: ev ? 100 : 300, value: ev ? ev.title : gave ? '' : last?.title || '비타민D', placeholder: '예: 비타민D, 유산균' });
    if (!ev && gave) {
      const today = day === ymd(Date.now()) ? S.events.filter((e) => e.type === 'supp') : [];
      parts.push(h('p', { class: 'hint' }, `오늘 이미 먹였어요: ${(today.length ? today : [last]).map((e) => `${e.title} ${hm(e.start_at)}`).join(', ')}. 또 먹였다면 그대로 더 기록할 수 있어요.`));
    }
    // 새로 적을 때는 여러 개를 고를 수 있고, 하나씩 따로 저장한다. 고칠 때는 하나만 고른다.
    const box = h('div'), names = () => (ev ? [title.value.trim()].filter(Boolean) : splitFoods(title.value));
    const draw = () => box.replaceChildren(chips(Object.fromEntries(SUPPS.map((x) => [x, x])), names().filter((x) => SUPPS.includes(x)), !ev, (on) => {
      title.value = ev ? on[0] || '' : [...names().filter((x) => !SUPPS.includes(x) || on.includes(x)), ...on.filter((x) => !names().includes(x))].join(', '); draw();
    }));
    title.addEventListener('input', draw); draw();
    parts.push(!ev && h('p', { class: 'f-title' }, '먹인 것을 모두 골라 주세요'), box, field(ev ? '영양제 이름' : '영양제 이름 (쉼표로 나눠 적어요)', title));
    extra = () => ({ title: title.value });
    if (!ev) each = () => {
      const list = names();
      if (!list.length) throw new Error('영양제를 골라 주세요');
      if (list.length > 10) throw new Error('한 번에 10개까지 적을 수 있어요');
      return list.map((x) => ({ title: x }));
    };
  }
  if (type === 'tummy') {
    const mins = stepper(ev?.end_at ? Math.round((ev.end_at - ev.start_at) / 60e3) : null, 1, 3, 0, '한 시간(분)');
    parts.push(field('몇 분 했나요? (비워도 돼요)', mins.el));
    extra = (t) => { const n = parseFloat(mins.input.value); return { end_at: n > 0 ? t + Math.round(n * 60e3) : null }; };
  }
  if (type === 'temp') {
    const temp = stepper(ev?.amount?.toFixed(1), 0.1, 37, 1, '체온');
    const hint = h('p', { class: 'hint', hidden: true });
    const check = () => {
      const v = parseFloat(temp.input.value.replace(',', '.')), born = parse(S.baby.birth);
      const young = Date.now() < new Date(born.getFullYear(), born.getMonth() + 3, born.getDate()).getTime();
      hint.hidden = !(v >= 38);
      hint.textContent = young ? '3개월 미만 아기는 38° 이상이면 바로 진료를 받아야 해요. 지금 병원이나 119에 문의하세요.' : '38° 이상이에요. 아이가 처지거나 잘 먹지 못하면 병원에 문의하세요.';
    };
    temp.input.addEventListener('input', check); check();
    parts.push(field('체온 (°C)', temp.el), hint);
    extra = () => ({ amount: temp.input.value });
  }
  if (type === 'visit') {
    const title = h('input', { maxlength: 100, value: ev?.title || '', placeholder: '예: 튼튼소아과' });
    parts.push(field('병원 이름', title));
    extra = () => ({ title: title.value });
  }
  if (type === 'note') parts.push(field('내용', note));
  parts.push(field(type === 'sleep' ? '잠든 시간' : '시간', start));
  if (type === 'sleep') {
    const end = h('input', { type: 'datetime-local', value: ev?.end_at ? local(ev.end_at) : '' });
    parts.push(field('깬 시간 (비워두면 자는 중)', end));
    extra = () => ({ end_at: end.value ? at(end, '깬 시간') : null });
  }
  if (type !== 'note') parts.push(field('메모', note));

  const id = ev?.id || uuid(), ids = [id]; // 저장이 끊겨 다시 눌러도 같은 id라 두 번 들어가지 않는다
  openSheet(`${KIND[type][0]} ${KIND[type][1]}`, parts, {
    save: async () => {
      if (type === 'diaper' && !b.subtype) throw new Error('종류를 골라 주세요');
      const t = at(start, '시간');
      const list = each ? each() : [{}];
      for (const [i, more] of list.entries()) await call('PUT', `/events/${ids[i] ??= uuid()}`, { ...b, start_at: t, note: note.value, ...extra(t), ...more });
      await refresh();
      if (ev) toast('수정했어요');
      else toast(list.length > 1 ? `${list.length}개 기록했어요` : '기록했어요', '실행 취소', async () => { for (const x of ids) await call('DELETE', `/events/${x}`); await refresh(); });
    },
    remove: ev && (async () => {
      await call('DELETE', `/events/${id}`); await refresh();
      toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/events/${id}`, ev); await refresh(); });
    }),
  });
}
/* ---------- 보관 모유 ---------- */
const stashOf = (place) => S.stash.filter((b) => b.place === place);
const mlSum = (list) => Math.round(list.reduce((a, b) => a + b.ml, 0) * 10) / 10;
const serverNow = () => Date.now() + skew;
function leftText(b) {
  const ms = b.until - serverNow();
  if (ms <= 0) return '기한 지남';
  if (ms < DAY) return ms < 3600e3 ? '1시간도 안 남음' : `${Math.floor(ms / 3600e3)}시간 남음`;
  const d = Math.floor((ms + 3600e3) / DAY); // 방금 넣은 모유가 하루 적게 보이지 않게
  return d < 60 ? `${d}일 남음` : `약 ${Math.round(d / 30)}개월 남음`;
}
const soon = (b) => b.until - serverNow() < DAY;
// 먹인 유축 모유를 어디서 꺼냈는지. 고르지 않아도 되게 남은 것이 있는 곳을 먼저 골라 둔다.
function milkFrom(ev) {
  const d = detailOf(ev);
  let from = d.from || (!ev && (stashOf('fridge').length ? 'fridge' : stashOf('freezer').length ? 'freezer' : 'none'));
  const name = (k) => [PLACE[k][0], `${PLACE[k][1]} ${mlSum(stashOf(k))}ml`];
  return {
    el: h('div', {}, h('p', { class: 'f-title' }, '어떤 모유를 먹였나요?'), choices({ fridge: name('fridge'), freezer: name('freezer'), none: ['🍼', '방금 유축'] }, from, (k) => { from = k; })),
    value: () => (from ? { from, batch: from === d.from ? d.batch : null } : null),
  };
}
function stashCard() {
  if (S.baby.feeding === 'formula' && !S.stash.length) return null;
  const late = S.stash.filter((b) => b.until <= serverNow()), near = S.stash.filter((b) => soon(b) && !late.includes(b));
  return h('button', { class: 'card stash', onclick: stashSheet }, em('🥛'), h('span', { class: 'grow' }, h('b', {}, '보관 중인 모유'), h('span', { class: 'sub line' }, S.stash.length ? `냉장 ${mlSum(stashOf('fridge'))}ml · 냉동 ${mlSum(stashOf('freezer'))}ml` : '유축을 기록하면 여기에 모여요'),
    late.length > 0 && h('span', { class: 'hot small line' }, `기한 지난 모유 ${mlSum(late)}ml`), near.length > 0 && h('span', { class: 'hot small line' }, `하루 안에 먹일 모유 ${mlSum(near)}ml`)), h('strong', {}, `${mlSum(S.stash)}ml`));
}
function stashSheet() {
  const group = (k) => { const list = stashOf(k); return [h('div', { class: 'row pool' }, h('h2', {}, `${PLACE[k][0]} ${PLACE[k][1]}실`), h('b', {}, `${mlSum(list)}ml`)),
    h('div', { class: 'list flat' }, list.length ? list.map((b) => h('button', { type: 'button', class: 'item k-pump', onclick: () => batchSheet(b) }, em(PUMPER), h('span', { class: 'grow' }, h('b', {}, `${b.ml}ml`), h('span', { class: 'sub line' }, `${dayName(ymd(b.at))} ${hm(b.at)} 유축${b.thawed ? ' · 녹인 모유' : ''}`)), h('span', { class: `end ${soon(b) ? 'hot' : ''}` }, leftText(b)))) : h('p', { class: 'empty' }, '없어요'))]; };
  openSheet('🥛 보관 중인 모유', h('div', { class: 'stashes' }, h('p', { class: 'total' }, `모두 ${mlSum(S.stash)}ml`), ...group('fridge'), ...group('freezer'),
    h('button', { type: 'button', class: 'btn', onclick: () => editEvent('pump') }, `유축 기록하기`),
    h('p', { class: 'sub fine' }, '모유를 누르면 먹이거나, 옮기거나, 버린 것을 적을 수 있어요. 기한은 냉장 4일, 냉동 6개월, 녹인 모유 24시간으로 계산해요. 일찍 태어났거나 아픈 아기는 병원에서 알려준 기한을 따라 주세요.')));
}
function batchSheet(b) {
  const cold = b.place === 'fridge', id = uuid(), amount = stepper(b.ml, 10, b.ml, 0, '양(ml)');
  const acts = { feed: ['🍼', '먹였어요'], ...(!b.thawed && { move: cold ? ['🧊', '냉동실로'] : ['🥛', '냉장실에서 녹이기'] }), discard: ['🗑️', '버렸어요'] };
  let act = 'feed';
  const start = h('input', { type: 'datetime-local', value: local(Date.now()) });
  openSheet(`${PLACE[b.place][0]} ${b.ml}ml`, [
    h('p', { class: `hint ${soon(b) ? 'hot' : ''}` }, `${dayName(ymd(b.at))} ${hm(b.at)}에 유축 · ${PLACE[b.place][1]}${b.thawed ? ' (녹인 모유)' : ''} · ${leftText(b)}`),
    choices(acts, act, (k) => { act = k; }), field('양 (ml)', amount.el), field('시간', start),
  ], { save: async () => {
    const ml = parseFloat(amount.input.value.replace(',', '.')), t = new Date(start.value).getTime();
    if (!(ml > 0)) throw new Error('양을 입력해 주세요');
    if (ml > b.ml) throw new Error(`이 모유는 ${b.ml}ml 남아 있어요`);
    if (!Number.isFinite(t)) throw new Error('시간을 입력해 주세요');
    if (t < Math.floor(b.at / 60e3) * 60e3) throw new Error('유축한 시간보다 빨라요');
    const at = Math.max(t, b.at);
    await call('PUT', `/events/${id}`, act === 'feed' ? { type: 'feed', subtype: 'pumped', start_at: at, amount: ml, detail: { from: b.place, batch: b.id } } : { type: 'stash', subtype: act, start_at: at, amount: ml, detail: { place: b.place, batch: b.id } });
    await refresh();
    toast(`${ml}ml ${{ feed: '먹인 것으로', move: '옮긴 것으로', discard: '버린 것으로' }[act]} 기록했어요`, '실행 취소', async () => { await call('DELETE', `/events/${id}`); await refresh(); });
  } });
}
// 시작할 때 못 누른 잠과 수유를 나중에 적는다. 아직 하는 중이면 적은 시간부터 타이머가 이어진다.
function lateSheet(kind = 'sleep') {
  const open = S.latest.sleep && !S.latest.sleep.end_at ? S.latest.sleep : null, timer = S.timer;
  const body = h('div', { class: 'late' }), id = uuid();
  let going = true, subtype = S.latest.feed?.subtype, save;
  const kinds = FEED_BY_MODE[S.baby.feeding];
  if (!kinds.includes(subtype)) subtype = kinds[0];
  const read = (input, label) => { const t = new Date(input.value).getTime(); if (!Number.isFinite(t)) throw new Error(`${label}을 입력해 주세요`); return t; };
  const draw = () => {
    const sleep = kind === 'sleep', running = sleep ? open : going && timer;
    const first = running ? (sleep ? open.start_at : timer.started_at) : Date.now() - (sleep ? 30 : 5) * 60e3;
    const start = h('input', { type: 'datetime-local', value: local(first) }), end = h('input', { type: 'datetime-local', value: local(Date.now()) });
    const len = h('p', { class: 'or', role: 'status' }), quickBox = h('div');
    const show = () => { const ms = (going ? Date.now() : new Date(end.value).getTime()) - new Date(start.value).getTime(); len.textContent = !Number.isFinite(ms) ? '' : ms < 0 ? '시간을 다시 확인해 주세요' : `${dur(ms)}${going ? '째' : ' 동안'} ${sleep ? (going ? '자는 중' : '잤어요') : going ? '먹는 중' : '먹었어요'}`; };
    const quicks = (on) => quickBox.replaceChildren(chips(sleep ? { 10: '10분 전', 30: '30분 전', 60: '1시간 전', 120: '2시간 전' } : { 1: '1분 전', 3: '3분 전', 5: '5분 전', 10: '10분 전' }, on, false, ([m]) => { if (m) { start.value = local(Date.now() - m * 60e3); show(); } }));
    quicks(running ? [] : [sleep ? '30' : '5']);
    start.addEventListener('input', () => { quicks([]); show(); }); end.addEventListener('input', show); show();
    const amount = stepper(lastAmount(subtype), 10, subtype === 'solid' ? 50 : 100, 0, `양(${unit(subtype)})`), breast = subtype.startsWith('breast');
    body.replaceChildren(...[
      choices({ sleep: ['😴', '잠'], feed: ['🍼', '수유'] }, kind, (k) => { kind = k; draw(); }),
      h('div', { class: 'seg', role: 'group', 'aria-label': '지금 상태' }, [[true, sleep ? '아직 자는 중' : '아직 먹는 중'], [false, sleep ? '이미 일어났어요' : '다 먹었어요']].map(([v, name]) => h('button', { type: 'button', 'aria-pressed': String(going === v), onclick: () => { going = v; draw(); } }, name))),
      running && h('p', { class: 'hint' }, `지금 ${hm(first)}부터 재고 있어요. 시간을 바꾸면 그 기록이 고쳐져요.`),
      !sleep && !running && choices(Object.fromEntries(Object.entries(FEED).filter(([k]) => kinds.includes(k))), subtype, (k) => { subtype = k; draw(); }),
      h('p', { class: 'f-title' }, sleep ? '언제 잠들었나요?' : '언제 먹기 시작했나요?'), quickBox,
      field(sleep ? '잠든 시간' : '시작 시간', start), !going && field(sleep ? '깬 시간' : '다 먹은 시간', end),
      !sleep && !going && !breast && field(`양 (${unit(subtype)}, 비워도 돼요)`, amount.el), len,
    ].filter(Boolean));
    save = async () => {
      const from = read(start, '시작 시간'), to = going ? null : read(end, '끝난 시간'), now = Date.now();
      if (from > now) throw new Error('아직 오지 않은 시간은 기록할 수 없어요');
      if (to !== null && to <= from) throw new Error('끝난 시간이 시작보다 빨라요');
      if (going && now - from > DAY) throw new Error('24시간이 넘었어요. 시작 시간을 확인해 주세요');
      if (sleep) {
        // 자는 중인 기록보다 먼저 끝난 잠이면 따로 남기고, 아니면 그 기록을 고친다.
        const fix = open && !(to !== null && to <= open.start_at) ? open : null;
        const clash = [S.latest.sleep, ...S.events].find((e) => e?.type === 'sleep' && e.id !== fix?.id && from < (e.end_at || Infinity) && e.start_at < (to ?? Infinity));
        if (clash) throw new Error(`${hm(clash.start_at)}~${clash.end_at ? hm(clash.end_at) : '지금'} 잔 기록과 겹쳐요. 시간을 확인해 주세요`);
        await call('PUT', `/events/${fix?.id || id}`, fix ? { ...fix, start_at: from, end_at: to } : { type: 'sleep', start_at: from, end_at: to });
      } else if (!going) await call('PUT', `/events/${id}`, { type: 'feed', subtype, start_at: from, end_at: to, amount: breast ? null : amount.input.value });
      else if (timer) await call('POST', '/timer', { action: 'shift', id: timer.event_id, started_at: from });
      else await call('POST', '/timer', { action: 'start', subtype, started_at: from });
      await refresh();
      toast(going ? `${hm(from)}부터 ${sleep ? '자는' : '먹는'} 중으로 기록했어요` : `${hm(from)}~${hm(to)} ${sleep ? '잠을' : '수유를'} 기록했어요`);
    };
  };
  draw();
  openSheet('⏰ 깜빡한 시간 적기', body, { save: () => save() });
}
// 눌러서 고르고, 다시 누르면 풀리는 작은 버튼들
function chips(map, chosen, multi, onpick) {
  let on = [...chosen];
  const box = h('div', { class: 'chips' });
  const draw = () => box.replaceChildren(...Object.entries(map).map(([k, name]) => h('button', { type: 'button', 'aria-pressed': String(on.includes(k)), onclick: () => { on = on.includes(k) ? on.filter((x) => x !== k) : multi ? [...on, k] : [k]; draw(); onpick(on); } }, name)));
  draw();
  return box;
}
const splitFoods = (s) => [...new Set(s.split(/[,，、\n]/).map((x) => x.trim()).filter(Boolean))];
// 적는 중인 글자도 찾도록 한글을 낱자로 풀어 비교한다. "ㅅㄱㄱ"처럼 첫소리만 적어도 찾는다.
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'], JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const letters = (s, first) => [...s.normalize('NFC').toLowerCase().replace(/\s/g, '')].map((c) => { const n = c.charCodeAt(0) - 0xac00; return n < 0 || n > 11171 ? c : CHO[Math.floor(n / 588)] + (first ? '' : JUNG[Math.floor(n % 588 / 28)] + JONG[n % 28]); }).join('');
const findFood = (name, q) => letters(name).includes(letters(q)) || letters(name, true).includes(letters(q));
const foodText = (d) => d.foods.map((x) => (d.grams?.[x] ? `${x} ${d.grams[x]}g` : x)).join(', ');
// 재료별로 처음 먹은 날, 횟수, 양, 반응을 모은다. 반응은 의심되는 재료를 골랐으면 그 재료에만 표시한다.
function foodBook(solids) {
  const book = new Map();
  for (const e of solids) {
    const d = detailOf(e);
    for (const f of d.foods || []) {
      const x = book.get(f) || { name: f, first: e.start_at, last: 0, count: 0, grams: 0, reactions: [], records: [] };
      x.count++; x.last = e.start_at; x.grams += d.grams?.[f] || 0; x.liked = !!d.liked?.includes(f); x.records.push(e);
      if (!d.suspects || d.suspects.includes(f)) for (const r of d.reactions || []) x.reactions.push([r, e.start_at]);
      book.set(f, x);
    }
  }
  return [...book.values()];
}
// onTotal: 재료마다 적은 양을 더해 전체 양 칸에 넣어 준다.
function solidFields(ev, onTotal) {
  const d = detailOf(ev), rows = new Map((d.foods || []).map((x) => [x, { g: d.grams?.[x] ?? '', liked: !!d.liked?.includes(x) }]));
  let reactions = d.reactions || [], suspects = d.suspects || [], book = null, asked = false;
  const input = h('input', { maxlength: 200, placeholder: '예: 소고기', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': '재료 이름' }), list = h('div', { class: 'foods' }), known = h('div'), fresh = h('p', { class: 'or left', role: 'status' }), blame = h('div');
  const hint = h('p', { class: 'hint', hidden: !reactions.length }, '새 재료를 멈추고 소아과에 물어보세요. 숨쉬기 힘들어하거나 얼굴·입술이 붓거나 축 처지면 바로 119에 전화하세요.');
  const total = () => { const sum = [...rows.values()].reduce((a, r) => a + (parseFloat(String(r.g).replace(',', '.')) || 0), 0); if (sum > 0) onTotal(String(Math.round(sum * 10) / 10)); };
  const add = (text) => {
    for (const x of splitFoods(text)) if (!rows.has(x)) rows.set(x, { g: '', liked: !!book?.find((k) => k.name === x)?.liked });
    input.value = ''; draw();
  };
  const suggest = () => {
    const q = input.value.trim(), match = (book || []).filter((x) => !rows.has(x.name) && (!q || findFood(x.name, q))).sort((a, b) => (q ? b.name.startsWith(q) - a.name.startsWith(q) : 0) || b.last - a.last).slice(0, 8);
    known.replaceChildren(...[match.length && h('div', { class: 'chips' }, match.map((x) => h('button', { type: 'button', onclick: () => { add(x.name); input.focus(); } }, `${x.reactions.length ? '⚠️' : x.liked ? '❤️' : '+'} ${x.name}`)))].filter(Boolean));
  };
  const check = () => {
    suggest();
    const names = [...rows.keys()];
    blame.replaceChildren(...(reactions.length && names.length > 1 ? [h('p', { class: 'f-title', style: 'margin-top:14px' }, '어떤 재료 때문인 것 같나요?'), chips(Object.fromEntries(names.map((x) => [x, x])), suspects.filter((x) => rows.has(x)), true, (x) => { suspects = x; }), h('p', { class: 'or left' }, '모르면 비워두세요. 함께 먹은 재료에 모두 표시돼요.')] : []));
    if (!book) return;
    const isNew = names.filter((x) => !book.some((k) => k.name === x)), had = book.filter((k) => rows.has(k.name) && k.reactions.length);
    fresh.replaceChildren(...[had.length && h('b', { class: 'hot' }, `⚠️ 전에 반응이 있었어요: ${had.map((x) => `${x.name} (${[...new Set(x.reactions.map(([r]) => REACTION[r]))].join(', ')})`).join(', ')}`), had.length && isNew.length && h('br'),
      isNew.length && `🌱 처음 먹는 재료: ${isNew.join(', ')}`, isNew.length > 1 && h('br'), isNew.length > 1 && '새 재료는 하나씩, 3~5일 간격으로 먹이면 반응이 생겼을 때 찾기 쉬워요.'].filter(Boolean));
  };
  const draw = () => {
    list.replaceChildren(...[...rows].map(([name, r]) => {
      const g = h('input', { inputmode: 'decimal', maxlength: 6, value: r.g, placeholder: '0', 'aria-label': `${name} 양(g)`, oninput: () => { r.g = g.value; total(); } });
      const like = h('button', { type: 'button', class: 'like', 'aria-label': `${name} 잘 먹어요`, 'aria-pressed': String(r.liked), onclick: () => { r.liked = !r.liked; like.textContent = r.liked ? '❤️' : '🤍'; like.setAttribute('aria-pressed', String(r.liked)); } }, r.liked ? '❤️' : '🤍');
      return h('div', { class: 'food' }, like, h('b', {}, name), h('label', {}, g, 'g'), h('button', { type: 'button', class: 'x', 'aria-label': `${name} 빼기`, onclick: () => { rows.delete(name); draw(); total(); } }, '×'));
    }), ...(rows.size ? [h('p', { class: 'or left' }, '잘 먹는 재료는 🤍를 눌러 주세요.')] : []));
    check();
  };
  input.addEventListener('input', () => { if (/[,，、\n]/.test(input.value)) add(input.value); else suggest(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(input.value); } });
  const load = async () => {
    if (asked) return;
    asked = true;
    try { book = foodBook((await call('GET', '/growth')).solids.filter((e) => e.id !== ev?.id)); } catch { asked = false; return; }
    check();
  };
  const el = h('div', {}, h('p', { class: 'f-title', style: 'margin-top:14px' }, '재료와 먹은 양'), list, h('div', { class: 'addfood' }, input, h('button', { type: 'button', onclick: () => { add(input.value); input.focus(); } }, '추가')), known, fresh,
    h('p', { class: 'f-title', style: 'margin-top:14px' }, '반응이 있었나요? (없으면 비워두세요)'), chips(REACTION, reactions, true, (x) => { reactions = x; hint.hidden = !x.length; check(); }), blame, hint);
  draw();
  if (!ev && S.timer?.subtype === 'solid') load();
  // 추가를 누르지 않고 바로 저장해도 적던 재료가 빠지지 않게 한다.
  return { el, load, value: () => { add(input.value); const all = [...rows]; return { foods: all.map(([x]) => x), grams: Object.fromEntries(all.filter(([, r]) => String(r.g).trim()).map(([x, r]) => [x, r.g])), liked: all.filter(([, r]) => r.liked).map(([x]) => x), reactions, suspects }; } };
}
const FOOD_TABS = { all: ['🥕', '먹어 본 재료', () => true], liked: ['❤️', '선호 재료', (x) => x.liked], hot: ['⚠️', '알레르기 반응', (x) => x.reactions.length > 0] };
const reacted = (x) => x.reactions.map(([r, t]) => `${REACTION[r]} (${dayName(ymd(t))})`).join(', ');
async function foodsSheet(tab = 'all') {
  const book = foodBook((await call('GET', '/growth')).solids).sort((a, b) => b.first - a.first), box = h('div'), seg = h('div', { class: 'seg', role: 'group', 'aria-label': '재료 종류' });
  const empty = { all: '이유식을 기록할 때 재료를 적으면 여기에 모여요.', liked: '이유식을 기록할 때 재료 옆의 🤍를 누르면 여기에 모여요.', hot: '아직 반응이 있었던 재료가 없어요.' };
  const draw = () => {
    seg.replaceChildren(...Object.entries(FOOD_TABS).map(([k, [, name, ok]]) => h('button', { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; draw(); } }, `${{ all: '전체', liked: '❤️ 선호', hot: '⚠️ 반응' }[k]} ${book.filter(ok).length}`)));
    const list = book.filter(FOOD_TABS[tab][2]);
    box.replaceChildren(...[!list.length && h('p', {}, empty[tab]), list.length > 0 && h('div', { class: 'list flat' }, list.map((x) => h('button', { type: 'button', class: 'item', onclick: () => foodSheet(x, tab) }, em(x.reactions.length ? '⚠️' : x.liked ? '❤️' : '🥕'), h('span', { class: 'grow note' }, x.name, h('br'), h('span', { class: x.reactions.length ? 'hot small' : 'sub' }, x.reactions.length ? reacted(x) : `처음 먹은 날 ${dayName(ymd(x.first))}`)), h('span', { class: 'end' }, `${x.count}번 ›`)))),
      tab === 'hot' && list.length > 0 && h('p', { class: 'hint' }, '기록한 반응을 모은 것이고 알레르기 진단은 아니에요. 다시 먹이기 전에 소아과에 물어보세요.')].filter(Boolean));
  };
  draw();
  openSheet('🥕 먹어 본 재료', [seg, box]);
}
function foodSheet(x, tab) {
  const last = x.records.at(-1), d = detailOf(last);
  openSheet(`${x.reactions.length ? '⚠️' : '🥕'} ${x.name}`, [
    x.reactions.length > 0 && h('p', { class: 'hint' }, `반응이 있었어요: ${reacted(x)}`),
    h('p', {}, `${x.count}번 먹었어요.${x.grams ? ` 적은 양을 모두 더하면 ${Math.round(x.grams * 10) / 10}g이에요.` : ''}`),
    h('button', { type: 'button', class: 'btn soft', style: 'margin-top:14px', onclick: () => attempt(async () => {
      const liked = (d.liked || []).filter((n) => n !== x.name);
      await call('PUT', `/events/${last.id}`, { ...last, detail: { ...d, liked: x.liked ? liked : [...liked, x.name] } });
      await refresh(); await foodsSheet(tab);
    }) }, x.liked ? '🤍 선호 재료에서 빼기' : '❤️ 선호 재료로 표시하기'),
    h('div', { class: 'list flat' }, [...x.records].reverse().slice(0, 50).map((e) => h('button', { type: 'button', class: 'item', onclick: () => editEvent('feed', e) }, em('🥣'), h('span', { class: 'grow note' }, `${dayName(ymd(e.start_at))} ${hm(e.start_at)}`, h('br'), h('span', { class: 'sub' }, foodText(detailOf(e)))), h('span', { class: 'end' }, '수정')))),
    h('button', { type: 'button', class: 'link', onclick: () => attempt(() => foodsSheet(tab)) }, '‹ 재료 목록으로'),
  ]);
}
// 아이 정보에 보여줄 재료 요약
function foodCards() {
  const box = h('div');
  call('GET', '/growth').then(({ solids }) => {
    const book = foodBook(solids).sort((a, b) => b.last - a.last);
    box.replaceChildren(h('p', { class: 'f-title', style: 'margin-top:18px' }, '이유식 재료'), h('div', { class: 'list flat' }, Object.entries(FOOD_TABS).map(([k, [e, name, ok]]) => {
      const list = book.filter(ok);
      return h('button', { type: 'button', class: 'item', onclick: () => attempt(() => foodsSheet(k)) }, em(e), h('span', { class: 'grow note' }, name, h('br'), h('span', { class: 'sub' }, list.length ? `${list.slice(0, 4).map((x) => x.name).join(', ')}${list.length > 4 ? ' 등' : ''}` : '아직 없어요')), h('span', { class: 'end' }, `${list.length}가지 ›`));
    })));
  }).catch(() => {});
  return box;
}

const SIZE = { weight: ['몸무게', 'kg'], height: ['키', 'cm'], head: ['머리둘레', 'cm'] };
const sizeText = (x) => Object.entries(SIZE).filter(([k]) => x[k]).map(([k, [name, u]]) => `${name} ${x[k]}${u}`).join(' · ');
const measureRow = (x) => h('button', { type: 'button', class: 'item', onclick: () => editMeasure(x) }, em('📏'), h('span', { class: 'grow note' }, sizeText(x), h('br'), h('span', { class: 'sub' }, [dayName(x.date), ageText(daysBetween(S.baby.birth, x.date)), x.note].filter(Boolean).join(' · '))), h('span', { class: 'end' }, '수정'));
function editMeasure(x) {
  const d = h('input', { type: 'date', value: x.date }), note = h('textarea', { maxlength: 1000, placeholder: '예: 영유아 검진, 집에서 잼' }); note.value = x.note || '';
  const input = Object.fromEntries(Object.keys(SIZE).map((k) => [k, h('input', { inputmode: 'decimal', value: x[k] ?? '', placeholder: { weight: '예: 6.4', height: '예: 63.5', head: '예: 41.2' }[k] })]));
  const id = x.id || uuid();
  openSheet('📏 성장 기록', [field('잰 날', d), ...Object.entries(SIZE).map(([k, [name, u]]) => field(`${name} (${u})`, input[k])), h('p', { class: 'or' }, '잰 것만 적으면 돼요'), field('메모', note)], {
    save: async () => { await call('PUT', `/measures/${id}`, { date: d.value, note: note.value, ...Object.fromEntries(Object.entries(input).map(([k, i]) => [k, i.value])) }); await refresh(); toast('저장했어요'); },
    remove: x.id && (async () => { await call('DELETE', `/measures/${id}`); await refresh(); toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/measures/${id}`, x); await refresh(); }); }),
  });
}
function growthChart(list, key) {
  const pts = list.filter((x) => x[key]), [name, u] = SIZE[key];
  if (!pts.length) return h('p', { class: 'empty' }, `${name} 기록이 아직 없어요`);
  const v = pts.map((x) => x[key]), step = [0.5, 1, 2, 5, 10, 20].find((s) => (Math.max(...v) - Math.min(...v)) / s <= 3) || 50;
  const lo = Math.floor(Math.min(...v) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...v) / step) * step), t0 = parse(pts[0].date).getTime(), t1 = parse(pts.at(-1).date).getTime();
  const X = (x) => (t1 === t0 ? 170 : 40 + ((parse(x.date) - t0) / (t1 - t0)) * 250), Y = (n) => 160 - ((n - lo) / (hi - lo)) * 130;
  const say = (x) => `${dayName(x.date)} · ${ageText(daysBetween(S.baby.birth, x.date))} · ${x[key]}${u}`, read = h('p', { class: 'read', role: 'status' }, say(pts.at(-1)));
  const short = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`, grid = [];
  for (let n = lo; n <= hi + 1e-9; n += step) grid.push(svg('line', { x1: 34, x2: 304, y1: Y(n), y2: Y(n), class: 'grid' }), svg('text', { x: 28, y: Y(n) + 4, 'text-anchor': 'end', class: 'hour' }, String(Math.round(n * 10) / 10)));
  const dots = pts.map((x) => {
    const g = svg('g', { tabindex: 0, role: 'img', 'aria-label': say(x) }, svg('circle', { cx: X(x), cy: Y(x[key]), r: 15, class: 'reach' }), svg('circle', { cx: X(x), cy: Y(x[key]), r: 4.5, class: 'dot' }));
    for (const type of ['pointerenter', 'click', 'focus']) g.addEventListener(type, () => { read.textContent = say(x); });
    return g;
  });
  const end = pts.at(-1);
  return h('figure', { class: 'growth' }, svg('svg', { viewBox: '0 0 320 188', role: 'group', 'aria-label': `${name} 그래프` }, grid, svg('polyline', { points: pts.map((x) => `${X(x)},${Y(x[key])}`).join(' '), class: 'trend' }), dots,
    svg('text', { x: Math.min(X(end), 288), y: Y(end[key]) - 11, 'text-anchor': 'middle', class: 'mid2' }, `${end[key]}${u}`), svg('text', { x: X(pts[0]), y: 182, 'text-anchor': 'middle', class: 'hour' }, short(pts[0].date)), pts.length > 1 && t1 > t0 ? svg('text', { x: X(end), y: 182, 'text-anchor': 'middle', class: 'hour' }, short(end.date)) : ''), read);
}
async function growthSheet() {
  const { measures } = await call('GET', '/growth');
  let key = 'weight';
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': '볼 항목' }), box = h('div');
  const draw = () => {
    seg.replaceChildren(...Object.entries(SIZE).map(([k, [name]]) => h('button', { type: 'button', 'aria-pressed': String(k === key), onclick: () => { key = k; draw(); } }, name)));
    box.replaceChildren(growthChart(measures, key));
  };
  draw();
  openSheet('📏 성장 그래프', [seg, box, measures.length > 0 && h('div', { class: 'list flat' }, [...measures].reverse().map(measureRow)), h('button', { type: 'button', class: 'btn', onclick: () => editMeasure({ date: ymd(Date.now()) }) }, '새로 적기')]);
}

function editFirst(ev, date) {
  const title = h('input', { maxlength: 100, value: ev?.title || '', placeholder: '예: 뒤집기' }), d = h('input', { type: 'date', value: ev ? ymd(ev.start_at) : date || ymd(Date.now()) });
  const note = h('textarea', { maxlength: 1000, placeholder: '그때 이야기를 적어 두세요' }); note.value = ev?.note || '';
  const id = ev?.id || uuid();
  openSheet('✨ 처음 한 순간', [!ev && chips(Object.fromEntries(FIRSTS.map((x) => [x, x])), [], false, ([k]) => { if (k) title.value = k; }), field('무엇을 처음 했나요?', title), field('날짜', d), field('메모', note)], {
    save: async () => {
      if (!d.value) throw new Error('날짜를 입력해 주세요');
      const noon = parse(d.value).getTime() + 12 * 3600e3;
      await call('PUT', `/events/${id}`, { type: 'first', title: title.value, note: note.value, start_at: d.value === ymd(Date.now()) ? Math.min(noon, Date.now()) : noon });
      await refresh(); toast('저장했어요');
    },
    remove: ev && (async () => { await call('DELETE', `/events/${id}`); await refresh(); toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/events/${id}`, ev); await refresh(); }); }),
  });
}
async function firstsSheet() {
  const { firsts } = await call('GET', '/growth');
  openSheet('✨ 처음 한 순간', [firsts.length ? h('div', { class: 'list flat' }, firsts.map((e) => h('button', { type: 'button', class: 'item', onclick: () => editFirst(e) }, em('✨'), h('span', { class: 'grow note' }, e.title, h('br'), h('span', { class: 'sub' }, [`${dayName(ymd(e.start_at))} · ${ageText(daysBetween(S.baby.birth, ymd(e.start_at)))}`, e.note].filter(Boolean).join(' · '))), h('span', { class: 'end' }, '수정')))) : h('p', {}, '첫 웃음, 첫 뒤집기, 첫걸음 같은 날을 남겨 보세요.'),
    h('button', { type: 'button', class: 'btn', onclick: () => editFirst() }, '새로 적기')]);
}
function editStay(x) {
  const name = STAY[x.kind][1], care = x.kind === 'care';
  const s = h('input', { type: 'date', value: x.start_date }), e = h('input', { type: 'date', value: x.end_date || '' });
  const place = h('input', { maxlength: 100, value: x.place || '', placeholder: care ? '예: 햇살조리원' : '예: 튼튼병원' });
  const note = h('textarea', { maxlength: 1000, placeholder: care ? '방 번호, 준비물, 마사지 일정 등' : '예: 출산, 황달 치료, 폐렴' }); note.value = x.note || '';
  const id = x.id || uuid(), put = (v) => call('PUT', `/stays/${id}`, v);
  openSheet(`${STAY[x.kind][0]} ${name} 기간`, [field(care ? '들어간 날' : '입원한 날', s), field(care ? '나온 날 (비워두면 아직 있는 중)' : '퇴원한 날 (비워두면 입원 중)', e), field(care ? '조리원 이름' : '병원 이름', place), field('메모', note)], {
    save: async () => { await put({ kind: x.kind, start_date: s.value, end_date: e.value, place: place.value, note: note.value }); await showOn(s.value); toast('저장했어요'); },
    remove: x.id && (async () => { await call('DELETE', `/stays/${id}`); await refresh(); toast('삭제했어요', '되돌리기', async () => { await put(x); await refresh(); }); }),
  });
}
function birthSheet() {
  const d = h('input', { type: 'date', value: S.baby.birth });
  openSheet('🥳 출산일', [field('태어난 날', d), h('p', { class: 'hint' }, '개월수, Tip, 성장 해석이 모두 이 날짜로 계산돼요.')], {
    save: async () => { await call('PUT', '/baby', { ...S.baby, birth: d.value }); await showOn(d.value); toast('저장했어요'); },
  });
}
function editPeriod(p) {
  const s = h('input', { type: 'date', value: p.start_date }), e = h('input', { type: 'date', value: p.end_date || '' });
  const note = h('textarea', { maxlength: 1000, placeholder: '예: 감기, 중이염' }); note.value = p.note || '';
  const id = p.id || uuid();
  openSheet('🤒 아픈 날', [field('시작한 날', s), field('마지막으로 아픈 날 (비워두면 아직 아픈 중)', e), field('메모', note)], {
    save: async () => { await call('PUT', `/periods/${id}`, { start_date: s.value, end_date: e.value, note: note.value }); await refresh(); toast('저장했어요'); },
    remove: p.id && (async () => { await call('DELETE', `/periods/${id}`); await refresh(); toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/periods/${id}`, p); await refresh(); }); }),
  });
}
function editVaccine(v) {
  const name = h('input', { maxlength: 100, value: v.name || '', placeholder: '예: DTaP 2차' });
  const pick = h('select', { onchange: () => { if (pick.value) { name.value = pick.value; name.focus(); } } }, h('option', { value: '' }, '목록에서 고르기'), VACCINES.map((x) => h('option', { value: x }, x)));
  const date = h('input', { type: 'date', value: v.date }), place = h('input', { maxlength: 100, value: v.place || '', placeholder: '예: 튼튼소아과' });
  const note = h('textarea', { maxlength: 1000, placeholder: '접종 후 반응 등' }); note.value = v.note || '';
  let done = (v.id ? v.done : v.date < ymd(Date.now())) ? 'yes' : 'no';
  const id = v.id || uuid();
  openSheet('💉 예방접종', [!v.id && field('접종 종류', pick), field('이름과 차수', name), field('날짜', date), field('병원', place),
    choices({ no: ['🗓️', '예정'], yes: ['✅', '맞았어요'] }, done, (k) => { done = k; }), field('메모', note)], {
    save: async () => { await call('PUT', `/vaccines/${id}`, { name: name.value, date: date.value, place: place.value, note: note.value, done: done === 'yes' }); await refresh(); toast('저장했어요'); },
    remove: v.id && (async () => { await call('DELETE', `/vaccines/${id}`); await refresh(); toast('삭제했어요', '되돌리기', async () => { await call('PUT', `/vaccines/${id}`, v); await refresh(); }); }),
  });
}

/* ---------- 설정 ---------- */
function applyNight() {
  let mode = 'off';
  try { mode = localStorage.night || 'off'; } catch { /* 저장 불가 */ }
  const on = mode === 'on' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('night', on);
  $('meta[name=theme-color]').content = on ? '#14151d' : '#ffffff';
  return mode;
}
function viewSettings() {
  const mode = applyNight();
  const item = (e, label, fn, end = '›') => h('button', { class: 'item', onclick: fn }, em(e), h('span', { class: 'grow' }, label), h('span', { class: 'end' }, end));
  return [
    h('h1', {}, '설정'), h('p', { class: 'sub' }, `기록에 표시되는 이름: ${S.me}`),
    S.open && h('div', { class: 'card open' }, h('b', {}, '🔓 로그인이 꺼져 있어요'), h('p', { class: 'sub' }, '이 주소를 아는 사람은 누구나 기록을 보고, 고치고, 지울 수 있어요.')),
    h('h2', {}, '가족'),
    h('div', { class: 'list' }, item('👶', '아이 정보', () => babySheet(), S.baby.name), item('🍼', '수유 방식', feedingSheet, MODES[S.baby.feeding][1]), !S.guest && item('👨‍👩‍👧', '가족 초대', invite), !S.guest && item('📱', '연결된 기기', devices)),
    h('h2', {}, '알림'),
    h('div', { class: 'list' }, item('☀️', '영양제 안 먹인 날 알려주기', () => attempt(async () => { await call('PUT', '/settings', { supp_remind: !S.baby.supp_remind }); await refresh(); }), S.baby.supp_remind ? '켜짐' : '꺼짐'), item('⏰', '아이폰 알림으로 받기', suppGuide)),
    h('h2', {}, '아이폰 위젯'),
    h('div', { class: 'list' }, !S.guest && item('🖼️', '기록이 보이는 위젯 만들기', boardGuide), item('⚡️', '단축어 위젯 만들기', widgetGuide)),
    h('h2', {}, '기록 보관'),
    h('div', { class: 'list' }, item('☁️', '백업하기', backupSheet, S.baby.backup_date ? dayName(S.baby.backup_date) : '아직 안 했어요'), item('📂', '백업 불러오기', () => pickBackup()), item('⏰', '분기마다 아이폰 알림 받기', backupGuide)),
    h('h2', {}, '화면'),
    h('div', { class: 'seg', role: 'group', 'aria-label': '화면 밝기', style: 'margin-top:0' }, [['off', '☀️ 화이트'], ['on', '🌙 어둡게'], ['auto', '📱 자동']].map(([k, l]) => h('button', { 'aria-pressed': String(mode === k), onclick: () => { try { localStorage.night = k; } catch { /* 저장 불가 */ } render(); } }, l))),
  ].filter(Boolean);
}
function feedingSheet() {
  let mode = S.baby.feeding;
  openSheet('🍼 수유 방식', [h('p', {}, '방식에 맞는 버튼만 보여줘요. 바꿔도 지난 기록은 그대로 남아요.'), choices(MODES, mode, (k) => { mode = k; })], {
    save: async () => { await call('PUT', '/feeding', { feeding: mode }); await refresh(); },
  });
}
const invite = () => attempt(async () => {
  const { code } = await call('POST', '/invite');
  openSheet('👨‍👩‍👧 가족 초대', [h('p', {}, '초대할 가족에게 주소와 코드를 보내 주세요. 코드는 한 번만, 24시간 안에 쓸 수 있어요.'), h('p', { class: 'f-title', style: 'margin-top:14px' }, '주소'), h('div', { class: 'code' }, location.origin), h('p', { class: 'f-title', style: 'margin-top:14px' }, '초대 코드'), h('div', { class: 'code' }, code)]);
});
const devices = () => attempt(async () => {
  const list = await call('GET', '/devices');
  openSheet('📱 연결된 기기', h('div', { class: 'list' }, list.map((d) => h('div', { class: 'item' }, em({ widget: '⚡️', view: '🖼️' }[d.kind] || '📱'), h('span', { class: 'grow' }, `${d.name}${d.current ? ' (지금 이 기기)' : ''}`, h('br'), h('span', { class: 'sub' }, `${{ widget: '위젯', view: '보이는 위젯' }[d.kind] || '웹앱'} · ${dayName(ymd(d.created_at))} 연결`)), h('button', { type: 'button', class: 'link danger', onclick: () => attempt(async () => { await call('DELETE', `/devices/${d.id}`); if (d.current) return showJoin(); await devices(); }) }, '끊기')))));
});
/* ---------- 내려받기 ---------- */
async function allData() {
  const data = await call('GET', '/export');
  while (data.next) { const more = await call('GET', `/export?after=${data.next}`); data.events.push(...more.events); data.next = more.next; }
  delete data.next;
  return data;
}
const plainName = (x) => String(x || '').replace(/[\uE000-\uE003]/g, '').trim();
function toCsv(data) {
  const rows = [], add = (date, time, kind, what, amount, u, end, mins, note, by) => rows.push([date, time, kind, what, amount, u, end, mins, note, by]);
  for (const e of data.events) {
    const d = detailOf(e), sub = { feed: FEED, pump: PUMP, diaper: DIAPER, stash: STASH }[e.type]?.[e.subtype]?.[1];
    const what = [plainName(sub), e.title, e.type === 'pump' && describe(e).note.split(' · ')[0], (d.from || d.place) && PLACE[d.from || d.place]?.[1], d.color && COLOR[d.color].split(' ').slice(1).join(' '), d.texture && TEXTURE[d.texture], d.foods && `재료: ${foodText(d)}`, d.liked && `잘 먹음: ${d.liked.join(', ')}`, d.reactions && `반응: ${d.reactions.map((x) => REACTION[x]).join(', ')}${d.suspects ? ` (의심 재료: ${d.suspects.join(', ')})` : ''}`].filter(Boolean).join(' / ');
    add(ymd(e.start_at), e.type === 'first' ? '' : hm(e.start_at), KIND[e.type][1], what, e.amount, e.amount === null ? '' : e.type === 'temp' ? '°C' : e.type === 'pump' ? 'ml' : unit(e.subtype), e.end_at ? local(e.end_at).replace('T', ' ') : '', e.end_at ? Math.round((e.end_at - e.start_at) / 60e3) : '', e.note, e.member);
  }
  for (const x of data.measures) for (const [k, [name, u]] of Object.entries(SIZE)) if (x[k]) add(x.date, '', '성장 기록', name, x[k], u, '', '', x.note, '');
  for (const x of data.vaccines) add(x.date, '', '예방접종', [x.name, x.place, x.done ? '완료' : '예정'].filter(Boolean).join(' / '), '', '', '', '', x.note, '');
  for (const x of data.sick_periods) add(x.start_date, '', '아픈 날', '', '', '', x.end_date, '', x.note, '');
  for (const x of data.stays) add(x.start_date, '', STAY[x.kind][1], x.place, '', '', x.end_date, '', x.note, '');
  rows.sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1));
  // =, +, -, @로 시작하는 글을 엑셀이 계산식으로 실행하지 않게 막는다.
  const cell = (v) => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\uFEFF' + [['날짜', '시간', '종류', '내용', '양', '단위', '끝난 때', '걸린 시간(분)', '메모', '기록한 사람'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
// 저장했거나 공유 창에서 앱을 골랐으면 true, 공유 창을 그냥 닫았으면 false
async function saveFiles(files) {
  // 아이폰 홈 화면 앱에서는 공유 창으로 넘겨야 파일 앱이나 메일에 저장할 수 있다.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  for (const file of files) {
    const a = h('a', { href: URL.createObjectURL(file), download: file.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
    if (files.length > 1) await new Promise((r) => setTimeout(r, 400)); // 연달아 받으면 두 번째를 막는 브라우저가 있다
  }
  return true;
}
/* ---------- 분기별 백업 ---------- */
const quarter = (d) => `${d.slice(0, 4)}-${Math.ceil(Number(d.slice(5, 7)) / 3)}`;
let snoozed = '';
try { snoozed = localStorage.backupLater || ''; } catch { /* 저장 불가 */ }
// 1·4·7·10월이 되면 그 분기에 백업할 때까지 알린다. 백업한 적이 없으면 첫 기록이 있는 분기의 다음 분기부터.
function backupDue() {
  const today = ymd(Date.now()), { backup_date: last, first_at: first } = S.baby;
  if (!last && !first) return false;
  return quarter(last || ymd(first)) < quarter(today) && !(snoozed > today);
}
const folderText = () => S.baby.backup_folder && h('div', { class: 'folder' }, h('span', { class: 'sub' }, '📁 여기에 저장하세요'), h('div', { class: 'code' }, S.baby.backup_folder));
const BACKUP_FILES = { csv: '📊 엑셀용 (CSV)', json: '🗄️ 전체 백업 (JSON)' };
// 파일 이름에 넣을 기간: 가장 이른 기록부터 오늘까지
function backupSpan(data) {
  const today = ymd(Date.now());
  const first = [...data.events.map((e) => ymd(e.start_at)), ...data.measures.map((x) => x.date), ...data.vaccines.map((x) => x.date), ...data.sick_periods.map((x) => x.start_date), ...data.stays.map((x) => x.start_date)].reduce((a, b) => (b < a ? b : a), today);
  return first === today ? today : `${first}~${today}`;
}
const backupSheet = () => attempt(async () => {
  const data = await allData(), span = backupSpan(data), name = `아이하루_${span}`;
  // 누른 뒤에 만들면 아이폰이 공유 창을 막을 수 있어 미리 만들어 둔다.
  const files = { csv: new File([toCsv(data)], `${name}.csv`, { type: 'text/csv' }), json: new File([JSON.stringify(data, null, 1)], `${name}.json`, { type: 'application/json' }) };
  let picked = [];
  try { picked = (localStorage.backupFiles || '').split(',').filter((k) => files[k]); } catch { /* 저장 불가 */ }
  if (!picked.length) picked = Object.keys(files);
  const send = h('button', { type: 'button', class: 'btn', onclick: () => attempt(async () => {
    if (!await saveFiles(Object.keys(files).filter((k) => picked.includes(k)).map((k) => files[k]))) return;
    try { localStorage.backupFiles = picked.join(','); } catch { /* 저장 불가 */ }
    await call('PUT', '/settings', { backup_done: true }); $('#sheet').close(); await refresh(); toast('백업한 날을 적어 뒀어요');
  }) }), about = h('p', { class: 'or left', role: 'status' });
  const draw = () => {
    send.disabled = !picked.length;
    send.textContent = picked.length === 2 ? '두 파일 보내기' : picked.length ? `${picked[0].toUpperCase()} 파일 보내기` : '파일을 골라 주세요';
    about.textContent = picked.length === 2 ? 'CSV는 엑셀로 보는 표, JSON은 모든 기록을 그대로 담은 보관용이에요.' : picked[0] === 'csv' ? '엑셀로 볼 수 있는 표예요. 나중에 기록을 되살리려면 JSON도 함께 받아 두세요.' : picked[0] === 'json' ? '모든 기록을 그대로 담은 보관용이에요. 엑셀로 보기는 어려워요.' : '하나나 둘 다 고를 수 있어요.';
  };
  const pick = chips(BACKUP_FILES, picked, true, (list) => { picked = list; draw(); });
  draw();
  openSheet('☁️ 백업하기', [h('p', { class: 'f-title' }, '받을 파일'), pick, about, h('p', { class: 'or left' }, `📅 기록 기간: ${span.replace('~', ' ~ ')}`), folderText(), send,
    h('p', { class: 'or' }, '공유 창에서 “드라이브”를 고르고, 저장할 폴더를 확인한 뒤 저장해 주세요.'),
    h('div', { class: 'tools' }, h('button', { type: 'button', class: 'link', onclick: folderSheet }, S.baby.backup_folder ? '폴더 바꾸기' : '저장할 폴더 정하기')),
    h('p', { class: 'hint' }, '아이 기록이 그대로 들어 있어요. 가족 외에는 보내지 마세요.')]);
});
function folderSheet() {
  const box = h('input', { maxlength: 100, value: S.baby.backup_folder || '', placeholder: '예: 내 드라이브 / 아이 하루 / 백업' });
  openSheet('📁 저장할 폴더', [field('폴더 경로', box), h('p', { class: 'or left' }, '백업할 때 이 경로를 보여줘서 매번 같은 곳에 저장할 수 있어요. 폴더는 구글 드라이브의 저장 화면에서 직접 골라야 해요. 아이폰에서는 앱이 대신 골라 줄 수 없어요.')], {
    save: async () => { await call('PUT', '/settings', { backup_folder: box.value }); await refresh(); setTimeout(backupSheet); }, // 저장하면 백업 화면으로 돌아간다
  });
}
// 백업(JSON)을 골라 읽고, 무엇이 들어 있는지 보여준 뒤에 불러온다.
function pickBackup() {
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'backup-file' });
  $('#backup-file')?.remove(); document.body.append(file);
  file.addEventListener('change', () => attempt(async () => {
    const f = file.files[0]; file.remove();
    if (!f) return;
    if (/\.csv$/i.test(f.name)) throw new Error('CSV는 엑셀로 보는 파일이에요. 이름이 .json으로 끝나는 파일을 골라 주세요');
    let data;
    try { data = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); } catch { throw new Error('읽을 수 없는 파일이에요. .json 백업 파일을 골라 주세요'); }
    if (!Array.isArray(data?.events) || !['measures', 'vaccines', 'sick_periods', 'stays'].every((k) => Array.isArray(data[k]))) throw new Error('아이 하루의 백업 파일이 아니에요');
    importSheet(data);
  }));
  file.click();
}
function importSheet(data) {
  const parts = [['measures', data.measures], ['vaccines', data.vaccines], ['periods', data.sick_periods], ['stays', data.stays], ['events', data.events]];
  const total = parts.reduce((a, [, x]) => a + x.length, 0), days = data.events.map((e) => e.start_at).filter(Number.isFinite), now = h('p', { class: 'or', role: 'status' });
  const range = days.length ? `${ymd(days.reduce((a, b) => Math.min(a, b)))} ~ ${ymd(days.reduce((a, b) => Math.max(a, b)))}` : '';
  const other = S?.baby && data.baby?.name && data.baby.name !== S.baby.name;
  const go = h('button', { type: 'button', class: 'btn', onclick: async () => {
    go.disabled = true;
    const sum = { added: 0, same: 0, failed: 0 };
    let done = 0;
    try {
      if (data.baby) await call('POST', '/import', { kind: 'baby', baby: data.baby });
      for (const [kind, rows] of parts) for (let i = 0; i < rows.length; i += 300) {
        const list = rows.slice(i, i + 300), r = await call('POST', '/import', { kind, rows: list });
        for (const k of Object.keys(sum)) sum[k] += r[k];
        done += list.length; now.textContent = `${Math.round(done / total * 100)}% 불러왔어요`;
      }
      await refresh();
      openSheet('📂 불러왔어요', [h('p', {}, `기록 ${sum.added.toLocaleString()}개를 되살렸어요.`), sum.same > 0 && h('p', { class: 'or left' }, `이미 있던 ${sum.same.toLocaleString()}개는 그대로 뒀어요.`),
        sum.failed > 0 && h('p', { class: 'hint' }, `${sum.failed.toLocaleString()}개는 지금 기록과 겹치거나 읽을 수 없어서 넣지 않았어요.`)]);
    } catch (e) { now.textContent = `${e.message}. 다시 눌러도 같은 기록이 두 번 들어가지 않아요.`; go.disabled = false; }
  } }, '불러오기');
  openSheet('📂 백업 불러오기', [h('p', { class: 'f-title' }, '백업 파일 내용'), h('div', { class: 'read left' }, h('b', {}, data.baby?.name || '아이 정보 없음'), h('span', { class: 'sub line' }, [`기록 ${total.toLocaleString()}개`, range].filter(Boolean).join(' · '))),
    other && h('p', { class: 'hint' }, `지금 앱의 아이는 ${S.baby.name}이에요. 다른 아이의 백업이면 기록이 섞이니 불러오지 마세요.`),
    h('p', { class: 'or left' }, '없는 기록만 더해요. 지금 있는 기록은 고치거나 지우지 않아요. 전에 지운 기록이 백업에 있으면 다시 생겨요.'), go, now]);
}
function backupGuide() {
  openSheet('⏰ 분기마다 아이폰 알림', [h('p', {}, '1월, 4월, 7월, 10월이 되면 앱의 오늘 화면에 백업하라는 카드가 떠요. 앱을 열지 않아도 알림을 받으려면 아이폰의 “미리 알림” 앱에 한 번만 등록해 두세요.'),
    h('ol', {}, h('li', {}, '“미리 알림” 앱에서 새로운 미리 알림을 만들고 제목에 “아이 하루 백업”이라고 적어요.'),
      h('li', {}, '날짜는 다음 분기의 첫날(1월, 4월, 7월, 10월 1일)로, 시간은 편한 때로 정해요.'),
      h('li', {}, '반복에서 “3개월마다”를 골라요. 없으면 사용자화에서 매월, 3개월 간격으로 정해요.'),
      h('li', {}, 'URL 칸에 아래 주소를 넣어 두면 알림에서 바로 열 수 있어요.')),
    h('div', { class: 'code' }, location.origin)]);
}
function suppGuide() {
  openSheet('⏰ 영양제 아이폰 알림', [
    h('p', {}, '앱을 열지 않아도, 정한 시간까지 영양제를 안 먹였으면 아이폰이 알려줘요. 먼저 “단축어 위젯 만들기”대로 단축어를 하나 만들어 보고 하면 쉬워요.'),
    h('ol', {},
      h('li', {}, '단축어 앱 아래의 “자동화”에서 새 자동화를 만들고 “시간”을 골라요. 예: 매일 오후 7시'),
      h('li', {}, '“즉시 실행”을 골라요.'),
      h('li', {}, '“URL 콘텐츠 가져오기”를 위젯과 똑같이 만들고, action 값만 supp_check로 적어요.'),
      h('li', {}, '“만약”을 추가하고 “URL 콘텐츠”에 “아직”이 포함되면으로 정해요.'),
      h('li', {}, '그 안에 “알림 보기”를 넣고 내용에 “URL 콘텐츠”를 넣어요.')),
    h('div', { class: 'code' }, 'supp_check'),
    h('p', { class: 'sub', style: 'margin-top:8px' }, '받고 싶은 가족의 아이폰마다 한 번씩 만들어야 해요.')]);
}
// 링크 하나만 붙여 넣으면 되는 버튼. 양을 적어야 하는 버튼은 customGuide에서 만든다.
function widgetGuide() {
  if (S.guest) return customGuide();
  const acts = [['💧 소변', 'pee'], ['💩 대변', 'poo'], [`${BOTH} 둘 다`, 'both'], ['🍼 모유', 'breast'], [`${CAN} 분유 (양은 앱에서)`, 'formula'], ['😴 잠들기/깨기', 'sleep'], ['⏱️ 왼쪽 수유 시작', 'timer_l'], ['⏱️ 오른쪽 수유 시작', 'timer_r'], ['✅ 수유 끝', 'timer_end'], ['☀️ 영양제', 'supp'], ['🛁 목욕', 'bath'], ['👀 지금 상태', 'status']];
  const box = h('div', {}, h('button', { type: 'button', class: 'btn', onclick: () => attempt(async () => {
    const { token } = await call('POST', '/widget-token');
    box.replaceChildren(h('div', { class: 'list' }, acts.map(([name, action]) => {
      const url = `${location.origin}/api/w/${token}/${action}`, end = h('span', { class: 'end' }, '복사');
      return h('button', { type: 'button', class: 'item', onclick: async () => {
        try { await navigator.clipboard.writeText(url); end.textContent = '복사했어요 ✓'; } catch { shown.textContent = url; shown.hidden = false; }
      } }, h('span', { class: 'grow' }, name), end);
    })), shown, h('p', { class: 'hint' }, '이 링크를 아는 사람은 기록을 남길 수 있으니 보내지 마세요. 창을 닫으면 다시 볼 수 없지만, 새로 만들어도 전에 만든 버튼은 계속 돼요.'));
  }) }, '버튼 링크 만들기')), shown = h('div', { class: 'code', hidden: true });
  openSheet('⚡️ 단축어 위젯', [
    h('p', {}, '링크를 복사해서 단축어에 붙여 넣기만 하면 돼요.'),
    h('div', { style: 'margin-top:14px' }, box),
    h('ol', {}, h('li', {}, '위에서 만들 버튼의 링크를 복사해요.'), h('li', {}, '단축어 앱에서 +를 누르고 “URL 콘텐츠 가져오기”를 추가해요.'), h('li', {}, '파란 “URL” 글자를 누르고 링크를 붙여 넣어요. 다른 칸은 건드리지 않아요.'),
      h('li', {}, '“결과 보기”를 추가하면 기록한 뒤에 확인 글이 떠요.'), h('li', {}, '이름을 “💧 소변”처럼 바꾸고, 단축어 폴더 하나에 모아요.'), h('li', {}, '홈 화면을 길게 눌러 단축어 위젯을 추가하고, 위젯에서 그 폴더를 골라요.')),
    h('button', { type: 'button', class: 'link', onclick: customGuide }, '누를 때마다 양이나 체온을 적는 버튼 만들기'),
  ]);
}
// Scriptable 앱에 붙여 넣을 코드에 이 집 주소와 보기 전용 키를 넣어 준다.
function boardGuide() {
  const copy = h('button', { type: 'button', class: 'btn', hidden: true }, '📋 코드 복사하기'), make = h('button', { type: 'button', class: 'btn', onclick: () => attempt(async () => {
    const res = await fetch('/widget.js');
    if (!res.ok) throw new Error('코드를 불러오지 못했어요. 다시 눌러 주세요');
    const source = await res.text(), { token } = await call('POST', '/widget-token', { view: true }), pen = await call('POST', '/widget-token');
    const code = source.replace('__SITE__', location.origin).replace('__KEY__', token).replace('__PEN__', pen.token);
    copy.onclick = () => attempt(async () => { await navigator.clipboard.writeText(code); copy.textContent = '✅ 복사했어요 (다시 복사하기)'; });
    copy.hidden = false; make.hidden = true;
  }) }, '위젯 코드 만들기');
  openSheet('🖼️ 기록이 보이는 위젯', [
    h('p', {}, '홈 화면에서 기록을 보고 버튼으로 적어요. 무료 앱 Scriptable이 필요해요.'),
    h('div', { style: 'margin-top:14px' }, make, copy),
    h('ol', {}, h('li', {}, '앱스토어에서 Scriptable을 설치해요.'), h('li', {}, '위에서 코드를 만들고 복사해요.'), h('li', {}, 'Scriptable에서 +를 누르고 붙여 넣은 뒤 완료를 눌러요.'),
      h('li', {}, '홈 화면을 길게 눌러 Scriptable 위젯을 추가해요.'), h('li', {}, '추가한 위젯을 길게 눌러 위젯 편집을 열고, Script에서 붙여 넣은 것을 골라요.'), h('li', {}, '크기에 따라 달라요. 작은 것은 수유 시간, 중간은 버튼 카드, 큰 것은 오늘 기록이에요.'), h('li', {}, '작은 위젯의 Parameter에 “사진”을 적으면 아이 사진과 날짜가 나와요.'), h('li', {}, 'Scriptable에서 코드를 누르면 배경을 투명하게 바꿀 수 있어요.')),
    h('p', { class: 'hint' }, '코드에는 기록을 보고 적을 수 있는 키가 들어 있으니 가족 외에는 보내지 마세요. 연결된 기기에서 언제든 끊을 수 있어요.'),
  ]);
}
function customGuide() {
  const keyBox = h('div', {}, h('button', { type: 'button', class: 'btn', onclick: () => attempt(async () => {
    const { token } = await call('POST', '/widget-token');
    keyBox.replaceChildren(h('div', { class: 'code' }, `Bearer ${token}`), h('p', { class: 'sub', style: 'margin-top:8px' }, '지금만 볼 수 있어요. 이 키로 기록할 수 있으니 가족 외에는 보내지 마세요.'));
  }) }, '내 위젯 키 만들기'));
  const acts = [['💧 소변', 'pee'], ['💩 대변', 'poo'], [`${CAN} 분유`, 'formula', '양'], ['🍼 모유', 'breast'], [`${PUMPER} 유축 모유 먹이기`, 'pumped', '양'], [`${PUMPER} 유축`, 'pump', '유축량'], ['⏱️ 왼쪽 수유 시작', 'timer_l'], ['⏱️ 오른쪽 수유 시작', 'timer_r'], ['⏱️ 젖병 수유 시작', 'timer_bottle'], ['✅ 수유 끝', 'timer_end'], ['😴 잠들기/깨기', 'sleep'], ['🌡️ 체온', 'temp', '체온'], ['💊 약', 'med', '약 이름'], ['☀️ 영양제', 'supp'], ['🛁 목욕', 'bath'], [`${TUMMY} 터미타임`, 'tummy'], ['📝 메모', 'note', '내용'], ['👀 지금 상태', 'status']];
  openSheet(S.guest ? '⚡️ 단축어 위젯' : '⚡️ 양을 적는 버튼', [
    h('p', {}, '버튼 하나가 단축어 하나예요. 하나를 만든 뒤 복제해서 action 값만 바꾸면 돼요.'),
    h('p', { class: 'f-title', style: 'margin-top:14px' }, '① URL'), h('div', { class: 'code' }, `${location.origin}/api/quick`),
    S.guest ? h('p', { class: 'hint' }, '지금은 로그인이 꺼져 있어 키가 필요 없어요. 나중에 로그인을 켜면 키를 만들어 단축어에 넣어야 해요.') : h('div', {}, h('p', { class: 'f-title', style: 'margin-top:14px' }, '② Authorization 값'), keyBox),
    h('ol', {},
      h('li', {}, '단축어 앱에서 +를 누르고 “URL 콘텐츠 가져오기”를 추가해 ① URL을 넣어요.'),
      h('li', {}, S.guest ? '세부사항을 펼쳐 방법을 POST로 바꿔요.' : '세부사항을 펼쳐 방법은 POST로 바꾸고, 새로운 헤더를 추가해 왼쪽 칸(키)에 Authorization, 오른쪽 칸에 ②를 넣어요.'),
      h('li', {}, '본문 요청은 JSON으로 두고, 텍스트 항목을 추가해 왼쪽 칸(키)에 action, 오른쪽 칸에 아래 값을 적어요.'),
      h('li', {}, '“알림 보기”를 추가하고 내용에 “URL 콘텐츠”를 넣어요.'),
      h('li', {}, '이름에 이모지를 붙여 저장하고, 단축어 폴더 하나에 모아요.'),
      h('li', {}, '홈 화면을 길게 눌러 단축어 위젯을 추가하고, 위젯에서 그 폴더를 골라요.')),
    h('div', { class: 'list' }, acts.map(([l, a, v]) => h('div', { class: 'item' }, h('span', { class: 'grow' }, l, v && h('br'), v && h('span', { class: 'sub' }, `value에 ${v} 입력`)), h('span', { class: 'end' }, a)))),
    h('p', { class: 'sub', style: 'margin-top:12px' }, 'value가 필요한 버튼은 맨 앞에 “입력 요청”을 추가하고, JSON에 텍스트 항목 value를 만들어 “입력 요청” 결과를 넣어요.'),
  ]);
}
function babyFields() {
  const name = h('input', { maxlength: 20, value: S?.baby?.name || '', placeholder: '예: 하늘' }), birth = h('input', { type: 'date', value: S?.baby?.birth || '' });
  const due = h('input', { type: 'date', value: S?.baby?.due || '' });
  return { parts: [field('아이 이름', name), field('생일', birth), field('출산 예정일 (3주 넘게 일찍 태어났을 때만)', due)], save: async () => { await call('PUT', '/baby', { name: name.value, birth: birth.value, due: due.value }); await refresh(); } };
}
const face = () => (S.baby.photo_at ? h('img', { src: globalThis.demoPhoto, alt: '' }) : '👶');
// 사진을 고르고, 끌고 키워서 동그라미에 맞춘다. 위치 정보가 없는 작은 JPEG로 새로 만들어 보낸다.
function photoPicker() {
  const SIZE = 320, canvas = h('canvas', { width: SIZE, height: SIZE, 'aria-label': '사진을 끌어서 얼굴을 맞추세요' }), ctx = canvas.getContext('2d');
  let img = null, x = 0, y = 0, gone = false;
  const zoom = h('input', { type: 'range', min: 1, max: 4, step: 0.01, value: 1, 'aria-label': '사진 크기' });
  const err = h('p', { class: 'err', role: 'alert' }), view = h('div', { class: 'avatar big' }, face());
  const scale = () => SIZE / Math.min(img.width, img.height) * Number(zoom.value);
  const draw = () => {
    const s = scale(), w = img.width * s, ht = img.height * s;
    x = Math.min(0, Math.max(SIZE - w, x)); y = Math.min(0, Math.max(SIZE - ht, y));
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SIZE, SIZE); ctx.drawImage(img, x, y, w, ht);
  };
  let last = 1;
  zoom.addEventListener('input', () => { const k = Number(zoom.value) / last; last = Number(zoom.value); x = SIZE / 2 - (SIZE / 2 - x) * k; y = SIZE / 2 - (SIZE / 2 - y) * k; draw(); });
  let from = null;
  canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!from) return; const k = SIZE / canvas.clientWidth; x += (e.clientX - from[0]) * k; y += (e.clientY - from[1]) * k; from = [e.clientX, e.clientY]; draw(); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { from = null; });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': '사진 고르기' }), tune = h('div', { class: 'tune', hidden: true }, h('p', { class: 'or' }, '사진을 끌어서 옮기고, 아래 막대로 크기를 맞추세요'), zoom);
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    err.textContent = '';
    try {
      img = await createImageBitmap(file.files[0]);
      zoom.value = last = 1; gone = false;
      x = (SIZE - img.width * scale()) / 2; y = (SIZE - img.height * scale()) / 2; draw();
      view.replaceChildren(canvas); tune.hidden = false; drop.hidden = false;
    } catch { img = null; err.textContent = '이 사진은 열 수 없어요. 다른 사진을 골라 주세요'; }
    file.value = '';
  });
  const drop = h('button', { type: 'button', class: 'link danger', hidden: !S.baby.photo_at, onclick: () => { img = null; gone = true; view.replaceChildren('👶'); tune.hidden = true; drop.hidden = true; } }, '사진 지우기');
  return {
    el: h('div', { class: 'photo' }, view, tune, h('div', { class: 'tools' }, h('button', { type: 'button', class: 'link', onclick: () => file.click() }, '📷 사진 고르기'), drop), file, err),
    save: async () => { if (img) await call('PUT', '/photo', { photo: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] }); else if (gone && S.baby.photo_at) await call('PUT', '/photo', { photo: null }); },
  };
}
function babySheet() { const f = babyFields(), p = photoPicker(); openSheet('👶 아이 정보', [p.el, f.parts, foodCards()], { save: async () => { await p.save(); await f.save(); } }); }
function simpleScreen(emoji, title, sub, parts, label, save) {
  $('#tabs').hidden = true;
  const err = h('p', { class: 'err', role: 'alert' });
  $('#app').replaceChildren(h('form', { class: 'join', novalidate: true, onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; try { await save(); } catch (x) { err.textContent = x.message; } } },
    h('div', { class: 'em' }, emoji), h('h1', {}, title), h('p', { class: 'sub', style: 'margin-top:8px' }, sub), h('div', { class: 'card' }, parts, err, h('button', { class: 'btn' }, label))));
}
function showBabySetup() { if ($('.join.baby')) return; const f = babyFields(); simpleScreen('👶', '아이를 알려주세요', '이름과 생일은 가족에게만 보여요.', f.parts, '시작하기', f.save); $('.join').classList.add('baby'); }
function showJoin() {
  if ($('#sheet').open) $('#sheet').close();
  ready = false;
  if ($('.join.enter')) return;
  const name = h('input', { maxlength: 20, placeholder: '예: 엄마, 아빠, 할머니' }), code = h('input', { maxlength: 200, autocapitalize: 'none', autocomplete: 'off', autocorrect: 'off' });
  simpleScreen('🍼', '아이 하루', '아이폰에서는 공유 버튼 → “홈 화면에 추가”를 먼저 하고, 그 앱에서 로그인해 주세요.', [field('기록에 표시할 이름', name), field('초대 코드 (처음이면 설정 코드)', code)], '들어가기', async () => {
    await call('POST', '/join', { name: name.value, code: code.value });
    tab = 'today'; await refresh();
  });
  $('.join').classList.add('enter');
}

/* ---------- 시작 ---------- */
$('#sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyNight);
// 키보드로 움직일 때만 테두리를 보인다.
const keys = (on) => document.documentElement.classList.toggle('keys', on);
document.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) keys(true); }, true);
document.addEventListener('pointerdown', () => keys(false), true);
document.addEventListener('touchstart', () => {}, { passive: true }); // 이게 있어야 아이폰이 :active를 바로 보여준다
const quiet = () => { if (ready && S?.baby && !document.hidden && !$('#sheet').open) refresh().catch(() => {}); };
setInterval(() => { if (!swiped().length) quiet(); }, 20e3); // 밀어 둔 줄이 저절로 닫히지 않게
document.addEventListener('visibilitychange', quiet);
applyNight();
refresh().catch((e) => {
  if ($('.join')) return;
  $('#app').replaceChildren(h('p', { class: 'empty' }, e.message), h('button', { class: 'btn', onclick: () => location.reload() }, '다시 시도'));
});
