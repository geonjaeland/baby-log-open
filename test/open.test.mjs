// 로그인을 끈 상태(OPEN_ACCESS=yes) 검사. npm test로 실행한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const B = process.env.BASE || 'http://localhost:8787';
const req = (method, path, body, headers = {}) => fetch(B + '/api' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
const state = async () => (await req('GET', `/state?from=${Date.now() - 864e5}&to=${Date.now() + 864e5}&today=2026-12-22`));

test('로그인 없이 기록하고 볼 수 있다', async () => {
  assert.equal((await req('PUT', '/baby', { name: '하늘', birth: '2026-07-10' })).status, 200);
  assert.match(await (await req('POST', '/quick', { action: 'pee' })).text(), /기록 완료/);
  const r = await state(), s = await r.json();
  assert.deepEqual([r.status, s.open, s.guest, s.me, s.events[0].member], [200, true, true, '가족', '가족']);
  assert.equal(r.headers.get('set-cookie'), null);
});
test('나중에도 통하는 초대 코드와 키는 만들 수 없다', async () => {
  for (const [m, p] of [['POST', '/invite'], ['POST', '/widget-token'], ['GET', '/devices'], ['DELETE', '/devices/1']]) assert.equal((await req(m, p, m === 'GET' ? undefined : {})).status, 403, p);
});
test('다른 사이트에서 보낸 쓰기는 막는다', async () => {
  assert.equal((await req('POST', '/quick', { action: 'pee' }, { origin: 'https://evil.example' })).status, 403);
});
test('전체 내려받기에는 기록이 모두 들어가고 로그인 정보는 없다', async () => {
  await Promise.all(Array.from({ length: 5 }, (_, i) => req('PUT', `/measures/${crypto.randomUUID()}`, { date: `2026-08-0${i + 1}`, weight: 5 + i })));
  const d = await (await req('GET', '/export')).json();
  assert.deepEqual([d.measures.length, d.events.length, d.next, d.baby.name], [5, 1, null, '하늘']);
  assert.doesNotMatch(JSON.stringify(d), /token|hash/);
  assert.deepEqual((await (await req('GET', `/export?after=${d.events[0].n}`)).json()).events, []);
});
