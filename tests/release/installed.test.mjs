import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
function run(program, args, cwd) {
  const result = spawnSync(program, args, {cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout.trim();
}

test('Core archive installs independently and builds its installed Hello example', {timeout: 120000}, async t => {
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'jmake-core-release-'));
  t.after(() => fs.rm(scratch, {recursive: true, force: true}));
  const source = path.join(scratch, 'core');
  await fs.mkdir(source);
  const archive = spawnSync('git', ['archive', 'HEAD'], {cwd: root, maxBuffer: 32 * 1024 * 1024});
  assert.equal(archive.status, 0);
  assert.equal(spawnSync('tar', ['-x', '-C', source], {input: archive.stdout}).status, 0);
  const patch = spawnSync('git', ['diff', '--binary', 'HEAD'], {cwd: root, maxBuffer: 16 * 1024 * 1024});
  assert.equal(patch.status, 0);
  run('git', ['init', '-q'], source);
  if (patch.stdout.length) {
    const applied = spawnSync('git', ['apply', '-'], {cwd: source, input: patch.stdout});
    assert.equal(applied.status, 0, applied.stderr.toString());
  }
  // Include this test and any other new source files in an uncommitted working copy.
  const untracked = run('git', ['ls-files', '--others', '--exclude-standard'], root);
  for (const file of untracked.split('\n').filter(Boolean)) {
    await fs.mkdir(path.dirname(path.join(source, file)), {recursive: true});
    await fs.copyFile(path.join(root, file), path.join(source, file));
  }
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], source);
  run('npm', ['run', 'build'], source);
  run('git', ['add', '.'], source);
  run('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Core release fixture'], source);
  run(process.execPath, ['scripts/package-release.mjs', 'release/candidate'], source);
  const release = path.join(source, 'release/candidate');
  const manifest = JSON.parse(await fs.readFile(path.join(release, 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.artifacts.map(pkg => pkg.name), ['@wmem/jmake']);
  run(process.execPath, ['scripts/package-release.mjs', 'release/final'], source);
  run(process.execPath, ['scripts/finalize-release.mjs', 'release/candidate', 'release/final'], source);
  const prefix = path.join(scratch, 'tools');
  run('npm', ['install', '--global', '--prefix', prefix, '--offline', path.join(release, manifest.artifacts[0].tarball)], scratch);
  const cli = path.join(prefix, 'bin/jmake');
  assert.equal(run(cli, ['--version'], scratch), manifest.artifacts[0].version);
  const project = path.join(scratch, 'hello');
  await fs.cp(path.join(prefix, 'lib/node_modules/@wmem/jmake/examples/hello'), project, {recursive: true});
  run(cli, ['install'], project);
  run(cli, ['build', 'hello'], project);
  assert.equal(run(path.join(project, 'build/hello/base/hello'), [], project), 'hello');
});
