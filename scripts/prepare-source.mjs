import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// Published tarballs already contain dist and deliberately omit TypeScript source.
if (!existsSync(new URL('../src/cli.ts', import.meta.url))) process.exit(0);

// npm's Git preparation subprocess can inherit --global and link the temporary
// clone into the installation prefix. It then removes that clone. Refuse this
// mode instead of reporting a successful installation with an unusable CLI.
if (process.env.npm_config_global === 'true' && process.env.npm_config_install_links !== 'true') {
  console.error('jmake: global installation from Git requires --install-links with this npm preparation mode.');
  console.error('Retry: npm install -g --install-links git+ssh://<repository>#<ref>');
  process.exit(1);
}

if (!process.env.npm_execpath) {
  console.error('jmake: run source preparation through npm (npm run prepare).');
  process.exit(1);
}

// Explicit local mode prevents inherited global settings from redirecting ci.
// ignore-scripts prevents recursion; include=dev overrides production/omit=dev.
for (const args of [
  ['ci', '--global=false', '--prefix', root, '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
  ['run', 'build', '--global=false', '--prefix', root],
]) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd: root,
    // Keep npm pack/install --json stdout machine-readable.
    // Preparation progress and compiler diagnostics belong on stderr.
    stdio: ['inherit', 2, 2],
  });
  if (result.error) {
    console.error(`jmake: source preparation failed: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}
