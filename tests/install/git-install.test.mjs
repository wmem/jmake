import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
const fixture = path.join(root, 'tests/fixtures/git-install');
const shellQuote = value => "'" + value.replaceAll("'", "'\\''") + "'";

// Intentionally separate from npm test: this checks real Git/npm preparation,
// downloads locked build dependencies into an empty cache, and needs cc/ninja.
// SSH is a strict local upload-pack fixture; private-server authentication is E.
test('Git CLI: explicit links, bare rejection, repeat/uninstall, tarball, build failure', {timeout: 240000}, async t => {
  const base = process.env.JMAKE_GIT_TEST_DIR ?? os.tmpdir();
  await fs.mkdir(base, {recursive: true});
  const scratch = await fs.mkdtemp(path.join(base, 'jmake-git-'));
  if (!process.env.JMAKE_GIT_TEST_DIR) t.after(() => fs.rm(scratch, {recursive: true, force: true}));
  const source = path.join(scratch, 'source');
  const prefix = path.join(scratch, 'global prefix');
  const cache = path.join(scratch, 'cold-cache');
  const log = path.join(scratch, 'commands.jsonl');
  const sshLog = path.join(scratch, 'ssh.jsonl');
  const npmCli = process.env.JMAKE_TEST_NPM_CLI ?? process.env.npm_execpath
    ?? spawnSync('which', ['npm'], {encoding: 'utf8'}).stdout.trim();
  assert.ok(npmCli, 'npm CLI is required');
  const userconfig = path.join(scratch, 'npmrc');
  await fs.writeFile(userconfig, '');
  const env = {...process.env, NODE_PATH: '', npm_config_cache: cache, npm_config_prefix: prefix,
    npm_config_global: 'false', npm_config_install_links: 'false',
    npm_config_userconfig: userconfig, npm_config_update_notifier: 'false',
    GIT_SSH_COMMAND: `${shellQuote(process.execPath)} ${shellQuote(path.join(fixture, 'local-ssh.mjs'))}`,
    GIT_SSH_VARIANT: 'simple', GIT_ALLOW_PROTOCOL: 'ssh',
    JMAKE_FIXTURE_REPO: source, JMAKE_FIXTURE_SSH_LOG: sshLog};
  // The tests always supply their own prefix; never consult the user's global
  // install tree or repair npm's links in a lifecycle script.
  const run = async (program, args, options = {}) => {
    const started = performance.now();
    const result = spawnSync(program, args, {cwd: options.cwd ?? scratch, encoding: 'utf8',
      env: {...env, ...options.env}, maxBuffer: 8 * 1024 * 1024});
    const record = {program, args, cwd: options.cwd ?? scratch, code: result.status,
      signal: result.signal, stdout: result.stdout, stderr: result.stderr,
      error: result.error?.message, durationMs: performance.now() - started};
    await fs.appendFile(log, JSON.stringify(record) + '\n');
    if (!options.failure) assert.equal(result.status, 0, JSON.stringify(record));
    return result;
  };
  const npm = (args, options) => run(process.execPath, [npmCli, ...args], options);
  const install = (spec, extra = [], options) => npm(['install', '-g', '--prefix', prefix,
    '--cache', cache, '--no-audit', '--no-fund', '--foreground-scripts', ...extra, spec], options);
  const git = args => run('git', args, {cwd: source});
  const commit = async message => {
    await git(['add', '.']);
    await git(['-c', 'user.name=Jmake test', '-c', 'user.email=fixture@jmake.invalid', 'commit', '-qm', message]);
    return (await git(['rev-parse', 'HEAD'])).stdout.trim();
  };
  const absent = async file => {
    await assert.rejects(fs.lstat(file), {code: 'ENOENT'});
  };
  await fs.mkdir(source);
  for (const name of ['src', 'bin', 'native', 'tsconfig.json', 'package.json', 'package-lock.json']) {
    await fs.cp(path.join(root, name), path.join(source, name), {recursive: true});
  }
  await fs.mkdir(path.join(source, 'scripts'));
  await fs.copyFile(path.join(root, 'scripts/prepare-source.mjs'), path.join(source, 'scripts/prepare-source.mjs'));
  await absent(path.join(source, 'node_modules'));
  await absent(path.join(source, 'dist'));
  await git(['init', '-q']);
  const ref = await commit('fixture: current core source and Git preparation');
  const spec = `git+ssh://fixture.jmake.invalid${source}#${ref}`;
  const cli = path.join(prefix, 'bin/jmake');
  const installed = path.join(prefix, 'lib/node_modules/@wmem/jmake');
  const version = JSON.parse(await fs.readFile(path.join(source, 'package.json'))).version;

  const bare = await install(spec, [], {failure: true});
  assert.notEqual(bare.status, 0);
  assert.match(bare.stdout + bare.stderr, /--install-links/);
  await absent(cli);
  await absent(installed); // npm owns rollback; preparation never repairs prefix.

  const installedJSON = await install(spec, ['--install-links', '--json']);
  assert.equal(JSON.parse(installedJSON.stdout).added, 1, 'npm install --json must remain one JSON value');
  assert.equal((await fs.lstat(installed)).isSymbolicLink(), false);
  assert.equal((await run(cli, ['--version'])).stdout.trim(), version);
  const project = path.join(scratch, 'hello project');
  await fs.mkdir(project);
  await fs.copyFile(path.join(fixture, 'jmake.js'), path.join(project, 'jmake.js'));
  await fs.copyFile(path.join(fixture, 'main.c'), path.join(project, 'main.c'));
  assert.equal(JSON.parse((await run(cli, ['-P', project, 'install', '--json'])).stdout).status, 'success');
  const built = JSON.parse((await run(cli, ['-P', project, 'build', 'hello', '--json'])).stdout);
  assert.equal(built.status, 'success');
  const executable = built.instances.find(instance => instance.name === 'hello').artifacts.executable;
  assert.equal((await run(executable, [])).stdout, 'hello\n');
  await install(spec, ['--install-links']);
  assert.equal((await run(cli, ['--version'])).stdout.trim(), version);

  // Pack the actual installed payload, then install it with a fresh offline
  // cache. A source bootstrap would need uncached TypeScript and fail here.
  const packed = JSON.parse((await npm(['pack', '--ignore-scripts', '--json', '--pack-destination', scratch], {cwd: installed})).stdout)[0];
  const tgzPrefix = path.join(scratch, 'tarball prefix');
  const tgzCache = path.join(scratch, 'empty-tarball-cache');
  const tgz = await npm(['install', '-g', '--prefix', tgzPrefix, '--cache', tgzCache, '--offline',
    '--no-audit', '--no-fund', '--foreground-scripts', path.join(scratch, packed.filename)]);
  assert.doesNotMatch(tgz.stdout + tgz.stderr, /> .*prepare|> .*build/);
  assert.equal((await run(path.join(tgzPrefix, 'bin/jmake'), ['--version'])).stdout.trim(), version);
  await absent(path.join(tgzPrefix, 'lib/node_modules/@wmem/jmake/node_modules'));
  await npm(['uninstall', '-g', '--prefix', prefix, '--cache', cache, '@wmem/jmake']);
  await absent(cli);
  await absent(installed);

  // Project npmrc cannot override inherited global npm preparation on affected
  // npm versions. Preserve this explicit negative compatibility check.
  await fs.writeFile(path.join(source, '.npmrc'), 'global=false\ninstall-links=true\n');
  const configuredRef = await commit('fixture: test package-local npm configuration');
  const configured = await install(`git+ssh://fixture.jmake.invalid${source}#${configuredRef}`, [], {failure: true});
  assert.notEqual(configured.status, 0);
  assert.match(configured.stdout + configured.stderr, /--install-links/);
  await absent(cli);
  await absent(installed);

  const manifestPath = path.join(source, 'package.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath));
  manifest.scripts.build = 'node -e "process.exit(42)"';
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const failedRef = await commit('fixture: deliberately fail source build');
  const failed = await install(`git+ssh://fixture.jmake.invalid${source}#${failedRef}`, ['--install-links'], {failure: true});
  assert.notEqual(failed.status, 0);
  assert.match(failed.stdout + failed.stderr, /process\.exit\(42\)/);
  await absent(cli);
  await absent(installed);
  assert.ok((await fs.readFile(sshLog, 'utf8')).trim().split('\n').length > 0);
  await fs.writeFile(path.join(scratch, 'result.json'), JSON.stringify({status: 'PASS', ref, version,
    npm: (await npm(['--version'])).stdout.trim(), node: process.version,
    bare: 'rejected with --install-links guidance; npm rolled back',
    checks: ['cold Git build', 'isolated global prefix', 'CLI version', 'Hello executable', 'repeat install',
      'uninstall', 'offline tarball without bootstrap', 'project npmrc negative', 'build failure rollback'],
    untested: ['real private-server SSH authentication/network/host key', 'other hosts/toolchains'], scratch}, null, 2) + '\n');
  t.diagnostic(`Isolated installation evidence: ${scratch}`);
});
