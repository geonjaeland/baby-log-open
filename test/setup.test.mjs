// 설정이 빠졌을 때 기록이 열리지 않는지 검사
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.js';

const ask = async (vars, path = '/state') => { const r = await handle(new Request(`https://a.example/api${path}`), vars); return [r.status, (await r.json()).error]; };
test('설정 코드가 없거나 짧으면 아무것도 열리지 않는다', async () => {
  for (const path of ['/state', '/export', '/growth']) for (const vars of [{}, { SETUP_CODE: '  ' }, { OPEN_ACCESS: 'no' }, { OPEN_ACCESS: '1' }]) {
    const [status, error] = await ask(vars, path);
    assert.equal(status, 503); assert.match(error, /설정 코드가 아직 없어요/);
  }
  for (const OPEN_ACCESS of ['', 'yes']) assert.match((await ask({ SETUP_CODE: '1234', OPEN_ACCESS }))[1], /너무 짧아요/);
});
test('설정 코드가 있고 데이터베이스가 없으면 그 사실을 알려준다', async () => {
  assert.match((await ask({ SETUP_CODE: 'long-enough-code' }))[1], /데이터베이스가 아직/);
});
