#!/usr/bin/env node
/**
 * Archives the versions of the manual released more than ARCHIVE_AFTER_MONTHS
 * ago (never the latest release): they are removed from the site and kept as
 * a download, a release asset of the repository.
 *
 *     npm run archive -- --check              the versions to archive
 *     npm run archive -- <version>            builds its archive
 *     npm run archive -- <version> --remove   removes it from the site
 *
 * The archive (.archives/numahop-docs-<version>.tar.gz) holds:
 * - site/: the english site of the version alone, to open with any static
 *   server (`npx http-server site`), not indexed, with an "archived" banner;
 * - sources/: its pages, sidebar, reference data and PO files, to rebuild it
 *   or its translations.
 *
 * --remove deletes these files from the repository and adds the version to
 * archived-versions.json (listed on the archives page with its download).
 * The monthly workflow .github/workflows/archive.yml runs the three steps and
 * opens a pull request.
 */
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {parseArgs} from 'node:util';

import {
  archivedVersions,
  docsDirectory,
  latestVersion,
  referenceDirectory,
  releasedVersions,
  ROOT,
} from './versions.mjs';

export const ARCHIVE_AFTER_MONTHS = 24;
const REPOSITORY = 'NumaHOP/TechnicalDocumentation';
const OUTPUT = path.join(ROOT, '.archives');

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

/** Release month of a version: "26.09" -> 2026-09. */
function releaseDate(version) {
  const [year, month] = version.split('.').map(Number);
  return new Date(Date.UTC(2000 + year, month - 1, 1));
}

/** The versions released more than ARCHIVE_AFTER_MONTHS ago, oldest first. */
function dueVersions(today) {
  return releasedVersions()
    .filter((version) => version !== latestVersion())
    .filter((version) => {
      const limit = releaseDate(version);
      limit.setUTCMonth(limit.getUTCMonth() + ARCHIVE_AFTER_MONTHS);
      return limit <= today;
    })
    .reverse();
}

const assetName = (version) => `numahop-docs-${version}.tar.gz`;
export const assetUrl = (version) =>
  `https://github.com/${REPOSITORY}/releases/download/archive-${version}/${assetName(version)}`;

/** The files of a version in the repository, relative to the root. */
function versionFiles(version) {
  const languages = fs.readdirSync(path.join(ROOT, 'po'));
  return [
    docsDirectory(version),
    `versioned_sidebars/version-${version}-sidebars.json`,
    referenceDirectory(version),
    ...languages.map((lang) => `po/${lang}/${docsDirectory(version)}`),
    ...fs
      .readdirSync(path.join(ROOT, 'i18n'))
      .map((lang) => `i18n/${lang}/docusaurus-plugin-content-docs/version-${version}.json`),
  ].filter((file) => fs.existsSync(path.join(ROOT, file)));
}

function build(version) {
  const work = path.join(OUTPUT, version);
  fs.rmSync(work, {recursive: true, force: true});
  fs.mkdirSync(work, {recursive: true});

  // The english site of the version alone (see DOCS_ARCHIVE in the config).
  const env = {DOCS_VERSIONS: version, DOCS_ARCHIVE: version};
  run(process.execPath, [path.join(ROOT, 'build_scripts/docs.mjs'), 'generate'], env);
  run(
    process.execPath,
    [
      require.resolve('@docusaurus/core/bin/docusaurus.mjs'),
      'build',
      '--locale',
      'en',
      '--out-dir',
      path.join(work, 'site'),
    ],
    env,
  );

  // The sources, without the generated pages (they are in the site).
  for (const file of versionFiles(version)) {
    fs.cpSync(path.join(ROOT, file), path.join(work, 'sources', file), {
      recursive: true,
      filter: (source) =>
        !/[\\/](?:database[\\/]schema[\\/](?:tables|_schema\.json)|code[\\/]api[\\/](?:openapi|_openapi\.json))$/.test(
          source,
        ),
    });
  }
  fs.writeFileSync(
    path.join(work, 'README.txt'),
    `NumaHOP ${version} developer manual, archived ${new Date().toISOString().slice(0, 10)}.

site/     the english documentation of NumaHOP ${version}, to open with a static
          server, for example: npx http-server site (then http://localhost:8080/)
sources/  its pages, sidebar, reference data and translations (PO files),
          from https://github.com/${REPOSITORY}
`,
  );
  const archive = path.join(OUTPUT, assetName(version));
  run('tar', ['-czf', archive, '-C', work, 'README.txt', 'site', 'sources']);
  fs.rmSync(work, {recursive: true, force: true});
  console.log(`${path.relative(ROOT, archive)}: ${(fs.statSync(archive).size / 2 ** 20).toFixed(1)} MB`);
}

function remove(version) {
  for (const file of versionFiles(version)) {
    fs.rmSync(path.join(ROOT, file), {recursive: true, force: true});
  }
  // Generated pages of the version.
  for (const lang of fs.readdirSync(path.join(ROOT, 'i18n'))) {
    fs.rmSync(path.join(ROOT, 'i18n', lang, 'docusaurus-plugin-content-docs', `version-${version}`), {
      recursive: true,
      force: true,
    });
  }
  const versions = releasedVersions().filter((released) => released !== version);
  fs.writeFileSync(path.join(ROOT, 'versions.json'), `${JSON.stringify(versions, null, 2)}\n`);
  const archived = [
    ...archivedVersions().filter((entry) => entry.version !== version),
    {
      version,
      released: releaseDate(version).toISOString().slice(0, 7),
      archived: new Date().toISOString().slice(0, 10),
      asset: assetUrl(version),
    },
  ].sort((a, b) => b.released.localeCompare(a.released));
  fs.writeFileSync(
    path.join(ROOT, 'archived-versions.json'),
    `${JSON.stringify(archived, null, 2)}\n`,
  );
  console.log(`${version} removed from the site, listed in archived-versions.json.`);
}

const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {
    check: {type: 'boolean', default: false},
    remove: {type: 'boolean', default: false},
    // The date of the check, for tests (YYYY-MM-DD).
    today: {type: 'string'},
  },
});

if (values.check) {
  const due = dueVersions(values.today ? new Date(values.today) : new Date());
  console.log(due.length ? due.join('\n') : `No version to archive (after ${ARCHIVE_AFTER_MONTHS} months).`);
  // For the workflow.
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `versions=${due.join(' ')}\n`);
  }
} else {
  const [version] = positionals;
  if (!version) fail('Usage: npm run archive -- --check | <version> [--remove]');
  if (!releasedVersions().includes(version)) fail(`${version} is not a released version of the site.`);
  if (version === latestVersion()) fail(`${version} is the latest release, it is not archived.`);
  if (values.remove) remove(version);
  else build(version);
}
