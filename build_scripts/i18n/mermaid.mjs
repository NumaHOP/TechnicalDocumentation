/**
 * Find and replace the human readable labels of mermaid flowcharts.
 *
 * Mermaid has no i18n support and the markdown extraction only handles code
 * blocks as a whole, so the labels are located here and translated one by
 * one.
 *
 * Supported syntax (flowcharts only):
 * - node shapes: id[..] id(..) id{..} id[[..]] id[(..)] id((..)) id(((..)))
 *   id([..]) id{{..}} id[/../] id[\..\] id[/..\] id[\../] id>..]
 *   with quoted ("..") or unquoted content, including subgraph titles;
 * - expanded node syntax: id@{ shape: .., label: ".." };
 * - edge labels: A -->|..| B.
 * Lines starting with classDef, class, style, linkStyle, click or %% are
 * ignored.
 */

const MERMAID_BLOCK =
  /^(?<indent>[ \t]*)(?<fence>`{3,}|~{3,})mermaid[^\n]*\n(?<body>[\s\S]*?)^\k<indent>\k<fence>[ \t]*$/dgm;

const IGNORED_LINE = /^[ \t]*(?:classDef|class|style|linkStyle|click|%%)\b.*$/gm;

// Openers ordered so that the longest ones are tried first.
const SHAPES = new Map([
  ['(((', [')))']],
  ['([', ['])']],
  ['[[', [']]']],
  ['[(', [')]']],
  ['((', ['))']],
  ['{{', ['}}']],
  ['[/', ['/]', '\\]']],
  ['[\\', ['\\]', '/]']],
  ['[', [']']],
  ['(', [')']],
  ['{', ['}']],
  ['>', [']']],
]);

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// Word characters like Python's \w.
const W = '[\\p{L}\\p{N}_]';

// A node id is not preceded by a word char, '-' or '@' and does not end with
// '-' or '=' (to avoid matching arrows like A-->B).
const NODE = new RegExp(
  `(?<!(?:${W}|[@-]))[A-Za-z_]${W}*(?:-${W}+)*(?<open>${[...SHAPES.keys()]
    .map(escapeRegExp)
    .join('|')})`,
  'gu',
);
const EXPANDED_NODE = /@\{[^}]*?\blabel:\s*"(?<label>(?:[^"\\]|\\.)*)"/dg;
const EDGE_LABEL = /\|(?<label>[^|\n]+)\|/dg;

// Characters that need the label to be quoted.
const SPECIAL_CHARS = /[[\](){}"|<>#;:]/;

/** Message of a label: its lines trimmed, without the empty ones. */
function msgid(label) {
  return label.text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

/** Blank the lines that hold no label, keeping offsets unchanged. */
function maskIgnoredLines(body) {
  return body.replace(IGNORED_LINE, (line) => ' '.repeat(line.length));
}

function nodeLabel(body, match) {
  const pos = match.index + match[0].length;
  const closers = SHAPES.get(match.groups.open);
  if (body.startsWith('"', pos)) {
    const endQuote = body.indexOf('"', pos + 1);
    if (endQuote === -1) return null;
    let after = endQuote + 1;
    while (after < body.length && ' \t'.includes(body[after])) after++;
    if (!closers.some((closer) => body.startsWith(closer, after))) return null;
    return {start: pos + 1, end: endQuote, text: body.slice(pos + 1, endQuote), quoted: true};
  }
  const ends = closers.map((closer) => body.indexOf(closer, pos)).filter((i) => i !== -1);
  if (!ends.length) return null;
  const end = Math.min(...ends);
  const text = body.slice(pos, end);
  if (/[[\](){}"|]/.test(text)) return null;
  return {start: pos, end, text, quoted: false};
}

/** The labels of a mermaid block body ordered by position. */
function findLabels(body) {
  const masked = maskIgnoredLines(body);
  const labels = [];
  const add = (label) => {
    if (!label || !msgid(label)) return;
    if (labels.some((taken) => taken.start <= label.start && label.start < taken.end)) return;
    labels.push(label);
  };
  for (const match of masked.matchAll(NODE)) add(nodeLabel(masked, match));
  for (const match of masked.matchAll(EXPANDED_NODE)) {
    const [start, end] = match.indices.groups.label;
    add({start, end, text: match.groups.label, quoted: true});
  }
  for (const match of masked.matchAll(EDGE_LABEL)) {
    const [start, end] = match.indices.groups.label;
    add({start, end, text: match.groups.label, quoted: false});
  }
  return labels.sort((a, b) => a.start - b.start);
}

/** [body offset, body] of each mermaid block. */
function blocks(markdown) {
  return [...markdown.matchAll(MERMAID_BLOCK)].map((match) => [
    match.indices.groups.body[0],
    match.groups.body,
  ]);
}

/** [msgid, line number, diagram description] of each label. */
export function extract(markdown) {
  const result = [];
  blocks(markdown).forEach(([offset, body], index) => {
    for (const label of findLabels(body)) {
      const line = markdown.slice(0, offset + label.start).split('\n').length;
      result.push([msgid(label), line, `mermaid diagram ${index + 1}`]);
    }
  });
  return result;
}

function render(label, translation) {
  const original = label.text;
  const leading = original.match(/^\s*/)[0];
  const trailing = original.slice(leading.length).match(/\s*$/)[0];
  if (label.quoted) return leading + translation.replaceAll('"', '#quot;') + trailing;
  if (SPECIAL_CHARS.test(translation)) {
    // The caller only replaces the inside of the shape: quote it.
    return `"${translation.replaceAll('"', '#quot;')}"`;
  }
  return leading + translation + trailing;
}

/** Replace the labels of every mermaid block using translations. */
export function translate(markdown, translations) {
  const replacements = [];
  for (const [offset, body] of blocks(markdown)) {
    for (const label of findLabels(body)) {
      const translation = translations.get(msgid(label));
      if (translation) {
        replacements.push([offset + label.start, offset + label.end, render(label, translation)]);
      }
    }
  }
  let result = markdown;
  for (const [start, end, text] of replacements.sort((a, b) => b[0] - a[0])) {
    result = result.slice(0, start) + text + result.slice(end);
  }
  return result;
}
