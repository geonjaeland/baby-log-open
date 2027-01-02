// 아이 하루 홈 화면 위젯. Scriptable 앱에 붙여 넣어 쓴다. 키가 들어 있으니 가족 외에는 보내지 않는다.
// KEY는 보기만, PEN은 카드의 버튼으로 기록하기만 한다.
const SITE = '__SITE__', KEY = '__KEY__', PEN = '__PEN__';
const INK = new Color('#20222e'), SUB = new Color('#5a5870'), CHIP = new Color('#ffe08a', 0.75), WHITE = new Color('#ffffff');
const DOTS = { feed: '#f0a500', sleep: '#8f7be8', nap: '#f47b45', diaper: '#3fb58f', pump: '#ec7fa3', temp: '#e5484d', med: '#e5484d' };
const files = FileManager.local(), path = (n) => files.joinPath(files.documentsDirectory(), `aiharu-${n}`);
// 누르면 이 코드가 Scriptable에서 열린다. 그때 아이폰이 위젯도 새로 고친다.
const link = (act) => `scriptable:///run/${encodeURIComponent(Script.name())}?do=${act}`;
const bold = (n) => Font.boldRoundedSystemFont(n), plain = (n) => Font.mediumRoundedSystemFont(n);

// 화면 캡처의 높이 → [작은 위젯, 너비, 큰 위젯 높이, 왼쪽, 오른쪽, 위, 가운데, 아래] (픽셀)
const PHONES = {
  2868: [510, 1092, 1146, 114, 696, 276, 912, 1548], 2796: [510, 1092, 1146, 98, 681, 252, 888, 1524], 2778: [510, 1092, 1146, 96, 678, 246, 882, 1518],
  2688: [507, 1080, 1137, 81, 654, 228, 858, 1488], 2622: [486, 1032, 1098, 87, 633, 261, 872, 1485], 2556: [474, 1017, 1062, 81, 624, 240, 828, 1416],
  2532: [474, 1014, 1062, 78, 618, 231, 819, 1407], 2436: [465, 987, 1035, 69, 591, 213, 783, 1353],
};

async function load() {
  const old = files.fileExists(path('data.json')) ? JSON.parse(files.readString(path('data.json'))) : null;
  try {
    const r = new Request(`${SITE}/api/v/${KEY}`); r.timeoutInterval = 15;
    const body = await r.loadString();
    if (r.response.statusCode === 401) return { error: '연결이 끊겼어요.\n앱의 설정에서 위젯 코드를\n새로 만들어 주세요.' };
    if (r.response.statusCode !== 200) throw new Error('server');
    const d = JSON.parse(body);
    if (d.photo_at && (d.photo_at !== (old && old.photo_at) || !files.fileExists(path('face.jpg')))) {
      try { files.writeImage(path('face.jpg'), await new Request(`${SITE}/api/v/${KEY}/photo`).loadImage()); } catch (e) { d.photo_at = null; }
    }
    if (!files.fileExists(path('can.png'))) try { files.writeImage(path('can.png'), await new Request(`${SITE}/formula.png`).loadImage()); } catch (e) { /* 그림 없이 보여준다 */ }
    files.writeString(path('data.json'), JSON.stringify(d));
    return d;
  } catch (e) { return old || { error: '인터넷 연결을\n확인해 주세요.' }; }
}
function text(box, s, font, color = INK) { const t = box.addText(String(s)); t.font = font; t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.7; return t; }

function background(w, family, where) {
  const row = family === 'large' ? (/위/.test(where) ? 'top' : 'middle') : /아래/.test(where) ? 'bottom' : /가운데/.test(where) ? 'middle' : 'top';
  const name = path(`bg-${family}-${family === 'small' ? (/오른쪽/.test(where) ? 'right-' : 'left-') : ''}${row}.jpg`);
  if (files.fileExists(name)) w.backgroundImage = files.readImage(name); else w.backgroundColor = WHITE;
}
function dot(color, line) {
  const d = new DrawContext(); d.size = new Size(12, 26); d.opaque = false; d.respectScreenScale = true;
  if (line) { d.setFillColor(new Color('#20222e', 0.18)); d.fillRect(new Rect(5, 17, 2, 9)); }
  if (line !== 'first') { d.setFillColor(new Color('#20222e', 0.18)); d.fillRect(new Rect(5, 0, 2, 9)); }
  d.setFillColor(new Color(color)); d.fillEllipse(new Rect(1, 8, 10, 10));
  return d.getImage();
}
function today(w, d, family) {
  const big = family === 'large';
  w.setPadding(16, 18, 12, 18);
  const head = w.addStack(); head.bottomAlignContent(); head.url = link('refresh');
  text(head, '오늘', bold(20)); head.addSpacer(7); text(head, `${d.date} · 🔄 ${d.time}`, plain(12), SUB); head.addSpacer(); text(head, d.name, bold(14));
  w.addSpacer(8);
  for (const line of big ? [d.chips.slice(0, 3), d.chips.slice(3, 6)] : [d.chips.slice(0, 3)]) {
    if (!line.length) continue;
    const row = w.addStack();
    line.forEach(([a, b], i) => {
      if (i) row.addSpacer(6);
      const c = row.addStack(); c.backgroundColor = CHIP; c.cornerRadius = 11; c.setPadding(4, 9, 4, 9);
      if (a) { text(c, a, plain(12), SUB); c.addSpacer(4); }
      text(c, b, bold(12));
    });
    w.addSpacer(6);
  }
  w.addSpacer(2);
  const rows = d.rows.slice(big ? -7 : -2);
  if (!rows.length) { w.addSpacer(); text(w, '오늘은 아직 기록이 없어요', plain(14), SUB).centerAlignText(); }
  rows.forEach((r, i) => {
    const row = w.addStack(); row.centerAlignContent(); row.size = new Size(0, 26);
    const t = row.addStack(); t.size = new Size(62, 26); t.centerAlignContent(); t.addSpacer(); text(t, r.time, plain(12), SUB);
    row.addSpacer(8);
    const last = i === rows.length - 1, img = row.addImage(rows.length === 1 ? dot(DOTS[r.kind] || '#8d8ba3', 'first') : i === 0 ? dot(DOTS[r.kind] || '#8d8ba3', 'first') : dot(DOTS[r.kind] || '#8d8ba3', !last));
    img.imageSize = new Size(12, 26);
    row.addSpacer(8); text(row, r.main, bold(14));
    if (r.sub) { row.addSpacer(6); text(row, r.sub, plain(13), SUB); }
    row.addSpacer();
  });
  w.addSpacer();
}
// 사진, 지난 시간 3개, 버튼 4개. 버튼을 누르면 이 코드가 Scriptable에서 열려 기록한다.
function card(w, d) {
  w.setPadding(12, 14, 12, 14);
  // 카드에서 사진을 뺀 너비. 기기마다 위젯 크기가 조금씩 다르다.
  const wide = (Device.isPad() ? 300 : Math.min(364, Math.max(320, Device.screenSize().width - 58))) - 108;
  const all = w.addStack(); all.centerAlignContent();
  const who = all.addStack(); who.layoutVertically(); who.size = new Size(66, 0); who.url = link('refresh');
  const mid = (fn) => { const r = who.addStack(); r.addSpacer(); fn(r); r.addSpacer(); };
  mid((r) => {
    if (d.photo_at && files.fileExists(path('face.jpg'))) { const i = r.addImage(files.readImage(path('face.jpg'))); i.imageSize = new Size(56, 56); i.cornerRadius = 28; } else text(r, '👶', plain(44));
  });
  who.addSpacer(5); mid((r) => text(r, d.name, bold(14))); who.addSpacer(1); mid((r) => text(r, d.age, plain(11), SUB)); who.addSpacer(5); mid((r) => text(r, `🔄 ${d.time.replace(/^\S+ /, '')}`, bold(11), SUB));
  all.addSpacer(12);
  const side = all.addStack(); side.layoutVertically();
  const top = side.addStack();
  [['🍼 수유한 지', d.feeding ? null : d.feed, d.feeding ? '먹는 중' : '기록 없음'], [d.sleeping ? '😴 잠든 지' : '☀️ 깬 지', d.sleep, '기록 없음'], ['💧 기저귀', d.diaper, '기록 없음']].forEach(([name, x, none], i) => {
    if (i) top.addSpacer(6);
    const c = top.addStack(); c.layoutVertically(); c.size = new Size(Math.floor((wide - 12) / 3), 0);
    const left = (s, f, color) => { const r = c.addStack(); text(r, s, f, color); r.addSpacer(); };
    left(name, plain(11), SUB); c.addSpacer(2);
    if (x) { const t = c.addDate(new Date(x.at)); t.applyRelativeStyle(); t.font = bold(15); t.textColor = INK; t.lineLimit = 1; t.minimumScaleFactor = 0.6; } else left(none, bold(13), INK);
    c.addSpacer(2); left(x ? x.when : ' ', plain(10), SUB);
  });
  side.addSpacer(10);
  const row = side.addStack();
  [['🍼', '모유', 'breast'], ['can', '분유', 'formula'], ['💧', '소변', 'pee'], d.sleeping ? ['☀️', '깼어요', 'sleep_end'] : ['🌙', '재우기', 'sleep_start']].forEach(([icon, name, act], i) => {
    if (i) row.addSpacer(6);
    const b = row.addStack(); b.layoutVertically(); b.backgroundColor = CHIP; b.cornerRadius = 14; b.size = new Size(Math.floor((wide - 18) / 4), 60); b.centerAlignContent(); b.url = link(act);
    const a = b.addStack(); a.addSpacer();
    if (icon === 'can' && files.fileExists(path('can.png'))) a.addImage(files.readImage(path('can.png'))).imageSize = new Size(26, 26); else text(a, icon === 'can' ? '🥛' : icon, plain(21));
    a.addSpacer(); b.addSpacer(3);
    const n = b.addStack(); n.addSpacer(); text(n, name, bold(12)); n.addSpacer();
  });
}
function feed(w, d) {
  w.setPadding(15, 15, 13, 13);
  if (d.feeding) { text(w, '🍼 수유', plain(13), SUB); w.addSpacer(3); text(w, '먹는 중', bold(24)); } else if (d.feed) {
    text(w, '🍼 수유한 지', plain(13), SUB); w.addSpacer(3);
    const t = w.addDate(new Date(d.feed.at)); t.applyRelativeStyle(); t.font = bold(22); t.textColor = INK; t.lineLimit = 1; t.minimumScaleFactor = 0.6;
    w.addSpacer(2); text(w, d.feed.text, plain(12), SUB);
  } else { text(w, '🍼 수유', plain(13), SUB); w.addSpacer(3); text(w, '아직 없어요', bold(18)); }
  w.addSpacer();
  if (d.sleeping) text(w, '😴 자는 중', bold(13));
  w.addSpacer(3); text(w, `🥛 보관 모유 ${d.stash}ml`, bold(13));
}
function photo(w, d) {
  const has = d.photo_at && files.fileExists(path('face.jpg'));
  w.setPadding(12, 12, 12, 12); w.addSpacer();
  if (has) w.backgroundImage = files.readImage(path('face.jpg')); else { const f = text(w, '👶', plain(54)); f.centerAlignText(); w.addSpacer(4); }
  const t = text(w, d.day, bold(28), has ? WHITE : INK); t.centerAlignText();
  if (has) { t.shadowColor = new Color('#000000', 0.55); t.shadowRadius = 4; } else w.addSpacer();
}
async function build(family, param) {
  const d = await load(), w = new ListWidget(), isPhoto = /사진/.test(param);
  w.url = SITE; w.refreshAfterDate = new Date(Date.now() + 5 * 60e3);
  background(w, family, family === 'small' && isPhoto && !/왼쪽/.test(param) ? `${param} 오른쪽` : param);
  if (d.error) { const t = text(w, d.error, plain(13)); t.lineLimit = 4; t.centerAlignText(); } else if (family === 'medium' && !/기록/.test(param)) card(w, d); else if (family !== 'small') today(w, d, family); else if (isPhoto) photo(w, d); else feed(w, d);
  return w;
}

/* ---------- 앱에서 눌렀을 때 나오는 메뉴 ---------- */
async function say(title, message, ok = '확인', no = null) { const a = new Alert(); a.title = title; a.message = message; a.addAction(ok); if (no) a.addCancelAction(no); return (await a.presentAlert()) === 0; }
async function clear() {
  if (!await say('투명 배경 만들기', '먼저 홈 화면의 빈 곳을 길게 누르고, 맨 오른쪽 빈 페이지로 넘겨서 화면을 캡처해 주세요. 캡처를 했다면 사진을 골라요.', '사진 고르기', '나중에')) return;
  const img = await Photos.fromLibrary(), p = PHONES[img.size.height];
  if (!p || img.size.width > img.size.height) return say('이 사진은 쓸 수 없어요', '아이폰 홈 화면을 캡처한 사진인지 확인해 주세요. 아이패드와 일부 아이폰은 하얀 배경만 돼요.');
  const [s, wide, tall, left, right, top, middle, bottom] = p, rows = { top, middle, bottom };
  const cut = (name, x, y, w, h) => {
    const c = new DrawContext(); c.size = new Size(w, h); c.opaque = true; c.respectScreenScale = false;
    c.drawImageAtPoint(img, new Point(-x, -y)); c.setFillColor(new Color('#ffffff', 0.6)); c.fillRect(new Rect(0, 0, w, h));
    files.writeImage(path(`bg-${name}.jpg`), c.getImage());
  };
  for (const r of Object.keys(rows)) {
    cut(`small-left-${r}`, left, rows[r], s, s); cut(`small-right-${r}`, right, rows[r], s, s); cut(`medium-${r}`, left, rows[r], wide, s);
    if (r !== 'bottom') cut(`large-${r}`, left, rows[r], wide, tall);
  }
  await say('다 됐어요!', '몇 분 안에 위젯에 나타나요. 배경화면을 바꾸면 다시 한 번 해 주세요.');
}
async function white() { for (const f of files.listContents(files.documentsDirectory())) if (f.startsWith('aiharu-bg-')) files.remove(path(f.slice(7))); await say('하얀 배경으로 바꿨어요', '몇 분 안에 위젯에 나타나요.'); }
// 카드의 버튼을 눌렀을 때. 분유는 먹은 양을 물어본다.
async function send(action, value) {
  try {
    const r = new Request(`${SITE}/api/quick`); r.method = 'POST'; r.timeoutInterval = 15; r.headers = { Authorization: `Bearer ${PEN}`, 'Content-Type': 'application/json' }; r.body = JSON.stringify({ action, value });
    const s = await r.loadString(), code = r.response.statusCode;
    if (code === 200) { const h = r.response.headers; return [true, s, h[Object.keys(h).find((k) => k.toLowerCase() === 'x-made')]]; }
    if (code === 401) return [false, '연결이 끊겼어요. 앱의 설정에서 위젯 코드를 새로 만들어 주세요'];
    return [false, JSON.parse(s).error || '잠시 뒤에 다시 눌러 주세요'];
  } catch (e) { return [false, '인터넷 연결을 확인하고 다시 눌러 주세요']; }
}
async function refresh() {
  const d = await load(), line = (name, x) => `${name}: ${x ? x.when : '기록 없음'}`;
  await say(d.error ? '새로 고치지 못했어요' : `${d.time} 기록이에요`, d.error || [d.feeding ? '수유: 먹는 중' : line('수유', d.feed), line(d.sleeping ? '잠듦' : '깸', d.sleep), line('기저귀', d.diaper)].join('\n'));
  App.close();
}
async function record(act) {
  if (act === 'refresh') return refresh();
  if (!['breast', 'formula', 'pee', 'sleep_start', 'sleep_end'].includes(act)) return;
  let value;
  if (act === 'formula') {
    const old = files.fileExists(path('data.json')) ? JSON.parse(files.readString(path('data.json'))) : {}, a = new Alert();
    a.title = '분유'; a.message = '먹은 양(ml)을 적어 주세요'; a.addTextField('예: 100', old.formula ? String(old.formula) : '').setNumberPadKeyboard(); a.addAction('기록하기'); a.addCancelAction('취소');
    if (await a.presentAlert() !== 0) return App.close();
    value = a.textFieldValue(0).trim() || undefined;
  }
  const [ok, answer, made] = await send(act, value);
  // 잘못 눌렀을 때 여기서 바로 취소하면 위젯도 함께 맞춰진다.
  if (!await say(ok ? '아이 하루' : '기록하지 못했어요', answer, '확인', made ? '잘못 눌렀어요 (기록 취소)' : null) && made) { const [gone, said] = await send('undo', made); await say(gone ? '아이 하루' : '취소하지 못했어요', said); }
  await load(); App.close();
}
// 키는 그대로 두고 코드만 내 앱에 있는 새 것으로 바꾼다.
async function update() {
  try {
    const r = new Request(`${SITE}/widget.js`), code = await r.loadString();
    if (r.response.statusCode !== 200 || !['SITE', 'KEY', 'PEN'].every((x) => code.includes(`'__${x}__'`))) throw new Error('code');
    const here = files.isFileStoredIniCloud(module.filename) ? FileManager.iCloud() : files;
    here.writeString(module.filename, code.replace('__SITE__', SITE).replace('__KEY__', KEY).replace('__PEN__', PEN));
    await say('최신 코드로 바꿨어요', '몇 분 안에 위젯에 나타나요.');
  } catch (e) { await say('바꾸지 못했어요', '인터넷 연결을 확인하고 다시 해 주세요.'); }
}
async function menu() {
  const a = new Alert(); a.title = '아이 하루 위젯';
  ['버튼 카드 미리 보기', '오늘 기록 미리 보기', '수유 시간 미리 보기', '사진 미리 보기', '배경을 투명하게', '배경을 하얗게', '위젯 코드를 최신으로'].forEach((x) => a.addAction(x)); a.addCancelAction('닫기');
  const n = await a.presentSheet();
  if (n === 0) await (await build('medium', '')).presentMedium();
  if (n === 1) await (await build('large', '')).presentLarge();
  if (n === 2) await (await build('small', '')).presentSmall();
  if (n === 3) await (await build('small', '사진')).presentSmall();
  if (n === 4) await clear();
  if (n === 5) await white();
  if (n === 6) await update();
}
if (config.runsInWidget) Script.setWidget(await build(config.widgetFamily, args.widgetParameter || '')); else if (args.queryParameters.do) await record(args.queryParameters.do); else await menu();
Script.complete();
