#!/usr/bin/env node
/**
 * Generates the pages of the selected documentation versions (database
 * schema, OpenAPI, translations), then runs Docusaurus or the type check.
 *
 *     node build_scripts/docs.mjs generate|start|build|typecheck [--versions <selection>] [docusaurus options]
 *
 * <selection> (or DOCS_VERSIONS): "all", "latest", "next" or a list
 * ("26.09,next", see build_scripts/versions.mjs). By default: "next" for
 * start (the edited pages), "all" otherwise.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

import {ROOT, selectedVersions} from './versions.mjs';

const require = createRequire(import.meta.url);
const DEFAULT_SELECTION = {start: 'next'};

function run(command, args) {
  const result = spawnSync(command, args, {cwd: ROOT, stdio: 'inherit', env: process.env});
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const node = (script, ...args) => run(process.execPath, [path.join(ROOT, script), ...args]);

const [command, ...rest] = process.argv.slice(2);
if (!['generate', 'start', 'build', 'typecheck'].includes(command)) {
  console.error('Usage: node build_scripts/docs.mjs generate|start|build|typecheck [--versions <selection>] [docusaurus options]');
  process.exit(2);
}
const options = [];
let selection = process.env.DOCS_VERSIONS || DEFAULT_SELECTION[command] || 'all';
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--versions') selection = rest[++i];
  else if (rest[i].startsWith('--versions=')) selection = rest[i].slice('--versions='.length);
  else options.push(rest[i]);
}
process.env.DOCS_VERSIONS = selection;
console.log(`Versions: ${selectedVersions().join(', ')}`);

node('build_scripts/db_schema/index.mjs');
node('build_scripts/openapi/index.mjs');
// The locales having PO files.
for (const lang of fs.readdirSync(path.join(ROOT, 'po'))) {
  node('build_scripts/i18n/index.mjs', 'generate', lang);
}

if (command === 'typecheck') {
  run(process.execPath, [require.resolve('typescript/bin/tsc'), ...options]);
} else if (command !== 'generate') {
  run(process.execPath, [require.resolve('@docusaurus/core/bin/docusaurus.mjs'), command, ...options]);
}
