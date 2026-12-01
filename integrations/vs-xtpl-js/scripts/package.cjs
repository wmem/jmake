const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { name, version } = require('../package.json');
const root = path.resolve(__dirname, '..');
fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
const result = spawnSync(process.execPath, [require.resolve('@vscode/vsce/vsce'),
  'package', '--allow-missing-repository', '--no-rewrite-relative-links',
  '--out', `artifacts/${name}-${version}.vsix`],
{ cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
