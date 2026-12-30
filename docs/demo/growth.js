/* 평소와 다른 변화를 주수·개월에 맞춰 해석한다.
   원칙: 그 시기에 알려진 변화이고 방향도 맞을 때만 'growth'. 위험 신호가 먼저다.
   근거
   - 급성장기 2~3주, 6주, 3개월, 6개월 무렵, 며칠~일주일: 미국 WIC(USDA), Cleveland Clinic
   - 2~4개월에 밤에 길게 자고 수유를 한 번쯤 거름, 처음 몇 주는 2~3시간마다 수유: 시카고시 보건국, KidsHealth
   - 낮잠 4~9개월 2~3번, 9~12개월 2번, 12~18개월에 1번으로, 4개월 무렵 잠을 설침: KidsHealth, Healthline
   - 6~12개월 이유식이 늘며 수유량 감소, 8~12개월 하루 3~4번: Johns Hopkins, MedlinePlus
   - 소변 기저귀 하루 6번 미만은 탈수 신호: AAP */
const WEEK = 7;
const SPURTS = [[14, 25, '2~3주'], [38, 52, '6주'], [80, 105, '3개월'], [170, 200, '6개월']];
const spurt = (d) => SPURTS.find(([a, b]) => d >= a && d <= b);
const grow = (text) => ({ level: 'growth', text });
const watch = (text) => ({ level: 'watch', text });
const check = (text) => ({ level: 'check', text });
export const months = (d) => d / 30.44;

// 예정일보다 3주 넘게 일찍 태어났으면 두 돌까지 교정 나이로 본다.
export function growthDays(actual, earlyBy) {
  return earlyBy > 21 && actual < 730 ? actual - earlyBy : actual;
}

/* kind: feed(수유 횟수) ml(분유량) gap(간격) sleep(총수면) night nap bed wet, dir: 1 늘거나 늦어짐, -1 줄거나 빨라짐
   ctx: { days, sick, wetLow, lessFood, moreSleep, solids, long } long은 한 달 비교 */
export function interpret(kind, dir, ctx) {
  if (kind === 'gap') { kind = 'feed'; dir = -dir; }
  const { days } = ctx, m = months(days), baby = m < 12;
  const eatsLess = (kind === 'feed' || kind === 'ml') && dir < 0;

  // 1. 위험 신호. 성장 시기와 겹쳐도 먼저 알린다.
  if (kind === 'wet') {
    if (dir > 0) return null;
    if (baby && ctx.wetLow) return check('소변이 하루 6번보다 적어요. 성장 변화로 보지 않아요. 빠뜨린 기록이 아니면 소아과에 연락하세요.');
    return watch('소변이 주는 건 성장 때문이라고 보기 어려워요. 잘 먹고 있는지 봐 주세요.');
  }
  if (baby && eatsLess && ctx.wetLow) return check('먹는 것과 소변이 함께 적어요. 빠뜨린 기록이 아니면 소아과에 연락하세요.');
  if (baby && ctx.lessFood && ctx.moreSleep && (eatsLess || (kind === 'sleep' && dir > 0))) return check('덜 먹으면서 더 오래 잤어요. 처지거나 깨우기 어려우면 바로 진료를 받으세요.');
  if (ctx.sick) return watch('아픈 날과 겹쳐서 성장 변화로 보지 않아요. 나은 뒤에 돌아오는지 봐 주세요.');
  if (eatsLess && days < 8 * WEEK) return check('이 시기에 덜 먹는 건 성장 변화로 보기 어려워요. 힘없이 빨거나 먹으려고 깨지 않으면 바로 소아과에 문의하세요.');

  // 2. 그 시기에 알려진 변화
  const s = spurt(days);
  if ((kind === 'feed' || kind === 'ml') && dir > 0) {
    if (s && !ctx.long) return grow(`${s[2]} 무렵은 급성장기로 알려져 있어요. 며칠에서 일주일쯤 더 자주, 많이 먹을 수 있어요.`);
    if (kind === 'ml' && m < 6) return grow('6개월까지는 크면서 먹는 양이 조금씩 늘어나는 시기예요.');
    if (days < 16 * WEEK) return watch('더 자주 먹는 날은 흔해요. 일주일 넘게 이어지거나 체중이 늘지 않으면 소아과에 물어보세요.');
  }
  if (eatsLess) {
    if (m >= 12) return grow('돌이 지나면 밥이 중심이 되면서 수유가 줄어드는 시기예요.');
    if (m >= 6) return ctx.solids ? grow('이유식이 늘면서 수유가 줄어드는 시기예요.') : watch('6개월부터는 이유식이 늘면 수유가 줄어요. 이유식을 아직 안 먹는다면 잘 먹는지 봐 주세요.');
    if (kind === 'feed' && !ctx.lessMilk) return grow('밤에 길게 자면서 수유 횟수가 줄어드는 시기예요. 한 번에 먹는 양과 체중이 늘고 있으면 자연스러워요.');
    return watch('이 시기에 먹는 양이 주는 건 성장만으로 설명하기 어려워요. 며칠 이어지면 소아과에 물어보세요.');
  }
  if (kind === 'night' && dir > 0 && days >= 6 * WEEK && m < 12) return grow('밤에 이어서 자는 시간이 길어지는 시기예요.');
  if ((kind === 'night' || kind === 'sleep') && dir < 0 && m >= 3.5 && m <= 5) return grow('4개월 무렵에는 잠의 리듬이 바뀌면서 한동안 잠을 설칠 수 있어요.');
  if (kind === 'nap' && dir < 0) {
    if (m >= 12 && m < 19) return grow('낮잠이 두 번에서 한 번으로 줄어드는 시기예요.');
    if (m >= 2) return grow('크면서 깨어 있는 시간이 길어지고 낮잠이 줄어드는 시기예요.');
  }
  if (kind === 'bed' && days < 16 * WEEK) return grow('아직 밤낮 리듬이 자리 잡는 중이라 잠드는 시간이 날마다 달라요.');

  // 3. 월령으로 설명되지 않는 변화
  if (kind === 'sleep' && dir > 0) return watch('평소보다 많이 잤어요. 깨어 있을 때 잘 먹고 잘 노는지 봐 주세요.');
  if (kind === 'bed') return watch('외출이나 늦은 낮잠처럼 그날의 일정 때문일 수 있어요.');
  return watch('월령만으로는 설명되지 않는 변화예요. 며칠 이어지는지 봐 주세요.');
}

// 지금 시기에 흔한 변화
export function stage(days) {
  const m = months(days), out = [], s = spurt(days);
  if (days < 0) return out;
  if (s) out.push(`${s[2]} 무렵 급성장기예요. 며칠쯤 더 자주 먹을 수 있어요.`);
  if (days < 8 * WEEK) out.push('밤낮 구분이 아직 없고 2~3시간마다 깨서 먹어요.');
  else if (m < 4) out.push('밤에 더 길게 자기 시작하고, 밤 수유를 한 번쯤 거르기도 해요.');
  else if (m < 6) out.push('밤잠이 길어지고 낮잠은 2~3번으로 모여요.', ...(m <= 5 ? ['4개월 무렵에는 한동안 잠을 설칠 수 있어요.'] : []));
  else if (m < 9) out.push('이유식을 시작하면서 수유량이 조금씩 줄어요.', '낮잠은 하루 2~3번이 흔해요.');
  else if (m < 12) out.push('이유식이 늘고 수유는 하루 3~4번으로 줄어요.', '낮잠은 하루 2번이 흔해요.');
  else if (m < 19) out.push('낮잠이 두 번에서 한 번으로 줄어드는 시기예요.', '밥이 중심이 되고 수유는 줄어요.');
  else out.push('낮잠은 하루 한 번이 흔해요.');
  return out;
}
