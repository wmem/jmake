#!/usr/bin/env node
import {appendFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const args = process.argv.slice(2);
const repo = process.env.JMAKE_FIXTURE_REPO;
if (process.env.JMAKE_FIXTURE_SSH_LOG) appendFileSync(process.env.JMAKE_FIXTURE_SSH_LOG, JSON.stringify(args) + '\n');
// This transport fixture never invokes ssh or a shell. Only this exact local
// repository may be read, and Git's remote command must be upload-pack.
if (!repo || repo.includes("'") || args.length !== 2 || args[0] !== 'fixture.jmake.invalid'
    || ![`git-upload-pack '${repo}'`, `git-upload-pack ${repo}`].includes(args[1])) {
  console.error('Rejected non-fixture SSH command');
  process.exit(1);
}
const result = spawnSync('git-upload-pack', [repo], {stdio: 'inherit'});
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
