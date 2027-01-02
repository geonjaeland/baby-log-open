// 로그인을 켠 상태(SETUP_CODE 있음) 검사. npm test로 실행한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
const B = process.env.BASE || 'http://localhost:8787';
const id = () => crypto.randomUUID();
let cookie = '';
const req = (method, path, body, headers = { cookie }) => fetch(B + '/api' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
const ok = async (...a) => { const r = await req(...a); const t = await r.text(); assert.equal(r.status, 200, t); try { return JSON.parse(t); } catch { return t; } };
const joinAs = async (name, code) => { const r = await req('POST', '/join', { name, code }, {}); return [r.status, r.headers.get('set-cookie')?.split(';')[0]]; };
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const state = () => ok('GET', `/state?from=${Date.now() - 864e5}&to=${Date.now() + 864e5}&today=${today}`);

test('로그인과 초대', async () => {
  assert.equal((await req('GET', '/state', null, {})).status, 401);
  assert.equal((await joinAs('침입자', 'nope'))[0], 403);
  const [s, c] = await joinAs('엄마', 'local-setup-code');
  assert.equal(s, 200); cookie = c;
  const { code } = await ok('POST', '/invite');
  assert.equal((await joinAs('아빠', code.toLowerCase()))[0], 200);
  assert.equal((await joinAs('남', code))[0], 403, '초대는 한 번만');
  assert.equal((await req('POST', '/invite', {}, { cookie, origin: 'https://evil.example' })).status, 403);
  await ok('PUT', '/baby', { name: '하늘', birth: '2026-06-01' });
});
test('기록 저장, 수정, 삭제, 검증', async () => {
  const f = id(), t = Date.now() - 3600e3;
  await ok('PUT', `/events/${f}`, { type: 'feed', subtype: 'formula', amount: '120', start_at: t });
  await ok('PUT', `/events/${f}`, { type: 'feed', subtype: 'formula', amount: 140, start_at: t });
  assert.equal((await state()).events.find((e) => e.id === f).amount, 140);
  for (const b of [{ type: 'temp', amount: 380 }, { type: 'temp', amount: '' }, { type: 'med' }, { type: 'visit' }, { type: 'note' }, { type: 'diaper', subtype: 'toString' }, { type: 'x' }])
    assert.equal((await req('PUT', `/events/${id()}`, { ...b, start_at: t })).status, 400, JSON.stringify(b));
  assert.equal((await req('PUT', `/events/${id()}`, { type: 'note', note: 'a', start_at: Date.now() + 36e5 })).status, 400);
  assert.equal((await req('PUT', `/events/${id()}`, { type: 'sleep', start_at: t, end_at: t - 1 })).status, 400);
  await ok('DELETE', `/events/${f}`);
  assert.ok(!(await state()).events.some((e) => e.id === f));
});
test('아픈 기간과 예방접종', async () => {
  const p = id(), v = id();
  await ok('PUT', `/periods/${p}`, { start_date: '2026-01-10', end_date: '2026-01-12' });
  assert.equal((await req('PUT', `/periods/${id()}`, { start_date: '2026-01-12', end_date: '2026-01-13' })).status, 409);
  assert.equal((await req('PUT', `/periods/${id()}`, { start_date: '2026-02-30' })).status, 400);
  await ok('PUT', `/vaccines/${v}`, { name: 'DTaP 1차', date: '2026-01-20' });
  const c = await ok('GET', `/calendar?start=2026-01-11&end=2026-01-31&from=${Date.parse('2026-01-11')}&to=${Date.parse('2026-02-01')}`);
  assert.equal(c.periods.length, 1); assert.equal(c.vaccines.length, 1);
  await ok('DELETE', `/periods/${p}`); await ok('DELETE', `/vaccines/${v}`);
});
test('입원과 조리원 기간', async () => {
  const a = id(), b = id(), cal = () => ok('GET', `/calendar?start=2026-06-01&end=2026-06-30&from=${Date.parse('2026-06-01')}&to=${Date.parse('2026-07-01')}`);
  await ok('PUT', `/stays/${a}`, { kind: 'hospital', start_date: '2026-05-30', end_date: '2026-06-03', place: '튼튼병원' });
  await ok('PUT', `/stays/${b}`, { kind: 'care', start_date: '2026-06-03', end_date: '2026-06-17' });
  assert.deepEqual((await cal()).stays.map((s) => [s.kind, s.place]), [['hospital', '튼튼병원'], ['care', null]]);
  for (const [x, code] of [[{ kind: 'care', start_date: '2026-06-17' }, 409], [{ kind: 'x', start_date: '2026-06-20' }, 400], [{ kind: 'care', start_date: '2026-07-20', end_date: '2026-07-01' }, 400], [{ kind: 'care' }, 400]])
    assert.equal((await req('PUT', `/stays/${id()}`, x)).status, code, JSON.stringify(x));
  await ok('DELETE', `/stays/${a}`); await ok('DELETE', `/stays/${b}`);
  assert.equal((await cal()).stays.length, 0);
});
test('통계와 체중', async () => {
  await ok('PUT', '/baby', { name: '하늘', birth: '2026-06-01', due: '2026-07-10' });
  assert.equal((await state()).baby.due, '2026-07-10');
  const m = id(), old = id();
  await ok('PUT', `/measures/${m}`, { date: today, weight: '6,4', height: 63.5 });
  await ok('PUT', `/measures/${old}`, { date: '2026-07-01', weight: 4.1 });
  assert.deepEqual([(await state()).baby.weight, (await state()).baby.weight_date], [6.4, today], '가장 최근에 잰 몸무게를 쓴다');
  assert.deepEqual((await ok('GET', '/growth')).measures.map((x) => x.weight), [4.1, 6.4]);
  for (const x of [{ date: today, weight: 6400 }, { date: today }, { date: '2099-01-01', weight: 5 }]) assert.equal((await req('PUT', `/measures/${id()}`, x)).status, 400);
  await ok('DELETE', `/measures/${old}`);
  await ok('PUT', '/feeding', { feeding: 'breast' });
  assert.equal((await state()).baby.feeding, 'breast');
  assert.equal((await req('PUT', '/feeding', { feeding: 'x' })).status, 400);
  await ok('PUT', '/feeding', { feeding: 'mixed' });
  const f = id();
  await ok('PUT', `/events/${f}`, { type: 'feed', subtype: 'formula', amount: 90, start_at: Date.now() - 36e5 });
  assert.ok((await ok('GET', `/stats?from=${Date.now() - 864e5}&to=${Date.now()}`)).some((e) => e.id === f));
  assert.equal((await req('GET', `/stats?from=1&to=${Date.now()}`)).status, 400);
  await ok('DELETE', `/events/${f}`);
});
test('위젯', async () => {
  const { token } = await ok('POST', '/widget-token');
  const w = { authorization: `Bearer ${token}` };
  const q = async (action, value) => { const r = await req('POST', '/quick', { action, value }, w); return [r.status, await r.text()]; };
  assert.match((await q('formula', '120'))[1], /분유 120ml 기록 완료/);
  assert.match((await q('formula', '120'))[1], /방금 같은/);
  assert.match((await q('solid', '60'))[1], /이유식 60g/);
  assert.match((await q('pump', '80'))[1], /유축 80ml/);
  assert.equal((await q('pump'))[0], 400);
  assert.match((await q('temp', '38,4'))[1], /38\.4°/);
  assert.equal((await q('temp'))[0], 400);
  assert.match((await q('med', '시럽 3ml'))[1], /시럽 3ml/);
  assert.match((await q('sleep'))[1], /잠들었어요/);
  assert.match((await q('sleep'))[1], /방금 잠든/);
  assert.match((await q('status'))[1], /자는 중/);
  assert.equal((await req('PUT', `/events/${id()}`, { type: 'sleep', start_at: Date.now() })).status, 409);
  assert.match((await q('sleep_end'))[1], /일어났어요/);
  assert.equal((await req('GET', '/devices', null, w)).status, 403, '위젯 키는 조회 불가');
  const d = (await ok('GET', '/devices')).find((x) => x.kind === 'widget');
  await ok('DELETE', `/devices/${d.id}`);
  assert.equal((await q('pee'))[0], 401);
});
test('보이는 위젯 키는 오늘 기록을 보기만 한다', async () => {
  const { token } = await ok('POST', '/widget-token', { view: true }), eid = id(), none = { cookie: '' };
  await ok('PUT', `/events/${eid}`, { type: 'note', start_at: Date.now(), note: '비밀 메모' });
  const res = await req('GET', `/v/${token}`, undefined, none), d = await res.json();
  assert.equal(res.status, 200); assert.match(d.day, /^D[+-]\d+$/); assert.equal(typeof d.stash, 'number'); assert.ok(d.rows.length && d.rows.length <= 7); assert.ok(d.rows.every((r) => r.main && r.time)); assert.match(d.age, /생후 \d+일|예정일 D-/); for (const k of ['feed', 'diaper', 'sleep']) if (d[k]) assert.match(d[k].when, /[전후] \d+:\d\d/);
  assert.doesNotMatch(JSON.stringify(d), /비밀 메모|undefined|NaN/);
  for (const [m, p, h] of [['GET', `/w/${token}/pee`, none], ['GET', '/export', { cookie: `s=${token}` }], ['POST', '/quick', { cookie: '', authorization: `Bearer ${token}` }], ['GET', `/v/${'a'.repeat(64)}`, none]]) assert.equal((await req(m, p, m === 'POST' ? { action: 'pee' } : undefined, h)).status, 401, p);
  const writer = (await ok('POST', '/widget-token')).token; assert.equal((await req('GET', `/v/${writer}`, undefined, none)).status, 401, '기록용 키로는 못 본다');
  const press = async (action, value) => { const r = await req('POST', '/quick', { action, value }, { cookie: '', authorization: `Bearer ${writer}` }); return [await r.text(), r.headers.get('x-made')]; }, count = async () => (await (await req('GET', '/export')).json()).events.length, before = await count();
  const [, made] = await press('formula', 77); assert.equal(await count(), before + 1); assert.equal((await press('formula', 77))[1], null, '이미 있던 기록은 취소를 권하지 않는다');
  assert.match((await press('undo', made))[0], /취소했어요/); assert.equal(await count(), before); assert.match((await press('undo', made))[0], /이미 지워진/); assert.match((await press('undo', 'pee'))[0], /취소할 수 없는/); assert.equal(await count(), before);
  for (const x of (await ok('GET', '/devices')).filter((x) => x.kind !== 'web')) await ok('DELETE', `/devices/${x.id}`);
  assert.equal((await req('GET', `/v/${token}`, undefined, none)).status, 401); await ok('DELETE', `/events/${eid}`);
});
test('단축어 링크는 주소만으로 기록하고, 다른 것은 못 한다', async () => {
  const { token } = await ok('POST', '/widget-token'), n = async () => (await (await req('GET', '/export')).json()).events.length;
  const get = async (p, headers = {}, method = 'GET') => { const r = await req(method, p, method === 'GET' ? undefined : {}, headers); return [r.status, await r.text(), r.headers]; };
  const start = await n(), a = await get(`/w/${token}/bath`);
  assert.equal(a[0], 200); assert.equal(a[1], '하늘 목욕했어를 기록했어요'); assert.match(a[2].get('cache-control'), /no-store/); assert.equal(await n(), start + 1);
  const said = async (x) => { const t = (await get(`/w/${token}/${x}`))[1]; await ok('DELETE', `/events/${(await (await req('GET', '/export')).json()).events.at(-1).id}`); return t; };
  assert.equal(await said('breast'), '하늘 밥 먹었어를 기록했어요');
  assert.equal(await said('pee'), '하늘 쉬 쌌어를 기록했어요'); assert.equal(await said('poo'), '하늘 똥 쌌어를 기록했어요'); assert.equal(await said('formula?value=133'), '하늘 분유 133ml 먹었어를 기록했어요'); assert.equal(await said('supp?value=유산균'), '하늘 유산균 먹었어를 기록했어요');
  assert.match((await get(`/w/${token}/status`))[1], /수유|기저귀|깬 지|체온/);
  // fetch는 이 헤더를 마음대로 바꾸므로 http로 직접 보낸다.
  for (const mode of ['navigate', 'no-cors']) {
    const page = await new Promise((done, fail) => http.get(`${B}/api/w/${token}/tummy`, { headers: { 'sec-fetch-mode': mode } }, async (r) => { let t = ''; for await (const x of r.setEncoding('utf8')) t += x; done(t); }).on('error', fail));
    assert.match(page, /기록되지 않아요/);
  }
  assert.equal(await n(), start + 1);
  assert.equal((await get(`/w/${token}/nope`))[0], 400); assert.equal((await get(`/w/${'a'.repeat(64)}/pee`))[0], 401);
  for (const m of ['POST', 'DELETE', 'PUT']) assert.notEqual((await get(`/w/${token}/pee`, {}, m))[0], 200, m);
  assert.notEqual((await get(`/w/${token}/state`))[0], 200); assert.equal((await req('GET', '/export', null, { cookie: `s=${token}` })).status, 401);
  for (const d of (await ok('GET', '/devices')).filter((x) => x.kind === 'widget')) await ok('DELETE', `/devices/${d.id}`);
  assert.match((await get(`/w/${token}/pee`))[1], /끊긴 링크/); assert.equal(await n(), start + 1);
  await ok('DELETE', `/events/${(await (await req('GET', '/export')).json()).events.at(-1).id}`); assert.equal(await n(), start);
});
test('해열제는 성분과 양으로 저장하고, 하루 총량을 정한다', async () => {
  const t = Date.now() - 60e3, put = async (x) => { const i = id(); return [(await req('PUT', `/events/${i}`, { type: 'med', start_at: t, ...x })).status, i]; };
  const [s, a] = await put({ detail: { drug: 'acet', ml: 3.5, conc: 32 } }); assert.equal(s, 200);
  const [, b] = await put({ detail: { drug: 'ibu', mg: 60 } });
  const e = (await state()).fever, one = e.find((x) => x.id === a);
  assert.equal(one.title, '아세트아미노펜 3.5ml'); assert.equal(JSON.parse(one.detail).mg, 112);
  assert.equal(e.find((x) => x.id === b).title, '이부프로펜 60mg');
  for (const d of [{ drug: 'x', mg: 1 }, { drug: 'toString', mg: 5 }, { drug: 'acet' }, { drug: 'acet', ml: 3 }, { drug: 'acet', ml: -1, conc: 32 }]) assert.equal((await put({ detail: d }))[0], 400, JSON.stringify(d));
  const [so, o] = await put({ title: '항생제 4ml', detail: { drug: 'other' } }); assert.equal(so, 200); assert.equal((await put({ detail: { drug: 'other' } }))[0], 400);
  assert.equal((await state()).fever.find((x) => x.id === o).title, '항생제 4ml'); await ok('DELETE', `/events/${o}`);
  for (const [d, title, name, mg] of [[{ drug: 'acet', g: 0.5, conc: 200 }, '아세트아미노펜 0.5g', undefined, 100], [{ drug: 'acet', g: 0.5 }, '아세트아미노펜 0.5g', undefined, 0], [{ drug: 'other', g: 1.5 }, '항생제 1.5g', '항생제'], [{ drug: 'other', ml: 4 }, '항생제 4ml', '항생제']]) {
    const [s2, x] = await put({ title: '항생제', detail: d }); assert.equal(s2, 200);
    const row = (await state()).fever.find((y) => y.id === x), got = JSON.parse(row.detail);
    assert.deepEqual([row.title, got.name, got.mg], [title, name, mg]);
    assert.equal((await req('PUT', `/events/${x}`, row)).status, 200);
    assert.equal((await state()).fever.find((y) => y.id === x).title, title, '되돌려도 이름이 그대로'); await ok('DELETE', `/events/${x}`);
  }
  for (const d of [{ drug: 'acet', g: 0 }, { drug: 'acet', g: 1, conc: 5000 }, { drug: 'other', ml: -2 }]) assert.equal((await put({ title: '약', detail: d }))[0], 400, JSON.stringify(d));
  await ok('PUT', '/settings', { backup_folder: ' 내 드라이브 / 백업 ', backup_done: true });
  { const { baby } = await state(); assert.equal(baby.backup_folder, '내 드라이브 / 백업'); assert.match(baby.backup_date, /^\d{4}-\d\d-\d\d$/); assert.equal(typeof baby.first_at, 'number'); }
  await ok('PUT', '/settings', { backup_folder: '' }); assert.equal((await state()).baby.backup_folder, null);
  assert.equal((await req('PUT', '/settings', { backup_folder: 'x'.repeat(101) })).status, 400);
  {
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60000, 7)]).toString('base64');
    assert.equal((await req('GET', '/photo')).status, 404);
    await ok('PUT', '/photo', { photo: jpg });
    const { baby } = await state(); assert.ok(baby.photo_at > 0); assert.equal(baby.photo, undefined);
    const r = await req('GET', `/photo?v=${baby.photo_at}`); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.match(r.headers.get('cache-control'), /^private/); assert.equal(Buffer.from(await r.arrayBuffer()).toString('base64'), jpg);
    for (const photo of ['', 'abc', 5, '<svg onload=x>', Buffer.from('<html>').toString('base64')]) assert.equal((await req('PUT', '/photo', { photo })).status, 400, String(photo));
    assert.equal((await req('PUT', '/photo', { photo: '/9j/' + 'A'.repeat(200000) })).status, 413);
    assert.equal((await fetch(B + '/api/photo')).status, 401);
    await ok('PUT', '/photo', { photo: null }); assert.equal((await state()).baby.photo_at, null);
  }
  await ok('PUT', '/settings', { med_limits: { acet: 400 } });
  let baby = (await state()).baby; assert.deepEqual(JSON.parse(baby.med_limits), { acet: 400 }); assert.equal(baby.supp_remind, 1, '다른 설정은 그대로');
  await ok('PUT', '/settings', { med_limits: {} }); assert.equal((await state()).baby.med_limits, null);
  for (const i of [a, b]) await ok('DELETE', `/events/${i}`);
});
test('대변 색, 이유식 재료, 영양제, 처음 한 순간', async () => {
  const t = Date.now() - 60e3, ids = [], put = async (x) => { const i = id(); const r = await req('PUT', `/events/${i}`, { start_at: t, ...x }); if (r.status === 200) ids.push(i); return [r.status, i]; };
  const find = async (i) => (await state()).events.find((e) => e.id === i);
  const [, poo] = await put({ type: 'diaper', subtype: 'poo', detail: { color: 'white', texture: 'loose', x: 1 } });
  const saved = await find(poo);
  assert.deepEqual(JSON.parse(saved.detail), { color: 'white', texture: 'loose' });
  await ok('DELETE', `/events/${poo}`); await ok('PUT', `/events/${poo}`, saved);
  assert.equal((await find(poo)).detail, saved.detail, '되돌리기를 해도 색이 남는다');
  assert.equal((await find((await put({ type: 'diaper', subtype: 'poo' }))[1])).detail, null);
  assert.equal((await find((await put({ type: 'diaper', subtype: 'pee', detail: { color: 'red' } }))[1])).detail, null);
  for (const x of [{ type: 'diaper', subtype: 'poo', detail: { color: 'pink' } }, { type: 'feed', subtype: 'solid', detail: { foods: '쌀' } }, { type: 'feed', subtype: 'solid', detail: { reactions: ['x'] } }, { type: 'supp' }, { type: 'first' }]) assert.equal((await put(x))[0], 400, JSON.stringify(x));
  await put({ type: 'feed', subtype: 'solid', amount: 50, detail: { foods: ['쌀', ' 소고기 ', '쌀'], reactions: ['hives'] } });
  const [, meal] = await put({ type: 'feed', subtype: 'solid', amount: 30.5, detail: { foods: ['쌀', '배'], grams: { 쌀: '20', 배: 10.5, 없음: 5 }, liked: ['배', '없음'], reactions: ['hives'], suspects: ['배'] } });
  assert.deepEqual(JSON.parse((await find(meal)).detail), { foods: ['쌀', '배'], reactions: ['hives'], grams: { 쌀: 20, 배: 10.5 }, liked: ['배'], suspects: ['배'] });
  for (const detail of [{ foods: ['쌀'], grams: [1] }, { foods: ['쌀'], grams: { 쌀: -3 } }, { foods: ['쌀'], liked: '쌀' }]) assert.equal((await put({ type: 'feed', subtype: 'solid', detail }))[0], 400);
  await ok('DELETE', `/events/${meal}`);
  await put({ type: 'first', title: '뒤집기' });
  const g = await ok('GET', '/growth');
  assert.deepEqual(JSON.parse(g.solids.at(-1).detail), { foods: ['쌀', '소고기'], reactions: ['hives'] });
  assert.equal(g.firsts[0].title, '뒤집기');
  const q = async (action, value) => (await req('POST', '/quick', { action, value })).text();
  assert.match(await q('supp_check'), /아직/);
  assert.match(await q('status'), /영양제 아직/);
  assert.match(await q('supp'), /비타민D 기록 완료/);
  assert.match(await q('supp_check'), /오늘 영양제를 먹였어요. 비타민D/);
  assert.doesNotMatch(await q('status'), /영양제/);
  assert.match(await q('bath'), /목욕 기록 완료/);
  assert.match(await q('tummy', '5'), /터미타임 5분/);
  await ok('PUT', '/settings', { supp_remind: false });
  assert.equal((await state()).baby.supp_remind, 0);
  await ok('PUT', '/settings', { supp_remind: true });
  for (const e of (await state()).events.filter((x) => ids.includes(x.id) || ['supp', 'bath', 'tummy'].includes(x.type))) await ok('DELETE', `/events/${e.id}`);
});
test('보관 모유', async () => {
  const before = (await state()).events.filter((e) => ['pump', 'stash'].includes(e.type) || e.subtype === 'pumped');
  for (const e of before) await ok('DELETE', `/events/${e.id}`);
  const t = Date.now() - 3 * 3600e3, a = id(), f = id(), m = id(), put = (i, b) => ok('PUT', `/events/${i}`, b), left = async () => (await state()).stash.map((b) => [b.place, b.ml, b.thawed]);
  assert.deepEqual(await left(), []);
  await put(a, { type: 'pump', subtype: 'pump_l', amount: 100, start_at: t, detail: { store: 'freezer' } });
  assert.deepEqual(await left(), [['freezer', 100, false]]);
  await put(f, { type: 'feed', subtype: 'pumped', amount: 30, start_at: t + 1000, detail: { from: 'freezer', batch: a } });
  await put(m, { type: 'stash', subtype: 'move', amount: 20, start_at: t + 2000, detail: { place: 'freezer', batch: a } });
  assert.deepEqual(await left(), [['fridge', 20, true], ['freezer', 50, false]]);
  await put(a, { type: 'pump', subtype: 'pump_l', amount: 120, start_at: t, detail: { store: 'freezer' } });
  assert.deepEqual(await left(), [['fridge', 20, true], ['freezer', 70, false]], '고치면 바로 다시 센다');
  for (const b of [{ type: 'stash', subtype: 'move', amount: 10 }, { type: 'stash', subtype: 'discard', amount: 0, detail: { place: 'fridge' } }, { type: 'stash', subtype: 'discard', amount: 5, detail: { place: 'none' } }, { type: 'stash', subtype: 'x', amount: 5, detail: { place: 'fridge' } }, { type: 'pump', subtype: 'pump', amount: 5, detail: { store: 'toString' } }, { type: 'feed', subtype: 'pumped', detail: { from: 'fridge', batch: 'x' } }])
    assert.equal((await req('PUT', `/events/${id()}`, { start_at: t, ...b })).status, 400, JSON.stringify(b));
  const file = (await ok('GET', '/export')).events.filter((e) => [a, f, m].includes(e.id));
  for (const i of [m, f, a]) await ok('DELETE', `/events/${i}`);
  assert.deepEqual(await left(), []);
  assert.equal((await ok('POST', '/import', { kind: 'events', rows: file })).added, 3);
  assert.deepEqual(await left(), [['fridge', 20, true], ['freezer', 70, false]], '백업을 불러와도 그대로');
  for (const i of [m, f, a]) await ok('DELETE', `/events/${i}`);
});
test('수유 타이머', async () => {
  const timer = (body) => req('POST', '/timer', body);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await ok('POST', '/timer', { action: 'start', subtype: 'breast_l' });
  assert.equal((await timer({ action: 'start', subtype: 'formula' })).status, 409, '한 번에 하나만');
  let t = (await state()).timer;
  assert.deepEqual([t.side, t.member, t.since === t.started_at], ['l', '엄마', true]);
  assert.equal((await timer({ action: 'pause', id: id() })).status, 409, '예전 화면의 버튼');
  await wait(1100);
  await ok('POST', '/timer', { action: 'side', side: 'r', id: t.event_id });
  await ok('POST', '/timer', { action: 'pause', id: t.event_id });
  const p = (await state()).timer;
  assert.ok(p.since === null && p.side === 'r' && p.left_ms >= 1000 && p.left_ms < 5000 && p.right_ms < 2000);
  await wait(600);
  await ok('POST', '/timer', { action: 'pause', id: t.event_id });
  assert.equal((await state()).timer.right_ms, p.right_ms, '멈춘 동안은 늘지 않는다');
  const both = await Promise.all([timer({ action: 'end', id: t.event_id }), timer({ action: 'end', id: t.event_id })]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], '둘이 동시에 끝내도 기록은 하나');
  const s = await state(), e = s.events.find((x) => x.id === t.event_id);
  assert.equal(s.timer, null);
  assert.deepEqual([e.subtype, e.end_at - e.start_at], ['breast_l', p.left_ms + p.right_ms], '15초 미만인 쪽은 빼고, 멈춘 시간도 뺀다');

  await ok('POST', '/timer', { action: 'start', subtype: 'formula' });
  t = (await state()).timer;
  assert.equal((await timer({ action: 'side', side: 'l', id: t.event_id })).status, 400);
  assert.equal((await timer({ action: 'end', id: t.event_id, amount: 5000 })).status, 400);
  assert.ok((await state()).timer, '저장에 실패하면 타이머는 남는다');
  const f = await ok('POST', '/timer', { action: 'end', id: t.event_id, amount: 120, minutes: 12 });
  assert.deepEqual([f.amount, f.end_at - f.start_at], [120, 12 * 60e3]);
  // 깜빡하고 늦게 켜거나 시작 시간을 고치기
  const min = 60e3, near = (a, b) => assert.ok(Math.abs(a - b) < 5000, `${a} ≠ ${b}`), t0 = Date.now();
  await ok('POST', '/timer', { action: 'start', subtype: 'breast_l', started_at: t0 - 20 * min });
  t = (await state()).timer;
  assert.deepEqual([t.started_at, t.since], [t0 - 20 * min, t0 - 20 * min]);
  await ok('POST', '/timer', { action: 'side', side: 'r', id: t.event_id });
  await ok('POST', '/timer', { action: 'shift', id: t.event_id, started_at: t0 - 30 * min });
  t = (await state()).timer; near(t.left_ms, 20 * min); near(t.right_ms, 10 * min); assert.equal(t.started_at, t0 - 30 * min); assert.ok(t.since);
  await ok('POST', '/timer', { action: 'pause', id: t.event_id });
  await ok('POST', '/timer', { action: 'shift', id: t.event_id, started_at: t0 - 5 * min });
  t = (await state()).timer; near(t.left_ms, 5 * min); assert.deepEqual([t.right_ms, t.since], [0, null]);
  for (const started_at of [t0 + 60 * min, t0 - 25 * 60 * min, 'x', null]) assert.equal((await timer({ action: 'shift', id: t.event_id, started_at })).status, 400);
  await ok('POST', '/timer', { action: 'cancel', id: t.event_id });
  for (const started_at of [t0 + 60 * min, t0 - 25 * 60 * min, 'x']) assert.equal((await timer({ action: 'start', subtype: 'formula', started_at })).status, 400);
  await ok('POST', '/timer', { action: 'start', subtype: 'solid' });
  await ok('POST', '/timer', { action: 'cancel', id: (await state()).timer.event_id });
  assert.equal((await state()).timer, null);

  const { token } = await ok('POST', '/widget-token');
  const w = { authorization: `Bearer ${token}` }, q = async (action, value) => (await req('POST', '/quick', { action, value }, w)).text();
  assert.match(await q('timer_end'), /없어요/);
  assert.match(await q('timer_l'), /왼쪽 수유 시작/);
  assert.match(await q('timer_l'), /이미 왼쪽/);
  assert.match(await q('timer_r'), /오른쪽으로 바꿨/);
  assert.match(await q('timer_bottle'), /먼저 끝내/);
  assert.match(await q('status'), /먹는 중/);
  assert.match(await q('timer_end'), /기록 완료/);
  assert.equal((await req('POST', '/timer', { action: 'start', subtype: 'solid' }, w)).status, 403);
  for (const x of [t.event_id, e.id]) await ok('DELETE', `/events/${x}`);
});
test('백업을 불러오면 없는 기록만 더한다', async () => {
  const id = () => crypto.randomUUID(), start_at = Date.now() - 3600e3, a = id(), b = id(), z = id();
  await ok('PUT', `/events/${a}`, { type: 'note', note: '지금 내용', start_at });
  const rows = [{ id: a, type: 'note', note: '백업 내용', start_at, member: '엄마' }, { id: b, type: 'feed', subtype: 'solid', amount: 40, start_at, detail: '{"foods":["쌀"]}', member: '되살린 이모' }, { id: z, type: 'med', title: '항생제 4ml', detail: '{"drug":"other","ml":4,"name":"항생제"}', start_at, member: '엄마' },
    { id: 'x', type: 'note', note: '1', start_at }, { id: id(), type: 'nope', start_at }, { id: id(), type: 'temp', amount: 99, start_at }, null];
  const [s1, r1] = await (async () => { const r = await req('POST', '/import', { kind: 'events', rows }); return [r.status, await r.json()]; })();
  assert.deepEqual([s1, r1], [200, { added: 2, same: 1, failed: 4 }]);
  const list = (await (await req('GET', '/export')).json()).events, find = (x) => list.find((e) => e.id === x);
  assert.equal(find(a).note, '지금 내용'); assert.deepEqual([find(b).member, find(b).amount, find(b).detail], ['되살린 이모', 40, '{"foods":["쌀"]}']); assert.equal(find(z).title, '항생제 4ml');
  assert.deepEqual(await (await req('POST', '/import', { kind: 'events', rows })).json(), { added: 0, same: 3, failed: 4 });
  const before = (await state()).baby;
  assert.deepEqual(await (await req('POST', '/import', { kind: 'baby', baby: { name: '다른 이름', birth: '2020-01-01' } })).json(), { made: false }); assert.equal((await state()).baby.name, before.name);
  for (const body of [{ kind: 'tokens', rows: [] }, { kind: 'events' }, { kind: 'events', rows: Array(301).fill({}) }, { kind: 'baby' }]) assert.equal((await req('POST', '/import', body)).status, 400, JSON.stringify(body).slice(0, 60));
  assert.equal((await req('POST', '/import', { kind: 'events', rows }, {})).status, 401);
  for (const x of [a, b, z]) await ok('DELETE', `/events/${x}`);
});
test('코드 반복 실패 차단', async () => {
  for (let i = 0; i < 12; i++) await joinAs('x', 'bad' + i);
  assert.equal((await joinAs('x', 'bad'))[0], 429);
});
