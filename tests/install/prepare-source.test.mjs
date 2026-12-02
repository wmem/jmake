import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');

test('source preparation: global guard, local dependency install, failures, packed skip', async t => {
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'jmake-prepare-'));
  t.after(() => fs.rm(scratch, {recursive: true, force: true}));
  await fs.mkdir(path.join(scratch, 'scripts'));
  await fs.mkdir(path.join(scratch, 'src'));
  await fs.copyFile(path.join(root, 'scripts/prepare-source.mjs'), path.join(scratch, 'scripts/prepare-source.mjs'));
  await fs.writeFile(path.join(scratch, 'src/cli.ts'), '');
  const log = path.join(scratch, 'calls.jsonl');
  const npm = path.join(scratch, 'npm.cjs');
  await fs.writeFile(npm, `require('node:fs').appendFileSync(process.env.CALL_LOG, JSON.stringify({args:process.argv.slice(2),cwd:process.cwd()})+'\\n'); console.log(JSON.stringify({sourcePrepareFixture:true})); process.exit(process.argv[2]===process.env.FAIL_COMMAND?23:0);`);
  const run = extra => spawnSync(process.execPath, [path.join(scratch, 'scripts/prepare-source.mjs')], {
    encoding: 'utf8', env: {...process.env, npm_execpath: npm, npm_config_global: 'true', npm_config_install_links: 'true', CALL_LOG: log, ...extra},
  });
  const refused = run({npm_config_install_links: 'false'});
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /--install-links/);
  await assert.rejects(fs.access(log));
  const prepared = run({});
  assert.equal(prepared.status, 0);
  assert.equal(prepared.stdout, '', 'source preparation must not pollute npm JSON stdout');
  assert.match(prepared.stderr, /sourcePrepareFixture/);
  const calls = (await fs.readFile(log, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.equal(call.cwd, scratch);
    assert.ok(call.args.includes('--global=false'));
    assert.equal(call.args[call.args.indexOf('--prefix') + 1], scratch + path.sep);
  }
  assert.ok(calls[0].args.includes('--ignore-scripts'));
  assert.ok(calls[0].args.includes('--include=dev'));
  assert.deepEqual(calls[1].args.slice(0, 2), ['run', 'build']);
  assert.equal(run({FAIL_COMMAND: 'ci'}).status, 23);
  assert.equal(run({FAIL_COMMAND: 'run'}).status, 23);
  await fs.rm(path.join(scratch, 'src'), {recursive: true});
  assert.equal(run({npm_execpath: '', npm_config_install_links: 'false'}).status, 0);
});
