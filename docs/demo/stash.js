// 유축해 둔 모유가 얼마나 남았는지 기록만으로 계산한다. 기한은 미국 CDC 기준: 냉장 4일, 냉동 6개월, 녹인 뒤 24시간.
const DAY = 86400e3;
export const KEEP = { fridge: 4 * DAY, freezer: 180 * DAY, thawed: DAY };
const parse = (d) => { try { return JSON.parse(d) || {}; } catch { return {}; } };

export function stash(rows) {
  const rank = (e) => (e.type === 'pump' ? 0 : e.type === 'stash' ? 1 : 2);
  const list = []; // { id: 유축 기록의 id, at: 유축한 시간, place, ml, until, thawed }
  // 기한이 안 지난 것 중 먼저 끝나는 것부터 덜어 낸다. 가진 것보다 많이 적으면 있는 만큼만 뺀다.
  const take = (places, ml, t, batch, ok = () => true) => {
    const from = list.filter((b) => b.ml > 0 && places.includes(b.place) && (!batch || b.id === batch) && ok(b))
      .sort((a, b) => places.indexOf(a.place) - places.indexOf(b.place) || (a.until < t) - (b.until < t) || a.until - b.until);
    const out = [];
    for (const b of from) {
      const n = Math.min(b.ml, ml);
      if (!(n > 0)) break;
      b.ml -= n; ml -= n; out.push({ ...b, ml: n });
    }
    return out;
  };
  for (const e of [...rows].sort((a, b) => a.start_at - b.start_at || rank(a) - rank(b))) {
    const d = parse(e.detail), t = e.start_at;
    if (e.type === 'pump') {
      const place = d.store || 'fridge';
      if (place !== 'none') list.push({ id: e.id, at: t, place, ml: e.amount, until: t + KEEP[place], thawed: false });
    } else if (e.type === 'feed') {
      if (e.subtype === 'pumped' && e.amount && d.from !== 'none') take(d.from ? [d.from] : ['fridge', 'freezer'], e.amount, t, d.batch);
    } else if (e.subtype === 'discard') take([d.place], e.amount, t, d.batch);
    else {
      const thaw = d.place === 'freezer';
      // 녹인 모유는 다시 얼리지 않는다.
      for (const b of take([d.place], e.amount, t, d.batch, (x) => thaw || !x.thawed)) {
        const to = { ...b, place: thaw ? 'fridge' : 'freezer', thawed: thaw, until: thaw ? t + KEEP.thawed : b.at + KEEP.freezer };
        const same = list.find((x) => x.ml > 0 && x.id === to.id && x.place === to.place && x.until === to.until);
        if (same) same.ml += to.ml; else list.push(to);
      }
    }
  }
  return list.filter((b) => b.ml > 0).map((b) => ({ ...b, ml: Math.round(b.ml * 10) / 10 })).sort((a, b) => a.until - b.until);
}
