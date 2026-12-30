// POSTGRES_URL이 가리키는 Postgres에 시험용 데이터베이스를 잠깐 만들고, 그곳에서 서버를 두 개(로그인 켬/끔) 띄우고 모든 검사를 동시에 돌린다.
import { spawn } from 'node:child_process';
import pg from 'pg';

const base = process.env.POSTGRES_URL;
if (!base) { console.error('POSTGRES_URL에 시험용 Postgres 주소를 넣어 주세요. 실제 기록이 있는 주소는 쓰지 마세요.'); process.exit(1); }
const admin = new pg.Client({ connectionString: base });
await admin.connect();
const run = (args, env) => spawn(process.execPath, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'inherit', 'inherit'] });
const wait = (p) => new Promise((ok) => p.on('exit', (code) => ok(code ?? 1)));
const jobs = [['test/stats.test.mjs'], ['test/meds.test.mjs'], ['test/setup.test.mjs'], ['test/api.test.mjs', 8801, 'local-setup-code'], ['test/open.test.mjs', 8802, '']].map(async ([file, port, code]) => {
  if (!port) return wait(run(['--test', file]));
  const name = `baby_log_test_${process.pid}_${port}`, url = new URL(base);
  url.pathname = `/${name}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const server = run(['scripts/dev.mjs'], { PORT: port, SETUP_CODE: code, OPEN_ACCESS: code ? '' : 'yes', POSTGRES_URL: url.href }), BASE = `http://localhost:${port}`;
  for (let i = 0; i < 50 && !(await fetch(BASE).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 100));
  const result = await wait(run(['--test', file], { BASE }));
  server.kill();
  await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
  return result;
});
const codes = await Promise.all(jobs);
await admin.end();
process.exit(codes.some(Boolean) ? 1 : 0);
