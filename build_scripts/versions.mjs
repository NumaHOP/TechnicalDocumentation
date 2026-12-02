/**
 * Versions of the documentation, one per NumaHOP release, and where their
 * files are.
 *
 * - "next": the unreleased documentation (NumaHOP master), in docs/;
 * - the released versions (versions.json, newest first, written by
 *   `docusaurus docs:version`), in versioned_docs/version-<version>/;
 * - the archived versions (archived-versions.json), removed from the site.
 *
 * The reference data a version is generated from (database dumps, OpenAPI
 * specification) is in reference/<version>/.
 *
 * DOCS_VERSIONS selects the versions to generate and build: "all" (default),
 * "latest" (the latest release), "next", or a comma separated list
 * ("26.09,next").
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const NEXT = 'next';

function readJson(file, fallback) {
  const full = path.join(ROOT, file);
  return fs.existsSync(full) ? JSON.parse(fs.readFileSync(full, 'utf8')) : fallback;
}

/** The released versions, newest first. */
export function releasedVersions() {
  return readJson('versions.json', []);
}

/** The archived versions: [{version, released, archived, asset}]. */
export function archivedVersions() {
  return readJson('archived-versions.json', []);
}

/** The latest release, "next" before the first one. */
export function latestVersion() {
  return releasedVersions()[0] ?? NEXT;
}

/** Directory of the pages of a version, relative to the root. */
export function docsDirectory(version) {
  return version === NEXT ? 'docs' : `versioned_docs/version-${version}`;
}

/** Directory of the reference data of a version, relative to the root. */
export function referenceDirectory(version) {
  return `reference/${version}`;
}

/** Name of a version in the docs plugin ("current" for next). */
export function pluginVersionName(version) {
  return version === NEXT ? 'current' : version;
}

/** The selected versions ("next" first, then the releases, newest first). */
export function selectedVersions(selection = process.env.DOCS_VERSIONS || 'all') {
  const all = [NEXT, ...releasedVersions()];
  if (selection === 'all') return all;
  if (selection === 'latest') return [latestVersion()];
  const versions = selection.split(',').map((version) => version.trim()).filter(Boolean);
  const unknown = versions.filter((version) => !all.includes(version));
  if (unknown.length) {
    throw new Error(
      `DOCS_VERSIONS: unknown version(s) ${unknown.join(', ')} (known: all, latest, ${all.join(', ')})`,
    );
  }
  return all.filter((version) => versions.includes(version));
}
