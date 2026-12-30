import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stash } from '../src/stash.js';
import { summarize, tips, ageMonths, isNap, report, bedtimes, clockOf, DAY } from '../public/stats.js';
import { interpret, growthDays, stage } from '../public/growth.js';
const info = { ageAt: () => 100, sickAt: () => false };
const H = 3600e3, d0 = new Date(2026, 10, 1).getTime();
const days = [0, 1, 2].map((i) => [d0 + i * DAY, d0 + (i + 1) * DAY]);
const feed = (t, amount, subtype = 'formula') => ({ type: 'feed', subtype, amount, start_at: t });

test('자정을 넘긴 잠은 날짜별로 나뉜다', () => {
  const s = summarize([{ type: 'sleep', start_at: d0 + 22 * H, end_at: d0 + 30.5 * H }], days, d0 + 3 * DAY);
  assert.deepEqual(s.rows.map((r) => r.slept / H), [2, 6.5, 0]);
  assert.equal(s.slept, 4.25 * H, '기록 없는 날은 평균에서 뺀다');
  assert.equal(s.hours[6].sleep, 0.25);
  assert.equal(s.hours[23].sleep, 0.5);
});
test('수유 평균과 간격', () => {
  const s = summarize([feed(d0 + 6 * H, 100), feed(d0 + 9 * H, 140), feed(d0 + DAY + 6 * H, 120)], days, d0 + 3 * DAY);
  assert.equal(s.ml, 180); assert.equal(s.feeds, 1.5); assert.equal(s.gap, 3 * H); assert.equal(s.hours[6].feed, 2);
  assert.equal(summarize([], days, d0).slept, null);
});
test('낮잠과 밤잠', () => {
  assert.equal(isNap(d0 + 13 * H, d0 + 14 * H), true);
  assert.equal(isNap(d0 + 20 * H, d0 + 30 * H), false);
  assert.equal(isNap(d0 + 18.5 * H, d0 + 30 * H), false, '저녁에 시작해도 긴 잠은 밤잠');
  assert.equal(isNap(d0 + 5 * H, d0 + 9 * H), false, '새벽에 다시 잔 잠은 밤잠');
  const s = summarize([{ type: 'sleep', start_at: d0 + 13 * H, end_at: d0 + 15 * H }, { type: 'sleep', start_at: d0 + 21 * H, end_at: d0 + 31 * H }], days.slice(0, 1), d0 + 3 * DAY);
  assert.deepEqual([s.nap / H, s.night / H, s.hours[13].nap, s.hours[22].nap], [2, 3, 1, 0]);
});
test('이유식 g은 ml에 더하지 않는다', () => {
  const s = summarize([{ type: 'feed', subtype: 'formula', start_at: d0 + 8 * H, amount: 120 }, { type: 'feed', subtype: 'solid', start_at: d0 + 12 * H, amount: 60 }], days.slice(0, 1), d0 + 3 * DAY);
  assert.deepEqual([s.ml, s.solidG, s.rows[0].ml, s.rows[0].milk], [120, 60, 120, 120]);
});
test('개월수', () => {
  assert.equal(ageMonths('2026-07-10', '2026-12-09'), 4);
  assert.equal(ageMonths('2026-07-10', '2026-12-10'), 5);
});
test('Tip', () => {
  const s = { sleptDays: 7, slept: 13 * H, fedDays: 7, breast: false, unmeasured: false, milk: 900, diaperDays: 7, wet: 6.5 };
  const st = (months, weight, o, days = months * 30 + 10) => tips({ months, weight, days }, { ...s, ...o }).map((t) => t.state);
  assert.deepEqual(st(5, 6, {}), ['ok', 'ok', 'ok']);
  assert.deepEqual(st(5, 6, { slept: 10 * H, milk: 600, wet: 4 }), ['low', 'low', 'low']);
  assert.deepEqual(st(5, 6, { milk: 1000 }), ['ok', 'high', 'ok']);
  assert.deepEqual(st(2, null, {}), ['info', 'weight', 'ok'], '4개월 전 수면은 판정하지 않는다');
  assert.deepEqual(st(1, 4, { breast: true, milkFeeds: 9 }), ['info', 'ok', 'ok'], '모유는 횟수로 본다');
  assert.deepEqual(st(1, 4, { breast: true, milkFeeds: 6 }), ['info', 'low', 'ok']);
  assert.deepEqual(st(1, 4, { breast: true, bottle: true, milkFeeds: 6, formulaMl: 200 }), ['info', 'info', 'ok'], '혼합은 양을 판정하지 않는다');
  assert.deepEqual(st(5, 6, { sleptDays: 2, fedDays: 2, diaperDays: 2 }), ['info', 'info', 'info']);
  assert.deepEqual(st(0, 3, { wet: 3 }, 3), ['info', 'ok', 'info'].map((x, i) => (i === 1 ? 'high' : x)), '첫 주 기저귀는 판정하지 않는다');
  assert.deepEqual(st(13, 9, { wet: 4 }), ['ok', 'info', 'info']);
});
test('모유, 분유, 유축을 따로 센다', () => {
  const s = summarize([feed(d0 + H, null, 'breast_l'), feed(d0 + 4 * H, 100), feed(d0 + 7 * H, 60, 'pumped'), { type: 'pump', subtype: 'pump', amount: 80, start_at: d0 + 8 * H },
    { type: 'diaper', subtype: 'poo', start_at: d0 }, { type: 'diaper', subtype: 'both', start_at: d0 }], days.slice(0, 1), d0 + DAY);
  assert.deepEqual([s.pumps, s.nursed, s.formula, s.formulaMl, s.bottleMl, s.pumpMl, s.feeds, s.wet, s.diapers], [1, 1, 1, 100, 60, 80, 3, 1, 2]);
});

test('보관 모유는 넣고, 먹이고, 옮기고, 버린 만큼 남는다', () => {
  const D = 864e5, H1 = 36e5, row = (id, type, subtype, start_at, amount, detail) => ({ id, type, subtype, start_at, amount, detail: detail ? JSON.stringify(detail) : null });
  const left = (rows) => stash(rows).map((b) => [b.id, b.place, b.ml, b.thawed]);
  const a = row('a', 'pump', 'pump', 0, 100), b = row('b', 'pump', 'pump', H1, 80, { store: 'freezer' }), c = row('c', 'pump', 'pump', 2 * H1, 50, { store: 'none' }), d = row('d', 'pump', 'pump', 3 * H1, 60);
  assert.deepEqual(left([a, b, c, d]), [['a', 'fridge', 100, false], ['d', 'fridge', 60, false], ['b', 'freezer', 80, false]], '바로 먹인 것은 빼고, 먼저 끝나는 것부터');
  assert.deepEqual(stash([a, b]).map((x) => x.until), [4 * D, H1 + 180 * D]);
  const fed = (n, det, t = 4 * H1) => row('f', 'feed', 'pumped', t, n, det);
  assert.deepEqual(left([fed(120), d, a, b]), [['d', 'fridge', 40, false], ['b', 'freezer', 80, false]], '적은 순서와 상관없이 오래된 냉장부터');
  assert.deepEqual(left([a, b, fed(170)]), [['b', 'freezer', 10, false]]);
  assert.deepEqual(left([a, b, fed(999)]), [], '모자라도 음수가 되지 않는다');
  assert.deepEqual(left([a, b, fed(30, { from: 'freezer' }), row('g', 'feed', 'pumped', 5 * H1, 50, { from: 'none' }), row('h', 'feed', 'formula', 5 * H1, 50), fed(null)]), [['a', 'fridge', 100, false], ['b', 'freezer', 50, false]]);
  assert.deepEqual(left([a, d, fed(20, null, 4 * D + H1)]), [['a', 'fridge', 100, false], ['d', 'fridge', 40, false]], '기한 지난 것보다 안 지난 것을 먼저 뺀다');
  assert.deepEqual(left([a, d, fed(20, { from: 'fridge', batch: 'd' })]), [['a', 'fridge', 100, false], ['d', 'fridge', 40, false]]);
  const mv = (n, place, batch, t) => row('m' + t, 'stash', 'move', t, n, { place, batch });
  const frozen = stash([a, mv(60, 'fridge', 'a', 5 * H1)]);
  assert.deepEqual(frozen.map((x) => [x.place, x.ml, x.until]), [['fridge', 40, 4 * D], ['freezer', 60, 180 * D]]);
  const thawed = stash([b, mv(50, 'freezer', 'b', D), mv(50, 'fridge', 'b', D + H1)]);
  assert.deepEqual(thawed.map((x) => [x.place, x.ml, x.until, x.thawed]), [['fridge', 50, 2 * D, true], ['freezer', 30, H1 + 180 * D, false]], '녹인 것은 24시간, 다시 얼리지 않는다');
  assert.deepEqual(left([a, d, row('x', 'stash', 'discard', D, 999, { place: 'fridge', batch: 'a' })]), [['d', 'fridge', 60, false]], '고른 모유만 버린다');
});

test('리포트는 보통과 다른 날과 변화를 찾는다', () => {
  const week = (start, feeds, bedOf = () => 20.5) => {
    const ds = Array.from({ length: 7 }, (_, i) => [start + i * DAY, start + (i + 1) * DAY]);
    const ev = ds.flatMap(([a], i) => [...Array.from({ length: typeof feeds === 'number' ? feeds : feeds[i] }, (_, k) => feed(a + (6 + k * 2) * H, 120)), { type: 'sleep', start_at: a + bedOf(i) * H, end_at: a + 30 * H }]);
    return { ...summarize(ev, ds, start + 9 * DAY), beds: bedtimes(ev, ds, start + 9 * DAY) };
  };
  const prev = week(d0, 7), same = report(week(d0 + 7 * DAY, 7), prev, info);
  assert.deepEqual([same.ready, same.off.length, same.changes.length], [true, 1, 0]); // 첫날은 전날 밤잠이 범위 밖이라 짧다
  const r = report(week(d0 + 7 * DAY, [6, 6, 6, 3, 6, 6, 6], (i) => (i === 5 ? 22.5 : 20.5)), prev, info);
  assert.ok(r.off.some((d) => d.from === d0 + 10 * DAY && d.notes.some((n) => n.text.startsWith('수유 3번'))));
  assert.ok(r.off.some((d) => d.from === d0 + 12 * DAY && d.notes.some((n) => n.text === '밤잠 시작 오후 10시 30분 (보통 오후 8시 30분)')));
  assert.ok(r.changes.some((c) => c.emoji === 'feed' && c.text.endsWith('줄었어요')));
  assert.equal(report({ ...summarize([], days, d0), beds: [null, null, null] }, prev, info).ready, false);
  assert.equal(clockOf(24.5 * H), '오전 12시 30분');
});

test('주수에 맞는 성장 변화만 성장으로 본다', () => {
  const lv = (kind, dir, days, o = {}) => interpret(kind, dir, { days, ...o })?.level ?? null;
  assert.equal(lv('feed', 1, 20), 'growth', '2~3주 급성장기');
  assert.equal(lv('gap', -1, 45), 'growth', '간격이 짧아짐 = 더 자주 먹음');
  assert.equal(lv('feed', 1, 65), 'watch', '급성장기가 아님');
  assert.equal(lv('feed', -1, 100), 'growth', '밤 수유가 줄어드는 시기');
  assert.equal(lv('feed', -1, 100, { lessMilk: true }), 'watch', '양까지 줄면 성장으로 보지 않음');
  assert.equal(lv('feed', -1, 20), 'check', '신생아가 덜 먹는 건 확인');
  assert.equal(lv('ml', -1, 250, { solids: true }), 'growth');
  assert.equal(lv('ml', -1, 250), 'watch');
  assert.equal(lv('night', -1, 125), 'growth');
  assert.equal(lv('night', -1, 250), 'watch');
  assert.equal(lv('nap', -1, 420), 'growth');
});
test('위험 신호는 성장 시기와 겹쳐도 넘기지 않는다', () => {
  const lv = (kind, dir, days, o) => interpret(kind, dir, { days, ...o }).level;
  assert.equal(lv('wet', -1, 180, { wetLow: true }), 'check');
  assert.equal(lv('feed', -1, 100, { wetLow: true }), 'check');
  assert.equal(lv('ml', -1, 250, { solids: true, wetLow: true }), 'check');
  assert.equal(lv('sleep', 1, 100, { lessFood: true, moreSleep: true }), 'check');
  assert.equal(lv('feed', 1, 20, { sick: true }), 'watch');
  assert.equal(lv('feed', -1, 100, { sick: true }), 'watch');
  for (let d = 0; d < 365; d++) for (const k of ['feed', 'ml', 'wet']) assert.equal(lv(k, -1, d, { wetLow: true, solids: true }), 'check');
});
test('이른둥이는 교정 나이로 본다', () => {
  assert.equal(growthDays(100, 42), 58);
  assert.equal(growthDays(100, 14), 100);
  assert.equal(growthDays(800, 42), 800);
  for (let d = 0; d < 900; d += 5) assert.ok(stage(d).length);
});
