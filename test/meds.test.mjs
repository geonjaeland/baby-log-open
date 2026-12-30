import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorKind } from '../src/index.js';
import { shape, targets, tidy } from '../src/db.js';
import { HOUR, DRUGS, doseRange, dayMax, status, check, mlOf } from '../public/meds.js';
const T = 1800000000000, d = (drug, h, mg) => ({ drug, at: T + h * HOUR, mg }), who = { kg: 8, months: 8 };

test('몸무게로 1회량과 하루 최대량을 계산한다', () => {
  assert.deepEqual(doseRange('acet', 8), [80, 120]);
  assert.equal(mlOf(120, DRUGS.acet.conc), 3.7);
  assert.equal(dayMax('acet', 8), 600); assert.equal(dayMax('ibu', 8), 320); assert.equal(dayMax('dexi', 8), 224);
  assert.equal(dayMax('ibu', 20), 500, '30kg 미만은 500mg'); assert.equal(dayMax('dexi', 20), 300, '30kg 이하는 300mg');
  assert.equal(dayMax('acet', null), null); assert.equal(doseRange('acet', null), null);
});
test('정한 총량은 줄일 수만 있다', () => {
  assert.equal(dayMax('acet', 8, 400), 400); assert.equal(dayMax('acet', 8, 9000), 600); assert.equal(dayMax('acet', null, 400), 400);
});
test('같은 약과 다른 계열의 간격', () => {
  assert.equal(check([d('acet', 0, 100)], [d('acet', -4, 100)], who).length, 0);
  assert.match(check([d('acet', 0, 100)], [d('acet', -3.9, 100)], who)[0], /4시간/);
  assert.match(check([d('ibu', 0, 60)], [d('dexi', -5, 50)], who)[0], /같은 계열.*6시간/);
  assert.match(check([d('ibu', 0, 60)], [d('acet', -3, 100)], who)[0], /4시간/);
  assert.match(check([d('dexi', 0, 50)], [d('dexi', -5, 50)], who)[0], /6시간/);
  assert.equal(check([d('dexi', 0, 50)], [d('dexi', -6, 50)], who).length, 0);
  assert.equal(check([d('ibu', 0, 60)], [d('acet', -4, 100)], who).length, 0);
  assert.match(check([d('acet', 0, 100), d('ibu', 0, 60)], [], who)[0], /같은 시각/);
});
test('24시간 총량과 횟수', () => {
  const five = [-20, -16, -12, -8, -4].map((h) => d('acet', h, 100));
  assert.match(check([d('acet', 0, 80)], five, who).join(), /5번까지예요. 이번까지 6번/);
  const big = [-15, -10, -5].map((h) => d('acet', h, 170));
  assert.match(check([d('acet', 0, 100)], big, who).join(), /총량을 넘어요/);
  assert.equal(check([d('acet', 0, 90)], big, who).length, 0, '정확히 총량까지는 괜찮다');
  assert.match(check([d('acet', 0, 80)], [d('acet', -5, 100)], { ...who, own: { acet: 150 } }).join(), /총량을 넘어요/);
  assert.equal(check([d('acet', 0, 100)], [d('acet', -24, 600)], who).length, 0, '24시간이 지난 약은 빠진다');
});
test('이부프로펜과 덱시부프로펜은 합쳐서 센다', () => {
  assert.match(check([d('ibu', 0, 80)], [d('dexi', -7, 224)], who).join(), /이부프로펜 계열이 24시간 총량/);
  assert.match(check([d('ibu', 0, 40)], [d('dexi', -19, 40), d('ibu', -13, 40), d('dexi', -7, 40), d('ibu', -22, 40)], who).join(), /4번까지예요/);
});
test('나중에 적은 지난 기록도 뒤의 약과 함께 본다', () => {
  assert.match(check([d('acet', -10, 200)], [d('acet', -5, 300), d('acet', 0, 200)], who).join(), /총량을 넘어요/);
  assert.match(check([d('acet', -2, 100)], [d('acet', 0, 100)], who).join(), /4시간/);
});
test('나이와 1회량 경고', () => {
  assert.match(check([d('ibu', 0, 40)], [], { kg: 6, months: 5 })[0], /6개월부터/);
  assert.match(check([d('acet', 0, 200)], [], who)[0], /권장량보다 많아요/);
  assert.equal(check([d('acet', 0, 100)], [], { kg: null, months: 8 }).length, 0);
});
test('다음에 먹일 수 있는 시각', () => {
  assert.equal(status('acet', [], T, 8).next.acet, T);
  assert.equal(status('acet', [d('acet', -1, 100)], T, 8).next.acet, T + 3 * HOUR);
  assert.equal(status('nsaid', [d('acet', -1, 100)], T, 8).next.ibu, T + 3 * HOUR);
  assert.equal(status('acet', [d('dexi', -1, 50)], T, 8).next.acet, T + 3 * HOUR);
  assert.equal(status('nsaid', [d('dexi', -1, 50)], T, 8).next.dexi, T + 5 * HOUR);
  assert.equal(status('nsaid', [d('ibu', -1, 60)], T, 8).next.dexi, T + 5 * HOUR);
  const five = [-20, -16, -12, -8, -4].map((h) => d('acet', h, 100)), s = status('acet', five, T, 8);
  assert.deepEqual([s.count, s.next.acet], [5, T + 4 * HOUR]);
  assert.equal(status('acet', [d('acet', -10, 300), d('acet', -5, 300)], T, 8).next.acet, T + 14 * HOUR, '총량이 찼으면 첫 약이 빠질 때까지');
  assert.equal(status('acet', [d('acet', -1, 100)], T, null).used, null);
});

test('오류 안내에는 종류만 나오고 원문은 나오지 않는다', () => {
  const e = (message, code) => errorKind(Object.assign(new Error(message), { code }));
  assert.equal(e('password authentication failed for user "postgres.abc"', '28P01'), 'auth 28P01');
  assert.equal(e('getaddrinfo ENOTFOUND db.secret.example', 'ENOTFOUND'), 'ENOTFOUND');
  assert.equal(e('secret text', 'bad code!'), 'unknown');
});
test('연결 대상 안내에 비밀번호와 전체 주소가 나오지 않는다', () => {
  const ref = 'abcdefghijklmnopqrst', out = targets({ POSTGRES_URL: `postgres://postgres.${ref}:s3cret@aws-0.pooler.supabase.com:6543/postgres`, X_POSTGRES_URL_NON_POOLING: `postgres://postgres:s3cret@db.${ref}.supabase.co:5432/postgres`, DATABASE_URL: 'nonsense', POSTGRES_PASSWORD: 's3cret' });
  assert.deepEqual(out, ['POSTGRES_URL=abcd', 'X_POSTGRES_URL_NON_POOLING=abcd', 'DATABASE_URL=?']);
});
test('손으로 넣은 연결 주소를 다듬는다', () => {
  const host = 'aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres', make = (p) => `postgresql://postgres.abc:${p}@${host}`;
  const pass = (s) => { const u = new URL(tidy(s)); assert.equal(u.host + u.pathname, host); return decodeURIComponent(u.password); };
  for (const p of ['abc123', 'a!b#c?d/e', 'a@b:c%d', '100%', 'x^y&z=+ w', '한글!']) { assert.equal(pass(make(p)), p, p); assert.equal(pass(make(encodeURIComponent(p))), p, `바꿔 적은 ${p}`); }
  for (const s of [` ${make('abc#1')}\n`, `"${make('abc#1')}"`, make('[abc#1]'), `POSTGRES_URL=${make('abc#1')}`, `psql '${make('abc#1')}'`]) assert.equal(pass(s), 'abc#1', s);
  const plain = 'postgres://postgres@127.0.0.1:5432/db'; assert.equal(tidy(plain), plain);
  assert.equal(shape('https://abc.supabase.co'), 'no-postgresql:// no-@ no-pooler no-port/db');
});
