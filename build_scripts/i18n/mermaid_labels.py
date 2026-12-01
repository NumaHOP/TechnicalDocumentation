"""Find and replace the human readable labels of mermaid flowcharts.

Mermaid has no i18n support and mdpo only handles code blocks as a whole, so
the labels are located here and translated one by one.

Supported syntax (flowcharts only):
- node shapes: id[..] id(..) id{..} id[[..]] id[(..)] id((..)) id(((..)))
  id([..]) id{{..}} id[/../] id[\..\] id[/..\] id[\../] id>..]
  with quoted ("..") or unquoted content, including subgraph titles;
- expanded node syntax: id@{ shape: .., label: ".." };
- edge labels: A -->|..| B.
Lines starting with classDef, class, style, linkStyle, click or %% are ignored.
"""

import re
from dataclasses import dataclass

MERMAID_BLOCK_RE = re.compile(
    r'^(?P<indent>[ \t]*)(?P<fence>`{3,}|~{3,})mermaid[^\n]*\n'
    r'(?P<body>.*?)'
    r'^(?P=indent)(?P=fence)[ \t]*$',
    re.MULTILINE | re.DOTALL,
)

IGNORED_LINE_RE = re.compile(
    r'^[ \t]*(?:classDef|class|style|linkStyle|click|%%)\b.*$',
    re.MULTILINE,
)

# Openers ordered so that the longest ones are tried first.
SHAPES = {
    '(((': (')))',),
    '([': ('])',),
    '[[': (']]',),
    '[(': (')]',),
    '((': ('))',),
    '{{': ('}}',),
    '[/': ('/]', '\\]'),
    '[\\': ('\\]', '/]'),
    '[': (']',),
    '(': (')',),
    '{': ('}',),
    '>': (']',),
}

NODE_RE = re.compile(
    # A node id is not preceded by a word char, '-' or '@' and does not end
    # with '-' or '=' (to avoid matching arrows like A-->B).
    r'(?<![\w@-])[A-Za-z_]\w*(?:-\w+)*'
    r'(?P<open>' + '|'.join(re.escape(o) for o in SHAPES) + r')'
)
EXPANDED_NODE_RE = re.compile(r'@\{[^}]*?\blabel:\s*"(?P<label>(?:[^"\\]|\\.)*)"')
EDGE_LABEL_RE = re.compile(r'\|(?P<label>[^|\n]+)\|')

# Characters that need the label to be quoted.
SPECIAL_CHARS_RE = re.compile(r'[\[\](){}"|<>#;:]')


@dataclass
class Label:
    """A label found in a mermaid block."""

    start: int
    end: int
    text: str
    quoted: bool

    @property
    def msgid(self) -> str:
        lines = [line.strip() for line in self.text.split('\n')]
        return '\n'.join(line for line in lines if line)


def _mask_ignored_lines(body: str) -> str:
    """Blank the lines that hold no label, keeping offsets unchanged."""
    return IGNORED_LINE_RE.sub(lambda m: ' ' * len(m.group(0)), body)


def _node_label(body: str, match: re.Match) -> Label | None:
    pos = match.end()
    closers = SHAPES[match.group('open')]
    if body.startswith('"', pos):
        end_quote = body.find('"', pos + 1)
        if end_quote == -1:
            return None
        after = end_quote + 1
        while after < len(body) and body[after] in ' \t':
            after += 1
        if not any(body.startswith(c, after) for c in closers):
            return None
        return Label(pos + 1, end_quote, body[pos + 1:end_quote], True)

    ends = [i for i in (body.find(c, pos) for c in closers) if i != -1]
    if not ends:
        return None
    end = min(ends)
    text = body[pos:end]
    if re.search(r'[\[\](){}"|]', text):
        return None
    return Label(pos, end, text, False)


def find_labels(body: str) -> list[Label]:
    """Return the labels of a mermaid block body ordered by position."""
    masked = _mask_ignored_lines(body)
    labels: list[Label] = []
    taken: list[tuple[int, int]] = []

    def add(label: Label | None):
        if label is None or not label.msgid:
            return
        if any(s <= label.start < e for s, e in taken):
            return
        labels.append(label)
        taken.append((label.start, label.end))

    for match in NODE_RE.finditer(masked):
        add(_node_label(masked, match))
    for match in EXPANDED_NODE_RE.finditer(masked):
        add(Label(match.start('label'), match.end('label'), match.group('label'), True))
    for match in EDGE_LABEL_RE.finditer(masked):
        add(Label(match.start('label'), match.end('label'), match.group('label'), False))

    return sorted(labels, key=lambda label: label.start)


def iter_blocks(markdown: str):
    """Yield (body_start_offset, body) for each mermaid block."""
    for match in MERMAID_BLOCK_RE.finditer(markdown):
        yield match.start('body'), match.group('body')


def extract(markdown: str) -> list[tuple[str, int, str]]:
    """Return (msgid, line number, diagram description) for each label."""
    result = []
    for number, (offset, body) in enumerate(iter_blocks(markdown), start=1):
        for label in find_labels(body):
            line = markdown.count('\n', 0, offset + label.start) + 1
            result.append((label.msgid, line, f'mermaid diagram {number}'))
    return result


def _render(label: Label, translation: str) -> str:
    original = label.text
    leading = original[:len(original) - len(original.lstrip())]
    trailing = original[len(original.rstrip()):]
    if label.quoted:
        return leading + translation.replace('"', '#quot;') + trailing
    if SPECIAL_CHARS_RE.search(translation):
        # The caller only replaces the inside of the shape: quote it.
        return '"' + translation.replace('"', '#quot;') + '"'
    return leading + translation + trailing


def translate(markdown: str, translations: dict[str, str]) -> str:
    """Replace the labels of every mermaid block using translations."""
    replacements = []
    for offset, body in iter_blocks(markdown):
        for label in find_labels(body):
            translation = translations.get(label.msgid)
            if translation:
                replacements.append((offset + label.start, offset + label.end,
                                     _render(label, translation)))
    for start, end, text in sorted(replacements, reverse=True):
        markdown = markdown[:start] + text + markdown[end:]
    return markdown
