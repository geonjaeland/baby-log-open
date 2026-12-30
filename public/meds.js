// 해열제 계산. 화면과 서버가 함께 쓰고, test/meds.test.mjs로 검사한다.
// 근거(식약처 허가사항): 어린이타이레놀현탁액 10~15mg/kg, 4~6시간, 하루 5회·75mg/kg까지.
//   맥시부펜시럽 5~7mg/kg, 4~6시간, 하루 4회·28mg/kg까지, 30kg 이하는 300mg까지. 이부프로펜 시럽 30kg 미만은 하루 500mg까지.
// 이부프로펜 5~10mg/kg, 6~8시간, 하루 4회·40mg/kg은 널리 쓰이는 안내를 따랐다.
// 안내가 엇갈리는 간격은 긴 쪽으로 잡았다: 덱시부프로펜 6시간(허가사항은 4~6시간), 다른 계열끼리 4시간(2시간이라는 안내도 있음).
export const HOUR = 3600e3;
export const DRUGS = {
  acet: { name: '아세트아미노펜', brands: '타이레놀, 세토펜, 챔프', family: 'acet', conc: 32, lo: 10, hi: 15, one: 640, gap: 4, times: 5, day: 75, cap: () => 3200, months: 4 },
  ibu: { name: '이부프로펜', brands: '부루펜, 챔프이부펜', family: 'nsaid', conc: 20, lo: 5, hi: 10, one: 400, gap: 6, times: 4, day: 40, cap: (kg) => (kg < 30 ? 500 : 1200), months: 6 },
  dexi: { name: '덱시부프로펜', brands: '맥시부펜', family: 'nsaid', conc: 12, lo: 5, hi: 7, one: 300, gap: 6, times: 4, day: 28, cap: (kg) => (kg <= 30 ? 300 : 1200), months: 6 },
};
export const FAMILY = { acet: { name: '아세트아미노펜', drugs: ['acet'], times: 5 }, nsaid: { name: '이부프로펜 계열', drugs: ['ibu', 'dexi'], times: 4 } };
const CROSS = 4; // 다른 계열 사이에 띄우는 시간

// 1회 권장량(mg). 몸무게를 모르면 null
export const doseRange = (drug, kg) => (kg ? [Math.min(DRUGS[drug].lo * kg, DRUGS[drug].one), Math.min(DRUGS[drug].hi * kg, DRUGS[drug].one)] : null);
// 하루 최대량(mg). 가족이 정한 양은 더 적을 때만 따른다.
export function dayMax(drug, kg, own) {
  const auto = kg ? Math.min(DRUGS[drug].day * kg, DRUGS[drug].cap(kg)) : null;
  return auto && own ? Math.min(auto, own) : auto || own || null;
}
export function gapHours(a, b) {
  if (DRUGS[a].family !== DRUGS[b].family) return CROSS;
  return Math.max(DRUGS[a].gap, DRUGS[b].gap);
}
const within = (doses, family, end) => doses.filter((d) => DRUGS[d.drug].family === family && d.at > end - 24 * HOUR && d.at <= end);
// 같은 계열은 약마다 최대량이 달라서, 각자 하루치의 몇 %를 썼는지로 더한다.
function share(list, kg, own) {
  let sum = 0;
  for (const d of list) { const max = dayMax(d.drug, kg, own[d.drug]); if (!max) return null; sum += d.mg / max; }
  return sum;
}
// 지금까지 24시간의 상태와, 다음에 먹일 수 있는 가장 이른 시각
export function status(family, doses, now, kg, own = {}) {
  const list = within(doses, family, now), { drugs, times } = FAMILY[family], used = share(list, kg, own);
  const past = doses.filter((d) => d.at <= now).sort((a, b) => b.at - a.at);
  const next = Object.fromEntries(drugs.map((drug) => {
    let t = now;
    for (const d of past) t = Math.max(t, d.at + gapHours(d.drug, drug) * HOUR);
    // 횟수나 총량이 찼으면 앞서 먹은 약이 24시간을 넘길 때까지 기다린다.
    const max = dayMax(drug, kg, own[drug]), low = max && kg ? doseRange(drug, kg)[0] / max : 0;
    for (const d of [...list].sort((a, b) => a.at - b.at)) {
      const rest = within(doses, family, t), s = share(rest, kg, own);
      if (rest.length < times && (s === null || s + low <= 1.001)) break;
      t = Math.max(t, d.at + 24 * HOUR);
    }
    return [drug, t];
  }));
  return { list, count: list.length, times, used, next };
}
// 새로 적는 약이 괜찮은지 본다. 경고 글의 목록을 돌려준다.
export function check(fresh, others, { kg, months, own = {} }) {
  const all = [...others, ...fresh], out = [];
  const hours = (ms) => { const m = Math.round(ms / 60e3); return m < 1 ? '같은 시각' : `${m >= 60 ? `${Math.floor(m / 60)}시간` : ''}${m >= 60 && m % 60 ? ' ' : ''}${m % 60 ? `${m % 60}분` : ''} 차이`; };
  fresh.forEach((d, i) => {
    const drug = DRUGS[d.drug], range = doseRange(d.drug, kg);
    if (months < drug.months) out.push(`${drug.name}은 보통 ${drug.months}개월부터 먹여요. 먹이기 전에 소아과에 물어보세요.`);
    if (range && d.mg > range[1] * 1.02) out.push(`${drug.name} 한 번 양이 권장량보다 많아요.`);
    for (const o of [...others, ...fresh.slice(0, i)]) {
      const need = gapHours(o.drug, d.drug), diff = Math.abs(d.at - o.at);
      if (diff < need * HOUR) out.push(DRUGS[o.drug].family === drug.family
        ? `${o.drug === d.drug ? `${drug.name}은` : `${DRUGS[o.drug].name}과 ${drug.name}은 같은 계열이라`} ${need}시간은 띄워야 해요 (${hours(diff)}).`
        : `다른 계열 해열제도 ${need}시간은 띄우는 게 좋아요 (${DRUGS[o.drug].name}, ${hours(diff)}).`);
    }
  });
  for (const [key, f] of Object.entries(FAMILY)) {
    const mine = fresh.filter((d) => DRUGS[d.drug].family === key);
    if (!mine.length) continue;
    // 지난 기록을 나중에 적을 수도 있어서, 이 약이 들어가는 모든 24시간을 본다.
    const ends = all.filter((d) => DRUGS[d.drug].family === key && mine.some((m) => d.at >= m.at && d.at < m.at + 24 * HOUR)).map((d) => within(all, key, d.at));
    if (ends.some((l) => l.length > f.times)) out.push(`${f.name}은 24시간에 ${f.times}번까지예요. 이번까지 ${Math.max(...ends.map((l) => l.length))}번이에요.`);
    if (ends.some((l) => share(l, kg, own) > 1.001)) out.push(`${f.name}이 24시간 총량을 넘어요.`);
  }
  return [...new Set(out)];
}
export const mlOf = (mg, conc) => Math.floor(mg / conc * 10 + 1e-6) / 10;
