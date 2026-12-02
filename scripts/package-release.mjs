#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'release'));
if (!out.startsWith(root + path.sep)) throw Error('发行产物必须位于仓库内');
function command(program, args) {
  const result = spawnSync(program, args, {cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024});
  if (result.error || result.status !== 0) throw Error(result.error?.message ?? result.stderr);
  return result.stdout.trim();
}
const meta = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
if (command('git', ['status', '--porcelain'])) throw Error('仍有未提交修改，请先完成验证和提交');
const commit = command('git', ['rev-parse', 'HEAD']);
await fs.mkdir(out, {recursive: true});
const packed = JSON.parse(command('npm', ['pack', '--json', '--pack-destination', out]))[0];
if (command('git', ['status', '--porcelain']) || command('git', ['rev-parse', 'HEAD']) !== commit) {
  throw Error('打包期间工作树或 HEAD 发生变化');
}
const sourceBundle = 'jmake.bundle';
command('git', ['bundle', 'create', path.join(out, sourceBundle), '--all']);
const digest = async file => createHash('sha256').update(await fs.readFile(path.join(out, file))).digest('hex');
const record = {
  name: meta.name, version: meta.version, repo: '.', commit,
  branch: command('git', ['branch', '--show-current']),
  tarball: packed.filename, integrity: packed.integrity, files: packed.files.map(file => file.path),
  sha256: await digest(packed.filename), sourceBundle, bundleSha256: await digest(sourceBundle)
};
const manifest = {
  format: 1, createdAt: new Date().toISOString(), node: process.version,
  npm: command('npm', ['--version']), platform: process.platform, arch: process.arch,
  artifacts: [record]
};
await fs.writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
process.stdout.write(JSON.stringify({directory: out, packages: [record]}, null, 2) + '\n');
