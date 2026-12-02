#!/usr/bin/env node
/**
 * Freezes the documentation of a NumaHOP release: "next" (docs/) becomes the
 * version <version>, the default one of the site.
 *
 *     npm run release -- <version> [--numahop <NumaHOP checkout at the release tag>]
 *
 * 1. reference/<version>/: the reference data of the release, copied from
 *    reference/next/ unless already there (database dumps, api.json);
 * 2. generates "next" then runs `docusaurus docs:version <version>`: the pages
 *    and the sidebar are copied in versioned_docs/ and versioned_sidebars/,
 *    the translated UI strings in i18n/<lang>/docusaurus-plugin-content-docs/;
 * 3. copies the PO files of "next" for the version and updates their
 *    references (the translations are the ones of the release);
 * 4. with --numahop, scrapes the API of the checkout (links to its tag) in the
 *    version, otherwise the version keeps the scraped page of "next".
 *
 * Nothing is committed: review then commit.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {parseArgs} from 'node:util';

import {
  docsDirectory,
  NEXT,
  referenceDirectory,
  releasedVersions,
  ROOT,
} from './versions.mjs';

const require = createRequire(import.meta.url);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: {...process.env, ...env},
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const node = (script, args, env) => run(process.execPath, [path.join(ROOT, script), ...args], env);

const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {numahop: {type: 'string'}},
});
const [version] = positionals;
if (!version || !/^\d{2}\.\d{2}$/.test(version)) {
  fail('Usage: npm run release -- <YY.MM> [--numahop <NumaHOP checkout>]');
}
if (releasedVersions().includes(version)) fail(`${version} is already released.`);

// 1. Reference data.
const reference = path.join(ROOT, referenceDirectory(version));
if (fs.existsSync(reference)) {
  console.log(`${referenceDirectory(version)} exists, used as is.`);
} else {
  fs.cpSync(path.join(ROOT, referenceDirectory(NEXT)), reference, {recursive: true});
  console.log(`${referenceDirectory(version)} copied from ${referenceDirectory(NEXT)}.`);
}

// 2. Snapshot of the pages, of the sidebar (with the generated OpenAPI items)
// and of the translated UI strings.
node('build_scripts/docs.mjs', ['generate', '--versions', NEXT]);
run(process.execPath, [
  require.resolve('@docusaurus/core/bin/docusaurus.mjs'),
  'docs:version',
  version,
]);

// The translated UI strings of the version are copied from "next": its
// label too.
for (const lang of fs.readdirSync(path.join(ROOT, 'i18n'))) {
  const file = path.join(ROOT, 'i18n', lang, 'docusaurus-plugin-content-docs', `version-${version}.json`);
  if (!fs.existsSync(file)) continue;
  const strings = JSON.parse(fs.readFileSync(file, 'utf8'));
  strings['version.label'] = {message: version, description: `The label for version ${version}`};
  fs.writeFileSync(file, `${JSON.stringify(strings, null, 2)}\n`);
}

// 3. Translations of the pages.
for (const lang of fs.readdirSync(path.join(ROOT, 'po'))) {
  const source = path.join(ROOT, 'po', lang, docsDirectory(NEXT));
  if (!fs.existsSync(source)) continue;
  fs.cpSync(source, path.join(ROOT, 'po', lang, docsDirectory(version)), {recursive: true});
  // The references of the copied messages point to docs/.
  node('build_scripts/i18n/index.mjs', ['extract', lang], {DOCS_VERSIONS: version});
}

// 4. Scraped API of the release.
const scraped = path.join(ROOT, docsDirectory(version), 'code', 'api', 'scraped-api.md');
if (values.numahop) {
  node('developper_manual/scripts/grep_api/index.mjs', [values.numahop, '-o', scraped]);
} else {
  console.log(`warning: no --numahop checkout, ${path.relative(ROOT, scraped)} is the page of next.`);
}

console.log(`
${version} released. Then:
- check the build: npm run build;
- add the release notes page release-notes/releases/${version}.md;
- review and commit (versions.json, versioned_docs/, versioned_sidebars/,
  reference/${version}/, po/, i18n/*/docusaurus-plugin-content-docs/version-${version}.json).`);
