const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { name, version } = require('../package.json');
const root = path.resolve(__dirname, '..');
fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
const notice = path.join(root, 'third-party.md');
fs.copyFileSync(path.resolve(root, '../../docs/editor/third-party.md'), notice);
const readme = path.join(root, 'README.md');
fs.copyFileSync(path.resolve(root, '../../docs/editor/index.md'), readme);
const result = spawnSync(process.execPath, [require.resolve('@vscode/vsce/vsce'),
  'package', '--allow-missing-repository', '--no-rewrite-relative-links',
  '--out', `artifacts/${name}-${version}.vsix`],
{ cwd: root, stdio: 'inherit' });
fs.rmSync(notice, {force:true});
fs.rmSync(readme, {force:true});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
