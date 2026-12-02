# Numahop technical documentation.

This documentation is built with [Docusaurus](https://docusaurus.io/).
Note: This documentation is very incomplete and in its early stages.

The user documentation is no longer maintained here.

## Layout

| Path                       | Content                                                         |
|----------------------------|-----------------------------------------------------------------|
| `docs/`                    | Developer manual (served under `/developer/`).                  |
| `release-notes/`           | Release notes (served under `/release-notes/`).                 |
| `po/fr/`                   | French translations of the pages (gettext PO files).            |
| `i18n/fr/`                 | French UI strings; the translated pages are generated here.     |
| `static/`                  | Images and the old PDF manuals.                                 |
| `src/`                     | Landing page, theme CSS and the mdbook compatibility plugin.    |
| `sidebars.ts`              | Sidebar of the developer manual.                                |
| `sidebars-release-notes.ts`| Sidebar of the release notes, add new releases here.            |
| `build_scripts/i18n/`      | PO extraction and translated pages generation.                  |
| `reference/<version>/`     | Reference data of a NumaHOP version: database dumps, OpenAPI.   |
| `versioned_docs/`, `versioned_sidebars/`, `versions.json` | Released versions of the manual (see Versions). |
| `build_scripts/db_schema/` | Database schema pages generation.                               |
| `build_scripts/versions.mjs`, `docs.mjs` | Versions of the manual, generation then build of the selected ones. |
| `src/components/DbSchema/` | Components displaying the database schema.                      |
| `developper_manual/`       | API scraper (`just update-include`).                            |

## Dependencies

### Building (required)

- node >= 20 (CI uses node 24)
- npm

```bash
npm ci        # or: just install
```

Everything runs with npm: `npm run build` and `npm start` first generate the
database schema, OpenAPI and translated pages (`npm run generate`). The
`justfile` only holds shortcuts to the npm scripts, [just](https://just.systems)
is optional.

| npm script                                  | just shortcut                | Does                                            |
|---------------------------------------------|------------------------------|-------------------------------------------------|
| `npm run build`                             | `just build`                 | Generate then build every locale in `./build`   |
| `npm run build:latest`                      | `just build latest`          | Same, latest release only                       |
| `npm start -- --locale fr`                  | `just serve fr`              | Generate then serve one locale with live reload |
| `npm run serve`                             | `just open` (builds first)   | Serve the production build                      |
| `npm run extract-translations -- fr`        | `just extract-translations`  | Update `po/fr/` from the english pages          |
| `npm run generate-translations -- fr`       | `just generate-translations` | Write the french pages in `i18n/fr/`            |
| `npm run generate-schema`                   | `just generate-schema`       | Write the database schema pages                 |
| `npm run generate-api`                      | `just generate-api`          | Write the OpenAPI pages                         |
| `npm run write-translations -- --locale fr` | `just write-translations`    | Add the new UI strings to the json files        |
| `npm run update-include`                    | `just update-include`        | Scrape the API from `$NH_SOURCE_PATH` (bash)    |
| `npm run typecheck`                         |                              | Generate then type check                        |

### Developping

For updating the api section: a check-out of the NumaHOP source.

## Building and consulting offline.

```bash
just build    # npm run build, output in ./build
just open     # build then serve every locale on http://localhost:3000/TechnicalDocumentation/
```

To watch changes and rebuild on the fly (only one locale at a time in dev mode):
```bash
just serve      # english
just serve fr   # french
```

## Versions.

The developer manual has a version per NumaHOP release
([Docusaurus versioning](https://docusaurus.io/docs/versioning)); the release
notes are not versioned.

| Version         | Pages                                | Address                  |
|-----------------|--------------------------------------|--------------------------|
| Next (master)   | `docs/`                              | `/developer/next/`, "unreleased" banner, not indexed |
| Latest release  | `versioned_docs/version-<YY.MM>/`    | `/developer/`            |
| Older releases  | `versioned_docs/version-<YY.MM>/`    | `/developer/<YY.MM>/`    |

Edit `docs/`: it becomes the next release. Each version has its reference data
in `reference/<version>/` (`schema.xml`, `foreign_keys.xml`, `api.json`, see
below), its PO files in `po/<lang>/versioned_docs/version-<YY.MM>/` and its
sidebar in `versioned_sidebars/`.

Build only some versions with `--versions` (or `DOCS_VERSIONS`): `all`
(default of `npm run build`), `latest` (`npm run build:latest`, `just build
latest`), `next` (default of `npm start`) or a list (`26.09,next`).

### Releasing a version

At a NumaHOP release, update `reference/next/` with the data of the release
(or add `reference/<YY.MM>/`), then:

```bash
npm run release -- 26.09 --numahop /path/to/numahop   # checkout at the tag v26.09
```

It freezes `docs/` as the version (pages, sidebar, translations of the UI
and of the pages), scrapes the API of the checkout and makes the version the
default one. Add the release notes page, build and commit.

### Backporting a page

The documentation is not dense: a page fixed in `docs/` can be copied to the
released versions, with its translations:

```bash
npm run backport -- docs/install/config.md --dry-run   # the differences
npm run backport -- docs/install/config.md             # down to the oldest version
npm run backport -- docs/install/config.md --to 26.09  # down to 26.09
just backport docs/install/config.md 26.09
```

Translate the page first (`npm run extract-translations`, then the PO file):
its PO file is copied too. A page missing from a version is not added, the
links to pages missing from a version are reported, the generated pages
(schema, OpenAPI) and the scraped API are refused: they come from the
reference data of each version.

### Archiving the old versions

The versions released more than 24 months ago (`ARCHIVE_AFTER_MONTHS` in
`build_scripts/archive.mjs`), never the latest release, are removed from the
site and kept as downloads. The monthly workflow `.github/workflows/archive.yml`
does it and opens a pull request (enable "Allow GitHub Actions to create and
approve pull requests" in the Actions settings):

```bash
npm run archive -- --check              # the versions to archive
npm run archive -- 24.03                # .archives/numahop-docs-24.03.tar.gz
npm run archive -- 24.03 --remove       # removes it from the site
```

An archive holds the english site of the version alone (`site/`, not indexed,
with an "archived" banner, to open with any static server:
`npx http-server site`) and its sources with their PO files (`sources/`). It
is published as the release `archive-<version>` of the repository and listed
in `archived-versions.json`, displayed by the page `/archives` (linked from the
version dropdown).

## Graphs

Graphs are written in [mermaid](https://mermaid.js.org/) directly inside the
markdown pages using a ` ```mermaid ` code block. They are rendered by
`@docusaurus/theme-mermaid`, no compilation step is needed.

## Database schema.

The pages of `docs/database/schema/` document the tables, columns, indexes and
foreign keys of the database. They are generated, for each version of the
manual, from two MariaDB XML dumps of a database created by the Liquibase
changelogs of its NumaHOP version, in `reference/<version>/`:

| File                      | Command                                                     |
|---------------------------|-------------------------------------------------------------|
| `schema.xml`              | `mariadb-dump --xml --no-data numahop`                      |
| `foreign_keys.xml`        | `mariadb --xml numahop < build_scripts/db_schema/foreign_keys.sql` |

`mariadb-dump --xml` doesn't export the foreign keys, hence the second file.

`just generate-schema` (run by `just build` and `just serve`) writes
`docs/database/schema/_schema.json` and a page per table in
`docs/database/schema/tables/`. These files are not versioned. The other
pages (`index.mdx`, `relationships.mdx`, `order.mdx`) are versioned: their
front matter is translated in the PO files, their content is displayed by the
components of `src/components/DbSchema/`. Each page imports the `_schema.json`
of its folder and gives it to the components (`SchemaProvider`, `useSchema`):
the pages of each documentation version display the schema of their version.

The overview (`index.mdx`) searches the tables, columns and foreign keys in
tabs (`?view=columns`, `?view=foreign-keys`). The pages under it are
unlisted (`unlisted: true`): out of the sidebar and the search, still in the
breadcrumbs. The "Unlisted page" banner is removed by
`src/theme/ContentVisibility/Unlisted/` (they stay `noindex`).

Only the data and the diagrams are not translated: the interface of the pages
is translated with the UI strings (`i18n/fr/code.json`, keys `dbSchema.*`), so
the table and column names never appear in the PO files. The relationships
diagrams are mermaid entity relationship diagrams built from the data in the
browser (1 and 2 degrees for each table, and one for the whole database).
The diagrams of a table only display the foreign keys leading away from it,
with the ELK layout (`@mermaid-js/layout-elk`, loaded by
`@docusaurus/theme-mermaid` when installed). `@docusaurus/theme-mermaid` 3.10
declares the version for mermaid 11 as peer dependency, the `overrides` of
`package.json` accepts the one for mermaid 12: remove it once Docusaurus
declares `^1.0.0`.

The filters of the tables keep the rows having every word in one of their
cells. Unless a column is sorted, the rows are ranked: first the matches in the
columns of highest `weight` (column name, then table name), then the whole
names, the starts of words (separated by `_` or `.`) and the other matches
(`FilterableTable.tsx`).

Hovering a relationship (line or label) or a table highlights it and dims the
others (a toolbar button of the diagrams disables it, the choice is stored in
the browser), clicking the title of a table opens its page (`src/components/DbSchema/highlight.ts`
and `common.tsx`). Both rely on the ids of the mermaid 12 SVG: check them when
upgrading mermaid.

The explorer (`explorer.mdx`, `Explorer.tsx`) displays the selected table,
the tables at one foreign key from it and the pinned tables, with the
relationships of the selected and pinned tables. Clicking a table selects it,
the button on the top left corner of a table pins it (`pins.ts` adds it to the
mermaid SVG), right-clicking it opens a menu: its page, exploring from it, its
pin (`TableMenu.tsx`). Its state is in the query string
(`?table=lot_lot&pinned=doc_unit`): the views can be shared, the browser
history goes back to the previous tables.

The insertion order (`order.mdx`) lists the parents before their children,
level by level; the deletion order is the reverse one. A cycle of foreign keys
is broken on the nullable foreign keys of the table the most others wait for,
these foreign keys are listed on the page (`insertionOrder` in `data.ts`).

## Generated documentation.

The API pages in `docs/code/api/` are generated:
- `scraped-api.md` is produced by `developper_manual/scripts/grep_api/index.mjs`
  (tree-sitter java grammar, run with `web-tree-sitter`) from a checkout of the
  NumaHOP source, before or after the renaming of its java package. Its links
  to the implementations point to the scraped revision of NumaHOP (the tag of
  the checkout, else its commit; `npm run scrape-api -- <source> -o <file> --ref
  <ref>` to choose it): scrape a release tag, the paths change between versions.

  ```bash
  NH_SOURCE_PATH=/path/to/numahop just update-include
  ```
- the OpenAPI pages (`docs/code/api/openapi/`, not versioned) are generated by
  [docusaurus-plugin-openapi-docs](https://github.com/PaloAltoNetworks/docusaurus-openapi-docs)
  from `reference/<version>/api.json`, the specification generated by
  NumaHOP (springdoc): `just generate-api` (run by `just build` and
  `just serve`). `build_scripts/openapi` prepares the specification: it names
  the tags of the controllers ("Doc unit"), displays the schemas one level deep
  (their references are circular, the plugin would never end) and makes the
  operation ids unique. `open-api.mdx` lists the modules. The generated pages
  are not translated.

These pages were written for mdbook. The remark plugin
`src/remark/mdbook-compat.js` adapts them at build time (extra `#` titles and
same-page anchors), so the generator does not need to change.

## Translations.

The default language is english: the english pages are the source of the
translations. The translations of the pages are stored in gettext PO files, one
per page, and the translated pages are generated before the Docusaurus build.

```
docs/**/*.md ──(just extract-translations)──► po/fr/docs/**/*.po ──► translators
docs/**/*.md + po/fr ──(just generate-translations)──► i18n/fr/.../current/**/*.md ──► docusaurus build
```

| What                         | Where                                                          |
|------------------------------|----------------------------------------------------------------|
| Developer manual pages       | `po/fr/docs/`                                                  |
| Release notes pages          | `po/fr/release-notes/`                                         |
| Sidebar labels               | `i18n/fr/docusaurus-plugin-content-docs*/current.json`         |
| Navbar, footer, landing page | `i18n/fr/docusaurus-theme-classic/*.json`, `i18n/fr/code.json` |

### Workflow

1. Edit the english page.
2. `just extract-translations` updates the PO files: new messages are added,
   changed ones are marked `fuzzy` with the previous english text (`#|` lines).
3. Translate with any gettext tool (Poedit, Lokalize, Weblate...) and remove
   the `fuzzy` flag once a message is reviewed.
4. `just build` (or `just serve fr`) generates the translated pages.

Untranslated and `fuzzy` messages are displayed in english, so an outdated
translation is never published. The generated pages in `i18n/fr/**/current/`
are not versioned: do not edit them.

### What gets translated

| Message context | Content                                                             |
|-----------------|---------------------------------------------------------------------|
| _(none)_        | Page text: headings, paragraphs, lists, tables.                     |
| `front-matter`  | `title`, `sidebar_label` and `description` of the front matter.     |
| `mermaid`       | Labels of the mermaid flowcharts: nodes, subgraphs and edges.       |

Code blocks and HTML blocks are not translated. Pages starting with
`<!-- i18n:skip -->` (the generated API pages) are copied as is. Only the front
matter of the MDX pages is translated, their body is copied as is.

The page text is extracted by `build_scripts/i18n/md2po.mjs`, which keeps the
messages and references written by mdpo, used until now: the messages are
normalized (emphasis `*`, strong `**`, `<url>` links whose text is the URL,
`[text][ref]` links to a reference definition) and the link reference
definitions are added as fuzzy messages. `build_scripts/i18n/po.mjs` merges the
PO files like `msgmerge --previous`. The translated pages keep the layout of the
english page: each translated message replaces the content of its block.

Mermaid labels are found by `build_scripts/i18n/mermaid.mjs`, which only
supports flowcharts. Write the labels of a diagram in english; a translated
label containing special characters is quoted automatically.

The UI strings stay in the Docusaurus json files. After adding a sidebar entry, a navbar item or a `<Translate>` string, run
`just write-translations` to add the new keys to the json files.
