"""Gettext workflow for the Docusaurus documentation.

The english markdown pages are the source. Their translations are stored in
PO files and the translated pages are generated before the Docusaurus build.

    extract <lang>   Update po/<lang>/**/*.po from the english pages
                     (needs gettext's msgmerge for the fuzzy matching).
    generate <lang>  Write the translated pages in i18n/<lang>/.

Page text is handled by mdpo. Front matter titles and mermaid labels, which
mdpo doesn't understand, are added to the same PO files with the msgctxt
"front-matter" and "mermaid".

Only the front matter of the MDX pages is translated: their body displays
components, whose text is translated with the UI strings (code.json).
"""

import contextlib
import shutil
import subprocess
import sys
import tempfile
from argparse import ArgumentParser
from pathlib import Path

import polib
from mdpo.md2po import markdown_to_pofile
from mdpo.po2md import pofile_to_markdown

sys.path.insert(0, str(Path(__file__).parent))
import mermaid_labels  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]

# Source directory -> Docusaurus plugin directory in i18n/<lang>/.
SECTIONS = {
    'docs': 'docusaurus-plugin-content-docs',
    'release-notes': 'docusaurus-plugin-content-docs-release-notes',
}

# Pages starting with this comment are copied without translation
# (used by the generated API pages).
SKIP_MARKER = '<!-- i18n:skip -->'

FRONT_MATTER_KEYS = ('title', 'sidebar_label', 'description')
CTXT_FRONT_MATTER = 'front-matter'
CTXT_MERMAID = 'mermaid'

# po2md drops an HTML block when it is the last block of the document.
EOF_SENTINEL = 'MDPO-END-OF-FILE-SENTINEL'


def split_front_matter(markdown: str) -> tuple[str, str]:
    """Return (front matter including its '---' lines, body)."""
    if markdown.startswith('---\n'):
        end = markdown.find('\n---\n', 4)
        if end != -1:
            return markdown[:end + 5], markdown[end + 5:]
    return '', markdown


def front_matter_entries(front_matter: str):
    """Yield (key, value, line number) for the translatable keys."""
    for number, line in enumerate(front_matter.splitlines(), start=1):
        key, sep, value = line.partition(':')
        if sep and key.strip() in FRONT_MATTER_KEYS and value.strip():
            yield key.strip(), value.strip(), number


def translate_front_matter(front_matter: str, translations: dict) -> str:
    lines = front_matter.splitlines(keepends=True)
    for key, value, number in front_matter_entries(front_matter):
        translation = translations.get((CTXT_FRONT_MATTER, value))
        if translation:
            lines[number - 1] = f'{key}: {translation}\n'
    return ''.join(lines)


def source_pages():
    """Yield (section, path relative to the section) of every page."""
    for section in SECTIONS:
        for page in sorted((ROOT / section).rglob('*.md*')):
            if page.suffix in ('.md', '.mdx'):
                yield section, page.relative_to(ROOT / section)


def is_skipped(markdown: str) -> bool:
    return markdown.lstrip().startswith(SKIP_MARKER)


def po_path(lang: str, section: str, page: Path) -> Path:
    return ROOT / 'po' / lang / section / page.with_suffix('.po')


def build_template(section: str, page: Path) -> polib.POFile:
    """Build the PO template of a page: text, front matter and diagrams."""
    source = f'{section}/{page.as_posix()}'
    front_matter, body = split_front_matter((ROOT / source).read_text())
    offset = front_matter.count('\n')
    if page.suffix == '.mdx':
        body = ''

    # md2po names the locations after the path it is given: parse a copy of
    # the body (without front matter) stored under the same relative path.
    with tempfile.TemporaryDirectory() as tmp, contextlib.chdir(tmp):
        Path(source).parent.mkdir(parents=True, exist_ok=True)
        Path(source).write_text(body)
        template = markdown_to_pofile(source, wrapwidth=0)

    def add(msgid, msgctxt, line, comment):
        entry = template.find(msgid, msgctxt=msgctxt)
        if entry is None:
            entry = polib.POEntry(msgid=msgid, msgstr='', msgctxt=msgctxt,
                                  comment=comment)
            template.append(entry)
        entry.occurrences.append((source, str(line)))

    for key, value, line in front_matter_entries(front_matter):
        add(value, CTXT_FRONT_MATTER, line, f'front matter: {key}')
    for msgid, line, diagram in mermaid_labels.extract(body):
        add(msgid, CTXT_MERMAID, line + offset, diagram)

    template.metadata = {
        'Content-Type': 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding': '8bit',
    }
    return template


def extract(lang: str):
    if shutil.which('msgmerge') is None:
        sys.exit('msgmerge not found, please install gettext.')

    expected = set()
    for section, page in source_pages():
        if is_skipped((ROOT / section / page).read_text()):
            continue
        template = build_template(section, page)
        template.wrapwidth = 0
        if not template:
            continue  # MDX page without title
        target = po_path(lang, section, page)
        expected.add(target)
        target.parent.mkdir(parents=True, exist_ok=True)

        if not target.exists():
            template.metadata['Language'] = lang
            template.save(str(target))
            print(f'created {target.relative_to(ROOT)}')
            continue

        with tempfile.NamedTemporaryFile(suffix='.pot') as pot:
            template.save(pot.name)
            subprocess.run(
                ['msgmerge', '--quiet', '--update', '--backup=none',
                 '--no-wrap', '--previous', str(target), pot.name],
                check=True,
            )
        print(f'updated {target.relative_to(ROOT)}')

    for orphan in sorted(set((ROOT / 'po' / lang).rglob('*.po')) - expected):
        print(f'warning: {orphan.relative_to(ROOT)} has no source page anymore')


def load_translations(path: Path) -> dict:
    """Return {(msgctxt, msgid): msgstr} for the usable translations."""
    if not path.exists():
        return {}
    return {
        (entry.msgctxt, entry.msgid): entry.msgstr
        for entry in polib.pofile(str(path))
        if entry.translated() and not entry.obsolete
    }


def translate_page(markdown: str, translations: dict, mdx: bool) -> str:
    front_matter, body = split_front_matter(markdown)
    front_matter = translate_front_matter(front_matter, translations)
    if mdx:
        return front_matter + body
    body = mermaid_labels.translate(body, {
        msgid: msgstr for (ctxt, msgid), msgstr in translations.items()
        if ctxt == CTXT_MERMAID
    })

    # Give po2md only the text translations: fuzzy entries are already
    # filtered out and the other contexts are handled above.
    text_po = polib.POFile()
    for (ctxt, msgid), msgstr in translations.items():
        if ctxt not in (CTXT_FRONT_MATTER, CTXT_MERMAID):
            text_po.append(polib.POEntry(msgctxt=ctxt, msgid=msgid, msgstr=msgstr))
    with tempfile.NamedTemporaryFile(suffix='.po') as po:
        text_po.save(po.name)
        body = pofile_to_markdown(f'{body}\n\n{EOF_SENTINEL}\n', [po.name],
                                  wrapwidth=0)
    body = body.replace(EOF_SENTINEL, '').rstrip() + '\n'

    if front_matter:
        return f'{front_matter}\n{body}'
    return body


def generate(lang: str):
    for section, plugin in SECTIONS.items():
        target = ROOT / 'i18n' / lang / plugin / 'current'
        if target.exists():
            shutil.rmtree(target)

    for section, page in source_pages():
        markdown = (ROOT / section / page).read_text()
        target = ROOT / 'i18n' / lang / SECTIONS[section] / 'current' / page
        target.parent.mkdir(parents=True, exist_ok=True)

        translations = {}
        if not is_skipped(markdown):
            translations = load_translations(po_path(lang, section, page))
        # Untranslated pages are copied too: links from translated pages
        # to them must resolve inside the locale.
        target.write_text(
            translate_page(markdown, translations, page.suffix == '.mdx')
            if translations else markdown,
        )


def main():
    parser = ArgumentParser(prog='i18n', description=__doc__.split('\n\n')[0])
    parser.add_argument('command', choices=['extract', 'generate'])
    parser.add_argument('lang', help='Language code, eg: fr')
    args = parser.parse_args()
    {'extract': extract, 'generate': generate}[args.command](args.lang)


if __name__ == '__main__':
    main()
