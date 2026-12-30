import { interpret } from './growth.js';

// 기록을 하루 단위와 시간대별로 모으는 계산. 화면과 분리해서 테스트한다.
export const DAY = 86400e3;
const HOUR = 3600e3;

// 잔 시간의 한가운데가 오전 8시~오후 7시면 낮잠, 아니면 밤잠으로 본다.
export function isNap(start, end) {
  const mid = new Date((start + end) / 2), h = mid.getHours();
  return h >= 8 && h < 19;
}

// days: 각 날의 [시작, 끝] 시각
export function summarize(events, days, now) {
  const rows = days.map(([from, to]) => {
    const inDay = (e) => e.start_at >= from && e.start_at < to;
    const feeds = events.filter((e) => e.type === 'feed' && inDay(e));
    const diapers = events.filter((e) => e.type === 'diaper' && inDay(e));
    const sleeps = events.filter((e) => e.type === 'sleep')
      .map((e) => [Math.max(e.start_at, from), Math.min(e.end_at ?? now, to), isNap(e.start_at, e.end_at ?? now)]).filter(([a, b]) => b > a);
    return {
      from, feeds, diapers, sleeps, ml: feeds.filter((e) => e.subtype !== 'solid').reduce((a, e) => a + (e.amount || 0), 0),
      solidG: feeds.filter((e) => e.subtype === 'solid').reduce((a, e) => a + (e.amount || 0), 0),
      slept: sleeps.reduce((a, [s, e]) => a + e - s, 0),
      nap: sleeps.reduce((a, [s, e, nap]) => a + (nap ? e - s : 0), 0),
      nursed: feeds.filter((e) => e.subtype.startsWith('breast')).length,
      formula: feeds.filter((e) => e.subtype === 'formula').length,
      formulaMl: feeds.filter((e) => e.subtype === 'formula').reduce((a, e) => a + (e.amount || 0), 0),
      bottleMl: feeds.filter((e) => e.subtype === 'pumped').reduce((a, e) => a + (e.amount || 0), 0),
      solids: feeds.some((e) => e.subtype === 'solid'),
      milkFeeds: feeds.filter((e) => e.subtype !== 'solid').length,
      pumpMl: events.filter((e) => e.type === 'pump' && inDay(e)).reduce((a, e) => a + (e.amount || 0), 0),
      pumps: events.filter((e) => e.type === 'pump' && inDay(e)).length,
      wet: diapers.filter((e) => e.subtype !== 'poo').length,
      unmeasured: feeds.some((e) => (e.subtype === 'formula' || e.subtype === 'pumped') && !e.amount),
      milk: feeds.filter((e) => e.subtype === 'formula' || e.subtype === 'pumped').reduce((a, e) => a + (e.amount || 0), 0),
    };
  });
  const mean = (list, f) => (list.length ? list.reduce((a, r) => a + f(r), 0) / list.length : null);
  const fed = rows.filter((r) => r.feeds.length), slept = rows.filter((r) => r.slept), wet = rows.filter((r) => r.diapers.length);
  const times = rows.flatMap((r) => r.feeds.map((e) => e.start_at)).sort((a, b) => a - b);
  // 12시간이 넘는 간격은 기록을 빠뜨린 것으로 보고 뺀다.
  const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g < 12 * HOUR);
  const sleepIn = (h, napOnly) => mean(slept, (r) => {
      const a = r.from + h * HOUR;
      return r.sleeps.filter(([, , nap]) => nap || !napOnly).reduce((t, [s, e]) => t + Math.max(0, Math.min(e, a + HOUR) - Math.max(s, a)), 0) / HOUR;
    }) || 0;
  const hours = Array.from({ length: 24 }, (_, h) => ({
    sleep: sleepIn(h, false), nap: sleepIn(h, true),
    feed: fed.filter((r) => r.feeds.some((e) => new Date(e.start_at).getHours() === h)).length,
    diaper: wet.filter((r) => r.diapers.some((e) => new Date(e.start_at).getHours() === h)).length,
  }));
  return {
    rows, hours, fedDays: fed.length, sleptDays: slept.length, diaperDays: wet.length,
    feeds: mean(fed, (r) => r.feeds.length), ml: mean(fed.filter((r) => r.ml), (r) => r.ml), solidG: mean(fed.filter((r) => r.solidG), (r) => r.solidG),
    gap: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    slept: mean(slept, (r) => r.slept), nap: mean(slept, (r) => r.nap), night: mean(slept, (r) => r.slept - r.nap), diapers: mean(wet, (r) => r.diapers.length),
    breast: fed.some((r) => r.nursed), bottle: fed.some((r) => r.formula),
    nursed: fed.some((r) => r.nursed) ? mean(fed, (r) => r.nursed) : null,
    formula: fed.some((r) => r.formula) ? mean(fed, (r) => r.formula) : null,
    formulaMl: fed.some((r) => r.formulaMl) ? mean(fed, (r) => r.formulaMl) : null,
    bottleMl: fed.some((r) => r.bottleMl) ? mean(fed, (r) => r.bottleMl) : null,
    pumpMl: mean(rows.filter((r) => r.pumpMl), (r) => r.pumpMl), pumps: mean(rows.filter((r) => r.pumps), (r) => r.pumps),
    milkFeeds: mean(fed, (r) => r.milkFeeds), wet: mean(wet, (r) => r.wet),
    unmeasured: fed.some((r) => r.unmeasured), milk: mean(fed, (r) => r.milk),
  };
}

export function ageMonths(birth, today) {
  const [y, m, d] = birth.split('-').map(Number), [Y, M, D] = today.split('-').map(Number);
  return (Y - y) * 12 + M - m - (D < d ? 1 : 0);
}

/* 근거
   수면: 미국수면의학회(AASM) 2016 합의문. 4개월 미만은 권장 시간을 정하지 않음.
   분유: 미국소아과학회(AAP) healthychildren.org. 하루 평균 체중 1파운드당 2.5온스(약 160ml/kg), 보통 32온스(약 960ml) 이하.
   모유: 미국 CDC. 첫 몇 달은 하루 8~12번. 그 뒤로는 정해진 횟수가 없음.
   기저귀: AAP. 생후 5~7일부터 소변 기저귀 하루 6번 이상.
   돌 이후 우유: AAP 하루 16~24온스(약 480~720ml). */
const SLEEP = [[4, 12, 12, 16], [12, 36, 11, 14], [36, 72, 10, 13]];
const MIN_DAYS = 3;
const hrs = (ms) => (ms / HOUR).toFixed(1).replace('.0', '');

export function tips({ months, days, weight }, s) {
  const out = [];
  const range = SLEEP.find(([a, b]) => months >= a && months < b);
  const mine = s.sleptDays >= MIN_DAYS ? hrs(s.slept) : null;
  if (months < 4) {
    out.push({ kind: 'sleep', state: 'info', title: mine ? `하루 평균 ${mine}시간 자요` : '수면 기록을 모으는 중이에요',
      body: '4개월 전에는 아기마다 차이가 커서 공식 권장 시간이 없어요. 숫자보다 깨어 있을 때 잘 먹고 잘 노는지를 봐 주세요.' });
  } else if (range) {
    const [, , lo, hi] = range, body = `이 시기 권장은 낮잠을 합쳐 하루 ${lo}~${hi}시간이에요.`;
    if (!mine) out.push({ kind: 'sleep', state: 'info', title: '수면 기록을 모으는 중이에요', body: `${body} 3일 이상 기록하면 비교해 드려요.` });
    else {
      const h = s.slept / HOUR, state = h < lo ? 'low' : h > hi ? 'high' : 'ok';
      out.push({ kind: 'sleep', state, title: `하루 평균 ${mine}시간, ${{ low: '권장보다 적어요', high: '권장보다 많아요', ok: '권장 범위예요' }[state]}`, body: state === 'ok' ? body : `${body} 빠뜨린 기록이 없는지 먼저 확인해 보세요.` });
    }
  }
  const ml = s.fedDays >= MIN_DAYS && !s.breast && !s.unmeasured && s.milk ? Math.round(s.milk / 10) * 10 : null;
  const avg = ml ? `하루 평균 ${ml}ml` : null;
  if (months >= 12) {
    out.push({ kind: 'feed', state: 'info', title: '이제 밥이 중심이에요', body: '돌 이후 우유는 하루 480~720ml 정도를 권장해요. 너무 많이 마시면 밥을 덜 먹을 수 있어요.' });
  } else if (s.breast) {
    const n = Math.round(s.milkFeeds * 10) / 10, enough = '먹은 양은 잴 수 없으니 체중이 꾸준히 느는지, 소변 기저귀가 충분한지로 확인해 주세요.';
    if (s.fedDays < MIN_DAYS) out.push({ kind: 'feed', state: 'info', title: '수유 기록을 모으는 중이에요', body: `3일 이상 기록하면 알려 드려요. ${enough}` });
    else if (s.bottle) out.push({ kind: 'feed', state: 'info', title: `혼합수유, 하루 평균 ${n}번 먹어요`, body: `그중 분유는 ${Math.round(s.formulaMl || 0)}ml예요. 직접 먹인 모유량을 몰라서 분유량만으로는 판단하지 않아요. ${enough}` });
    else if (months < 3) out.push({ kind: 'feed', state: n >= 8 ? 'ok' : 'low', title: `모유, 하루 평균 ${n}번 ${n >= 8 ? '잘 먹고 있어요' : '먹어요. 적은 편이에요'}`, body: `첫 몇 달은 하루 8~12번이 보통이에요. ${enough}` });
    else out.push({ kind: 'feed', state: 'info', title: `모유, 하루 평균 ${n}번 먹어요`, body: `이 시기에는 정해진 횟수가 없고, 크면서 줄기도 해요. ${enough}` });
  } else if (ml > 960) {
    out.push({ kind: 'feed', state: 'high', title: `${avg}, 많은 편이에요`, body: '분유는 보통 하루 960ml를 넘기지 않아요. 계속 더 먹고 싶어 하면 소아과에 물어보세요.' });
  } else if (months >= 6) {
    out.push({ kind: 'feed', state: ml ? 'ok' : 'info', title: ml ? `${avg}, 960ml 이하예요` : '분유는 하루 960ml까지가 보통이에요', body: '이유식이 늘면서 분유량은 자연스럽게 줄어요. 그래서 적은지는 따로 판단하지 않아요.' });
  } else if (!weight) {
    out.push({ kind: 'feed', state: 'weight', title: '체중을 넣으면 분유량을 비교해 드려요', body: '이 시기 분유량은 개월수보다 체중에 따라 달라져요.' });
  } else {
    const goal = Math.min(960, Math.round((weight * 160) / 10) * 10), body = `${weight}kg이면 하루 평균 ${goal}ml 정도예요. 아기마다, 날마다 달라요.`;
    if (!ml) out.push({ kind: 'feed', state: 'info', title: s.unmeasured ? '양이 빠진 분유 기록이 있어요' : '수유량을 모으는 중이에요', body: `${body} 양까지 3일 이상 기록하면 비교해 드려요.` });
    else {
      const state = ml < goal * 0.8 ? 'low' : ml > goal * 1.2 ? 'high' : 'ok';
      out.push({ kind: 'feed', state, title: `${avg}, ${{ low: '평균보다 적어요', high: '평균보다 많아요', ok: '평균과 비슷해요' }[state]}`, body });
    }
  }
  const wetDays = s.diaperDays >= MIN_DAYS, w = wetDays ? Math.round(s.wet * 10) / 10 : null;
  const base = '생후 1주가 지나면 소변 기저귀가 하루 6번 이상이면 충분해요.';
  if (days < 7) out.push({ kind: 'diaper', state: 'info', title: '첫 주에는 기저귀가 하루하루 늘어요', body: '생후 5~7일쯤이면 소변 기저귀가 하루 6번 이상이 돼요. 늘지 않으면 병원에 물어보세요.' });
  else if (months >= 12) out.push({ kind: 'diaper', state: 'info', title: w ? `소변 기저귀 하루 평균 ${w}번` : '돌이 지나면 기저귀 횟수가 줄어요', body: '돌 이후에는 정해진 기준 횟수가 없어요. 평소보다 갑자기 줄었는지를 봐 주세요.' });
  else if (!wetDays) out.push({ kind: 'diaper', state: 'info', title: '기저귀 기록을 모으는 중이에요', body: `${base} 3일 이상 기록하면 비교해 드려요.` });
  else out.push({ kind: 'diaper', state: w >= 6 ? 'ok' : 'low', title: `소변 기저귀 하루 평균 ${w}번, ${w >= 6 ? '충분해요' : '적은 편이에요'}`,
    body: w >= 6 ? `${base} 대변 횟수는 아기마다 차이가 커서 판단하지 않아요.` : `${base} 빠뜨린 기록이 없는데도 적거나, 8시간 넘게 소변을 안 보면 소아과에 연락하세요.` });
  return out;
}

/* ---------- 리포트 ---------- */
const median = (list) => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const minutes = (ms) => { const m = Math.round(ms / 60e3); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
export const MIN_REPORT_DAYS = 5;

// 그날 저녁 6시~다음 날 새벽 3시에 처음 시작한 밤잠. 그날 0시부터 지난 시간으로 돌려준다.
export function bedtimes(events, days, now) {
  return days.map(([from]) => {
    const starts = events.filter((e) => e.type === 'sleep' && e.start_at >= from + 18 * HOUR && e.start_at < from + 27 * HOUR && !isNap(e.start_at, e.end_at ?? now)).map((e) => e.start_at - from);
    return starts.length ? Math.min(...starts) : null;
  });
}
export const clockOf = (ms) => { const m = Math.round(ms / 60e3) % 1440, h = Math.floor(m / 60); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m % 60 ? ` ${m % 60}분` : ''}`; };

// cur, prev: summarize() 결과에 beds(잠든 시각)를 더한 것
// info: ageAt(시각) → 성장 해석에 쓸 나이(일), sickAt(시각) → 아픈 날인지
export function report(cur, prev, { ageAt, sickAt }) {
  const wetLow = cur.diaperDays >= 3 && cur.wet < 6, solids = cur.rows.some((r) => r.solids);
  const measures = [
    { kind: 'feed', name: '수유', of: (r) => r.feeds.length || null, far: (d, m) => d >= 2 && d >= m * 0.25, text: (v) => `${v}번` },
    // 직접 먹인 모유가 섞이면 양이 날마다 달라지는 게 자연스러워서 따지지 않는다.
    { kind: 'ml', name: '수유량', of: (r) => (cur.breast || r.unmeasured ? null : r.milk || null), far: (d, m) => d >= 100 && d >= m * 0.2, text: (v) => `${Math.round(v)}ml` },
    { kind: 'sleep', name: '수면', of: (r) => r.slept || null, far: (d) => d >= 2 * HOUR, text: minutes },
    { kind: 'bed', name: '밤잠 시작', of: (r, i) => cur.beds[i], far: (d) => d >= HOUR, text: clockOf },
  ];
  const days = cur.rows.map((r) => ({ from: r.from, notes: [], recorded: !!(r.feeds.length && r.slept) }));
  for (const m of measures) {
    const values = cur.rows.map(m.of), known = values.filter((v) => v !== null);
    if (known.length < MIN_REPORT_DAYS) continue;
    const usual = median(known);
    values.forEach((v, i) => {
      if (v !== null && m.far(Math.abs(v - usual), usual)) days[i].notes.push({ kind: m.kind, dir: v < usual ? -1 : 1, text: `${m.name} ${m.text(v)} (보통 ${m.text(usual)})` });
    });
  }
  for (const d of days) {
    const is = (kind, dir) => d.notes.some((n) => n.kind === kind && n.dir === dir);
    const row = cur.rows.find((r) => r.from === d.from);
    const ctx = { days: ageAt(d.from), sick: sickAt(d.from), solids, wetLow: row.diapers.length > 0 && row.wet < 6 && wetLow,
      lessFood: is('feed', -1) || is('ml', -1), lessMilk: is('ml', -1), moreSleep: is('sleep', 1) };
    for (const n of d.notes) n.why = interpret(n.kind, n.dir, ctx);
    d.level = ['check', 'watch', 'growth'].find((l) => d.notes.some((n) => n.why?.level === l)) || null;
  }
  const recorded = days.filter((d) => d.recorded).length;
  const changes = [];
  const drop = (a, b, part) => a !== null && b !== null && a < b * (1 - part);
  const at = days[days.length - 1].from;
  const ctx = { days: ageAt(at), sick: days.filter((d) => sickAt(d.from)).length >= days.length * 0.2, wetLow, solids, long: days.length > 10,
    lessFood: drop(cur.feeds, prev.feeds, 0.2) || drop(cur.formulaMl, prev.formulaMl, 0.2), lessMilk: drop(cur.formulaMl, prev.formulaMl, 0.1),
    moreSleep: cur.slept !== null && prev.slept !== null && cur.slept - prev.slept >= 1.5 * HOUR };
  const compare = (emoji, name, a, b, min, text, less = '줄었어요', more = '늘었어요') => {
    if (a === null || b === null || Math.abs(a - b) < min) return;
    changes.push({ emoji, text: `${name} ${text(b)} → ${text(a)}, ${a < b ? less : more}`, why: interpret(emoji === 'formula' ? 'ml' : emoji, a < b ? -1 : 1, ctx) });
  };
  const one = (v) => `${Math.round(v * 10) / 10}번`, ml = (v) => `${Math.round(v)}ml`;
  const enough = prev.fedDays >= MIN_REPORT_DAYS || prev.sleptDays >= MIN_REPORT_DAYS;
  if (cur.fedDays >= MIN_REPORT_DAYS && prev.fedDays >= MIN_REPORT_DAYS) {
    compare('feed', '하루 수유', cur.feeds, prev.feeds, 0.7, one);
    if (cur.formulaMl && prev.formulaMl) compare('formula', '하루 분유량', cur.formulaMl, prev.formulaMl, Math.max(50, prev.formulaMl * 0.1), ml);
    compare('gap', '수유 간격', cur.gap, prev.gap, 20 * 60e3, minutes, '짧아졌어요', '길어졌어요');
  }
  if (cur.sleptDays >= MIN_REPORT_DAYS && prev.sleptDays >= MIN_REPORT_DAYS) {
    compare('night', '밤잠', cur.night, prev.night, 30 * 60e3, minutes);
    compare('nap', '낮잠', cur.nap, prev.nap, 30 * 60e3, minutes);
    const a = cur.beds.filter((x) => x !== null), b = prev.beds.filter((x) => x !== null);
    if (a.length >= MIN_REPORT_DAYS && b.length >= MIN_REPORT_DAYS) compare('bed', '밤잠 시작', median(a), median(b), 20 * 60e3, clockOf, '빨라졌어요', '늦어졌어요');
  }
  if (cur.diaperDays >= MIN_REPORT_DAYS && prev.diaperDays >= MIN_REPORT_DAYS) compare('wet', '소변 기저귀', cur.wet, prev.wet, 1, one);
  return { ready: recorded >= MIN_REPORT_DAYS, enough, recorded, total: days.length, missing: days.length - recorded, off: days.filter((d) => d.notes.length), changes };
}
