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
| `build_scripts/i18n/`      | PO extraction and translated pages generation (mdpo).           |
| `schema/`                  | MariaDB XML dumps the database schema pages are generated from. |
| `build_scripts/db_schema/` | Database schema pages generation.                               |
| `src/components/DbSchema/` | Components displaying the database schema.                      |
| `developper_manual/`       | API scraper and old schemaspy tooling (not migrated).           |

## Dependencies

### Building (required)

- node >= 20 (CI uses node 24)
- npm
- python 3.11 with [mdpo](https://github.com/mondeja/mdpo) (generates the translated pages)

```bash
npm ci        # or: just install
python3.11 -m venv .venv && .venv/bin/pip install -r build_scripts/i18n/requirements.txt
```

mdpo depends on pymd4c, which only ships wheels up to python 3.11. With a
newer python it is compiled from source and needs the md4c library.

### Developping

Most dependencies are optional depending on the task at hand.

For updating the old database schemaspy (replaced by the schema pages):
- A running NumaHOP instance.
- mariadb-j-connector jarfile (provided in `vendor`)
- OpenJdk17
- schemaspy jarfile (provided in `vendor`)
- curl

For updating the api section:
- python3 with the `tree_sitter`, and `tree_sitter_language_pack` libraries.
- A check-out of the nuamahop source.

For updating the translations:
- gettext (`msgmerge` marks the changed messages as fuzzy).

For running the scripts:
- bash
- just (optional)

## Building and consulting offline.

```bash
just build    # npm run build, output in ./build
just open     # build then serve every locale on http://localhost:3000/Documentation/
```

To watch changes and rebuild on the fly (only one locale at a time in dev mode):
```bash
just serve      # english
just serve fr   # french
```

## Graphs

Graphs are written in [mermaid](https://mermaid.js.org/) directly inside the
markdown pages using a ` ```mermaid ` code block. They are rendered by
`@docusaurus/theme-mermaid`, no compilation step is needed.

## Database schema.

The pages of `docs/database/schema/` document the tables, columns, indexes and
foreign keys of the database. They are generated from two MariaDB XML dumps of
a database created by the Liquibase changelogs of a NumaHOP release (26.09 for
now):

| File                      | Command                                                     |
|---------------------------|-------------------------------------------------------------|
| `schema/schema.xml`       | `mariadb-dump --xml --no-data numahop`                      |
| `schema/foreign_keys.xml` | `mariadb --xml numahop < build_scripts/db_schema/foreign_keys.sql` |

`mariadb-dump --xml` doesn't export the foreign keys, hence the second file.

`just generate-schema` (run by `just build` and `just serve`) writes
`docs/database/schema/_schema.json` and a page per table in
`docs/database/schema/tables/`. These files are not versioned. The other
pages (`index.mdx`, `relationships.mdx`, `order.mdx`) are versioned: their
front matter is translated in the PO files, their content is displayed by the
components of `src/components/DbSchema/`.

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
- `scraped-api.md` is produced by the python script in
  `developper_manual/scripts/grep_api` from a checkout of the NumaHOP source:

  ```bash
  NH_SOURCE_PATH=/path/to/numahop just update-include
  ```
- `open-api.md` is a cached page, its generator is not part of this repository.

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
| _(none)_        | Page text: headings, paragraphs, lists, tables (extracted by mdpo). |
| `front-matter`  | `title`, `sidebar_label` and `description` of the front matter.     |
| `mermaid`       | Labels of the mermaid flowcharts: nodes, subgraphs and edges.       |

Code blocks and HTML blocks are not translated. Pages starting with
`<!-- i18n:skip -->` (the generated API pages) are copied as is. Only the front
matter of the MDX pages is translated, their body is copied as is.

Mermaid labels are found by `build_scripts/i18n/mermaid_labels.py`, which only
supports flowcharts. Write the labels of a diagram in english; a translated
label containing special characters is quoted automatically.

The UI strings stay in the Docusaurus json files. After adding a sidebar entry, a navbar item or a `<Translate>` string, run
`just write-translations` to add the new keys to the json files.
