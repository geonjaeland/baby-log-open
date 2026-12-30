import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { MIGRATIONS } from './migrations.js';

// 시각(BIGINT)을 글자가 아니라 숫자로 받는다.
pg.types.setTypeParser(20, Number);

// ?, ?1 자리 표시를 Postgres의 $1로 바꾼다.
const numbered = (sql) => { let i = 0; return sql.replace(/\?(\d*)/g, (_, n) => `$${n || ++i}`); };
const plain = (r) => ({ results: r.rows, meta: { changes: r.rowCount } });
class Statement {
  constructor(pool, sql, args = []) { this.pool = pool; this.sql = sql; this.args = args; }
  bind(...args) { return new Statement(this.pool, this.sql, args); }
  async all(on = this.pool) { return plain(await on.query(this.sql, this.args)); }
  run() { return this.all(); }
  async first() { return (await this.all()).results[0] || null; }
}

async function transaction(pool, work) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const out = await work(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch((err) => { broken = err; });
    throw e;
  } finally { client.release(broken); }
}

async function migrate(pool) {
  const { rows } = await pool.query(`SELECT to_regclass('baby_log.migrations') IS NOT NULL AS made`);
  const applied = async (on) => new Set((await on.query('SELECT name FROM baby_log.migrations')).rows.map((r) => r.name));
  if (rows[0].made) { const done = await applied(pool); if (MIGRATIONS.every((m) => done.has(m.name))) return; }
  await transaction(pool, async (c) => {
    // 서버 여러 개가 동시에 켜져도 하나씩 차례로 확인한다.
    await c.query('SELECT pg_advisory_xact_lock(724202601)');
    await c.query('CREATE SCHEMA IF NOT EXISTS baby_log');
    await c.query('CREATE TABLE IF NOT EXISTS baby_log.migrations (name TEXT PRIMARY KEY)');
    const done = await applied(c);
    for (const m of MIGRATIONS) {
      if (done.has(m.name)) continue;
      await c.query(m.sql);
      await c.query('INSERT INTO baby_log.migrations VALUES ($1)', [m.name]);
    }
  });
}

function connect(address) {
  const url = new URL(tidy(address)), local = ['localhost', '127.0.0.1'].includes(url.hostname);
  // Supabase는 자체 인증서를 써서, 주소에 적힌 sslmode 대신 암호화만 켠다.
  url.searchParams.delete('sslmode');
  const pool = new pg.Pool({ connectionString: url.href, ssl: local ? false : { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
  pool.on('error', (e) => console.error('db', e.message));
  attachDatabasePool(pool);
  return pool;
}

// 손으로 붙여 넣은 주소를 다듬는다: 앞뒤 빈칸과 따옴표, 비밀번호를 감싼 대괄호, 비밀번호 속 기호.
export function tidy(address) {
  const s = String(address).trim().replace(/^(psql\s+|[A-Z_]+=)/, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  const m = /^(postgres(?:ql)?:\/\/[^:@/\s]+):(.+)@([^@\s]+)$/s.exec(s);
  if (!m) return s;
  const pass = m[2].trim().replace(/^\[(.*)\]$/s, '$1');
  // 이미 %21처럼 바꿔 적은 비밀번호는 그대로 둔다.
  const encoded = /^(?:[\w.~!$&'()*+,;=-]|%[0-9A-Fa-f]{2})*$/.test(pass);
  return `${m[1]}:${encoded ? pass : encodeURIComponent(pass)}@${m[3]}`;
}
// 주소를 읽지 못할 때 어디가 빠졌는지. 내용은 보여주지 않는다.
export function shape(address) {
  const s = tidy(address);
  return [!/^postgres(ql)?:\/\//.test(s) && 'no-postgresql://', !s.includes('@') && 'no-@', !/pooler\.supabase\.com/.test(s) && 'no-pooler', !/:\d+\/\w+/.test(s) && 'no-port/db', /\s/.test(s) && 'space', (s.match(/:\/\//g) || []).length > 1 && 'two-addresses'].filter(Boolean).join(' ') || 'other';
}

// 연결 주소가 가리키는 슈파베이스 프로젝트의 앞 네 글자와, 주소가 들어 있는 변수 이름. 비밀번호는 읽지 않는다.
export function targets(env) {
  return Object.keys(env).filter((k) => /(^|_)(POSTGRES_URL|POSTGRES_URL_NON_POOLING|DATABASE_URL)$/.test(k) && env[k]).map((k) => {
    let ref = '?';
    try { const u = new URL(tidy(env[k])); ref = (/^postgres\.([a-z]{20})$/.exec(decodeURIComponent(u.username)) || /^db\.([a-z]{20})\.supabase\.co$/.exec(u.hostname))?.[1].slice(0, 4) || '?'; } catch { /* 주소가 아님 */ }
    return `${k}=${ref}`;
  });
}

let ready;
export function openDb(env) {
  // 버셀에서 데이터베이스를 연결할 때 이름 앞에 다른 말을 붙였어도 찾는다.
  const find = (name) => env[name] || env[Object.keys(env).find((k) => k.endsWith(`_${name}`) && env[k])];
  const url = find('POSTGRES_URL') || find('POSTGRES_URL_NON_POOLING') || find('DATABASE_URL');
  if (!url) return null;
  ready ??= (async () => {
    const pool = connect(url);
    try { await migrate(pool); } catch (e) { pool.end().catch(() => {}); throw e; }
    return {
      prepare: (sql) => new Statement(pool, numbered(sql)),
      batch: (list) => transaction(pool, async (c) => { const out = []; for (const s of list) out.push(await s.all(c)); return out; }),
    };
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
