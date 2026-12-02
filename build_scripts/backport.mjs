#!/usr/bin/env node
/**
 * Backports a page of "next" (docs/) to the released versions, from the
 * newest one to <version> (by default the oldest version of the site): the
 * page and its PO files are copied, the translations follow the page.
 *
 *     npm run backport -- <page> [--to <version>] [--dry-run]
 *
 * <page>: docs/install/config.md or install/config.md. With --dry-run, the
 * differences are displayed and nothing is written.
 *
 * A page missing from a version is not added (it needs an entry in the
 * versioned sidebar): add it by hand. The generated pages (database schema,
 * OpenAPI) and the scraped API come from the reference data of each version
 * and are refused. The links to pages missing from a version are reported:
 * the build of the version would fail.
 *
 * Nothing is committed: review then commit.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';

import {docsDirectory, NEXT, releasedVersions, ROOT} from './versions.mjs';

// Pages generated or scraped for each version.
const VERSION_SPECIFIC = [
  /^database\/schema\/tables\//,
  /^database\/schema\/_schema\.json$/,
  /^code\/api\/openapi\//,
  /^code\/api\/_openapi\.json$/,
  /^code\/api\/scraped-api\.md$/,
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {to: {type: 'string'}, 'dry-run': {type: 'boolean', default: false}},
});
const [argument] = positionals;
if (!argument) fail('Usage: npm run backport -- <page> [--to <version>] [--dry-run]');

const page = path
  .normalize(argument)
  .split(path.sep)
  .join('/')
  .replace(/^docs\//, '');
const source = path.join(ROOT, docsDirectory(NEXT), page);
if (!fs.existsSync(source) || !/\.mdx?$/.test(page)) {
  fail(`${path.relative(ROOT, source)}: no such page in docs/.`);
}
if (VERSION_SPECIFIC.some((pattern) => pattern.test(page))) {
  fail(`${page} is generated or scraped for each version from its reference data.`);
}

const released = releasedVersions();
if (!released.length) fail('No released version.');
const target = values.to ?? released.at(-1);
const last = released.indexOf(target);
if (last === -1) fail(`${target} is not a version of the site (${released.join(', ')}).`);
const versions = released.slice(0, last + 1);
const dryRun = values['dry-run'];

const content = fs.readFileSync(source, 'utf8');
// The relative links to pages and files of the docs.
const links = [...content.matchAll(/\]\((?!https?:|mailto:|#|\/)([^)\s#]+)/g)].map(
  (match) => decodeURI(match[1]),
);
const languages = fs.readdirSync(path.join(ROOT, 'po'));

function diff(from, to) {
  const files = [path.relative(ROOT, from), path.relative(ROOT, to)];
  spawnSync('git', ['--no-pager', 'diff', '--no-index', '--', ...files], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

const updated = [];
for (const version of versions) {
  const directory = path.join(ROOT, docsDirectory(version));
  const destination = path.join(directory, page);
  const relative = path.relative(ROOT, destination);
  if (!fs.existsSync(destination)) {
    console.log(
      `${version}: ${page} is not in this version, add it by hand (page and versioned_sidebars/version-${version}-sidebars.json).`,
    );
    continue;
  }
  for (const link of links) {
    const linked = path.join(path.dirname(destination), link);
    if (!fs.existsSync(linked)) {
      console.log(`${version}: warning, the link ${link} has no target in this version.`);
    }
  }
  if (fs.readFileSync(destination, 'utf8') === content) {
    console.log(`${version}: ${relative} is up to date.`);
    continue;
  }
  console.log(`${version}: ${dryRun ? 'would update' : 'updates'} ${relative}`);
  if (dryRun) {
    diff(destination, source);
    continue;
  }
  fs.copyFileSync(source, destination);
  for (const lang of languages) {
    const po = page.replace(/\.mdx?$/, '.po');
    const from = path.join(ROOT, 'po', lang, docsDirectory(NEXT), po);
    if (!fs.existsSync(from)) continue;
    const to = path.join(ROOT, 'po', lang, docsDirectory(version), po);
    fs.mkdirSync(path.dirname(to), {recursive: true});
    fs.copyFileSync(from, to);
  }
  updated.push(version);
}

// The references of the copied PO files point to docs/.
if (updated.length) {
  for (const lang of languages) {
    const result = spawnSync(
      process.execPath,
      [path.join(ROOT, 'build_scripts/i18n/index.mjs'), 'extract', lang],
      {cwd: ROOT, encoding: 'utf8', env: {...process.env, DOCS_VERSIONS: updated.join(',')}},
    );
    if (result.status !== 0) {
      process.stderr.write(result.stderr);
      process.exit(result.status ?? 1);
    }
  }
  console.log(`Backported to ${updated.join(', ')}: check the build (npm run build) and commit.`);
}
