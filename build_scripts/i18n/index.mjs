#!/usr/bin/env node
/**
 * Gettext workflow for the Docusaurus documentation.
 *
 * The english markdown pages are the source. Their translations are stored in
 * PO files and the translated pages are generated before the Docusaurus build.
 *
 *     extract <lang>   Update po/<lang>/**\/*.po from the english pages.
 *     generate <lang>  Write the translated pages in i18n/<lang>/.
 *
 * The page text is extracted like mdpo did (md2po.mjs), the PO files keep their
 * messages. Front matter titles and mermaid labels are added to the same PO
 * files with the msgctxt "front-matter" and "mermaid".
 *
 * Only the front matter of the MDX pages is translated: their body displays
 * components, whose text is translated with the UI strings (code.json).
 *
 * Usage: node build_scripts/i18n/index.mjs extract|generate <lang>
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

import {extractMessages} from './md2po.mjs';
import * as mermaid from './mermaid.mjs';
import {formatPo, merge, newEntry, parsePo} from './po.mjs';
import {docsDirectory, NEXT, selectedVersions} from '../versions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Source directory -> directory of its translated pages in i18n/<lang>/: the
 * versions of the developer manual selected by DOCS_VERSIONS (see
 * build_scripts/versions.mjs) and the release notes. The PO files of a source
 * directory are in po/<lang>/<source directory>/.
 */
function sections() {
  return Object.fromEntries([
    ...selectedVersions().map((version) => [
      docsDirectory(version),
      `docusaurus-plugin-content-docs/${version === NEXT ? 'current' : `version-${version}`}`,
    ]),
    ['release-notes', 'docusaurus-plugin-content-docs-release-notes/current'],
  ]);
}

// Pages starting with this comment are copied without translation
// (used by the generated API pages).
const SKIP_MARKER = '<!-- i18n:skip -->';

const FRONT_MATTER_KEYS = ['title', 'sidebar_label', 'description'];
const CTXT_FRONT_MATTER = 'front-matter';
const CTXT_MERMAID = 'mermaid';

// Order of the header fields written by polib.
const METADATA_ORDER = [
  'Project-Id-Version',
  'Report-Msgid-Bugs-To',
  'POT-Creation-Date',
  'PO-Revision-Date',
  'Last-Translator',
  'Language-Team',
  'Language',
  'MIME-Version',
  'Content-Type',
  'Content-Transfer-Encoding',
  'Plural-Forms',
];

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** [front matter including its '---' lines, body] */
function splitFrontMatter(markdown) {
  if (markdown.startsWith('---\n')) {
    const end = markdown.indexOf('\n---\n', 4);
    if (end !== -1) return [markdown.slice(0, end + 5), markdown.slice(end + 5)];
  }
  return ['', markdown];
}

/** [key, value, line number] of the translatable keys. */
function frontMatterEntries(frontMatter) {
  const entries = [];
  frontMatter.split('\n').forEach((line, index) => {
    const separator = line.indexOf(':');
    if (separator === -1) return;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (FRONT_MATTER_KEYS.includes(key) && value) entries.push([key, value, index + 1]);
  });
  return entries;
}

function translateFrontMatter(frontMatter, translations) {
  const lines = frontMatter.split('\n');
  for (const [key, value, number] of frontMatterEntries(frontMatter)) {
    const translation = translations.get(`${CTXT_FRONT_MATTER}\u0000${value}`);
    if (translation) lines[number - 1] = `${key}: ${translation}`;
  }
  return lines.join('\n');
}

/** [section, path relative to the section] of every page, sorted. */
export function sourcePages() {
  const pages = [];
  for (const section of Object.keys(sections())) {
    const files = fs
      .readdirSync(path.join(ROOT, section), {recursive: true})
      .filter((file) => ['.md', '.mdx'].includes(path.extname(file)))
      .map((file) => file.split(path.sep).join('/'))
      // Sorted like Python's pathlib paths: by path components.
      .sort((a, b) => {
        const [x, y] = [a.split('/'), b.split('/')];
        for (let i = 0; i < Math.min(x.length, y.length); i++) {
          if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
        }
        return x.length - y.length;
      });
    pages.push(...files.map((file) => [section, file]));
  }
  return pages;
}

// Directories of generated pages in the versions of the manual, copied
// without translation.
const GENERATED = [
  // docusaurus-plugin-openapi-docs (npm run generate-api)
  'code/api/openapi/',
];

const isSkipped = (markdown, page) =>
  markdown.trimStart().startsWith(SKIP_MARKER) ||
  GENERATED.some((directory) => page.startsWith(directory));

const poPath = (lang, section, page) =>
  path.join(ROOT, 'po', lang, section, page.replace(/\.mdx?$/, '.po'));

/** The PO template of a page: text, front matter and diagrams. */
export function buildTemplate(section, page) {
  const source = `${section}/${page}`;
  const [frontMatter, fullBody] = splitFrontMatter(read(source));
  const offset = frontMatter.split('\n').length - 1;
  const body = page.endsWith('.mdx') ? '' : fullBody;

  const entries = [];
  const find = (msgid, msgctxt) =>
    entries.find((entry) => entry.msgid === msgid && entry.msgctxt === msgctxt);
  // The first occurrence of a text message only, like md2po.
  for (const message of extractMessages(body, source)) {
    if (find(message.msgid, null)) continue;
    entries.push(
      newEntry({
        msgid: message.msgid,
        msgstr: message.msgstr,
        flags: message.fuzzy ? ['fuzzy'] : [],
        occurrences: [message.occurrence],
      }),
    );
  }
  const add = (msgid, msgctxt, line, comment) => {
    let entry = find(msgid, msgctxt);
    if (!entry) {
      entry = newEntry({msgid, msgctxt, comment: [comment]});
      entries.push(entry);
    }
    entry.occurrences.push(`${source}:${line}`);
  };
  for (const [key, value, line] of frontMatterEntries(frontMatter)) {
    add(value, CTXT_FRONT_MATTER, line, `front matter: ${key}`);
  }
  for (const [msgid, line, diagram] of mermaid.extract(body)) {
    add(msgid, CTXT_MERMAID, line + offset, diagram);
  }
  return entries;
}

function orderMetadata(metadata) {
  const keys = Object.keys(metadata).sort((a, b) => {
    const [x, y] = [METADATA_ORDER.indexOf(a), METADATA_ORDER.indexOf(b)];
    return (x === -1 ? Infinity : x) - (y === -1 ? Infinity : y);
  });
  return Object.fromEntries(keys.map((key) => [key, metadata[key]]));
}

function extract(lang) {
  const expected = new Set();
  for (const [section, page] of sourcePages()) {
    if (isSkipped(read(`${section}/${page}`), page)) continue;
    const template = buildTemplate(section, page);
    if (!template.length) continue; // MDX page without title
    const target = poPath(lang, section, page);
    const relative = path.relative(ROOT, target);
    expected.add(target);
    fs.mkdirSync(path.dirname(target), {recursive: true});

    if (!fs.existsSync(target)) {
      const metadata = orderMetadata({
        'Content-Type': 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding': '8bit',
        Language: lang,
      });
      fs.writeFileSync(target, formatPo({metadata, entries: template}));
      console.log(`created ${relative}`);
      continue;
    }
    const merged = merge(parsePo(fs.readFileSync(target, 'utf8')), template);
    fs.writeFileSync(target, formatPo(merged));
    console.log(`updated ${relative}`);
  }

  // The PO files of the extracted sections only.
  const existing = Object.keys(sections()).flatMap((section) => {
    const poRoot = path.join(ROOT, 'po', lang, section);
    return fs.existsSync(poRoot)
      ? fs
          .readdirSync(poRoot, {recursive: true})
          .filter((file) => file.endsWith('.po'))
          .map((file) => path.join(poRoot, file))
      : [];
  });
  for (const orphan of existing.filter((file) => !expected.has(file)).sort()) {
    console.log(`warning: ${path.relative(ROOT, orphan)} has no source page anymore`);
  }
}

/** Map "<msgctxt>\0<msgid>" -> msgstr of the usable translations. */
function loadTranslations(file) {
  if (!fs.existsSync(file)) return new Map();
  return new Map(
    parsePo(fs.readFileSync(file, 'utf8'))
      .entries.filter((entry) => entry.msgstr && !entry.obsolete && !entry.flags.includes('fuzzy'))
      .map((entry) => [`${entry.msgctxt ?? ''}\u0000${entry.msgid}`, entry.msgstr]),
  );
}

/**
 * The text of the page translated in place: each translated message replaces
 * the content of its block, the rest of the page is kept as it is.
 */
function translateBody(body, translations, file) {
  const text = (msgid) => translations.get(`\u0000${msgid}`);
  const replacements = [];
  for (const message of extractMessages(body, file)) {
    const translation = text(message.msgid);
    if (!translation) continue;
    if (message.range) {
      replacements.push([...message.range, translation]);
    } else {
      // A link reference definition: its line.
      const start = body.search(new RegExp(`^[ \\t]*\\[${message.msgid.slice(1).split(']')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]:`, 'm'));
      if (start === -1) continue;
      const indent = body.slice(start).match(/^[ \t]*/)[0].length;
      const end = body.indexOf('\n', start);
      replacements.push([start + indent, end === -1 ? body.length : end, translation]);
    }
  }
  let result = body;
  let limit = Infinity;
  for (const [start, end, translation] of replacements.sort((a, b) => b[0] - a[0])) {
    if (end > limit) continue; // overlapping
    result = result.slice(0, start) + translation + result.slice(end);
    limit = start;
  }
  return result;
}

function translatePage(markdown, translations, mdx, file) {
  const [frontMatter, body] = splitFrontMatter(markdown);
  const translatedFrontMatter = translateFrontMatter(frontMatter, translations);
  if (mdx) return translatedFrontMatter + body;
  const labels = new Map(
    [...translations]
      .filter(([key]) => key.startsWith(`${CTXT_MERMAID}\u0000`))
      .map(([key, value]) => [key.slice(CTXT_MERMAID.length + 1), value]),
  );
  return translatedFrontMatter + mermaid.translate(translateBody(body, translations, file), labels);
}

function generate(lang) {
  const translated = sections();
  for (const [section, directory] of Object.entries(translated)) {
    const target = path.join(ROOT, 'i18n', lang, directory);
    fs.rmSync(target, {recursive: true, force: true});
    // The other files, which the pages may require (the data of the OpenAPI
    // pages).
    fs.cpSync(path.join(ROOT, section), target, {
      recursive: true,
      filter: (file) =>
        fs.statSync(file).isDirectory() || !['.md', '.mdx'].includes(path.extname(file)),
    });
  }
  for (const [section, page] of sourcePages()) {
    const source = `${section}/${page}`;
    const markdown = read(source);
    const target = path.join(ROOT, 'i18n', lang, translated[section], page);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    const translations = isSkipped(markdown, page)
      ? new Map()
      : loadTranslations(poPath(lang, section, page));
    // Untranslated pages are copied too: links from translated pages to them
    // must resolve inside the locale.
    fs.writeFileSync(
      target,
      translations.size
        ? translatePage(markdown, translations, page.endsWith('.mdx'), source)
        : markdown,
    );
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, lang] = process.argv.slice(2);
  if (!['extract', 'generate'].includes(command) || !lang) {
    console.error('Usage: node build_scripts/i18n/index.mjs extract|generate <lang>');
    process.exit(2);
  }
  ({extract, generate})[command](lang);
}
