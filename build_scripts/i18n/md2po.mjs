/**
 * Extraction of the text of a markdown page, compatible with mdpo 2.1 (md2po)
 * so that the existing PO files keep their messages and references.
 *
 * mdpo parses the page with md4c and builds a message per block from its
 * events. The page is parsed here with micromark (CommonMark, GFM tables,
 * strikethrough and task lists, like the md4c extensions of mdpo), the tree
 * is turned into md4c-like events and the handlers of mdpo are ported, with
 * their quirks:
 * - the messages are normalized: emphasis `*`, strong `**`, links
 *   `[text](href "title")`, `<href>` when the text is the href, `[text][ref]`
 *   when the href is the one of a link reference definition;
 * - the occurrences are "<file>:block <n> (<type>)", <n> counting the top
 *   level blocks;
 * - the link reference definitions are added at the end, fuzzy, with
 *   themselves as translation.
 *
 * Each message also has the source range of its block, used to translate
 * the page (see translate.mjs).
 */
import {fromMarkdown} from 'mdast-util-from-markdown';
import {gfmTableFromMarkdown} from 'mdast-util-gfm-table';
import {gfmStrikethroughFromMarkdown} from 'mdast-util-gfm-strikethrough';
import {gfmTaskListItemFromMarkdown} from 'mdast-util-gfm-task-list-item';
import {gfmTable} from 'micromark-extension-gfm-table';
import {gfmStrikethrough} from 'micromark-extension-gfm-strikethrough';
import {gfmTaskListItem} from 'micromark-extension-gfm-task-list-item';

/** Names of the md4c block types in the occurrences. */
const BLOCK_NAMES = {
  QUOTE: 'quote',
  UL: 'unordered list',
  OL: 'ordered list',
  H: 'header',
  CODE: 'code',
  HTML: 'html',
  P: 'paragraph',
  TABLE: 'table',
};

const SPAN_MARKUP = {EM: '*', STRONG: '**', CODE: '`', DEL: '~~'};

// mdpo's regular expression, applied to the trimmed lines starting with "[".
const LINK_REFERENCE = /^\[([^\]]+)\]:\s+<?([^\s>]+)>?\s*["'(]?([^"')]+)?/;
const ASCII_PUNCTUATION = /[!-/:-@[-`{-~]/;
const ENTITY = /^&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{0,31});/;

export function parseMarkdown(markdown) {
  return fromMarkdown(markdown, {
    extensions: [gfmTable(), gfmStrikethrough(), gfmTaskListItem()],
    mdastExtensions: [
      gfmTableFromMarkdown(),
      gfmStrikethroughFromMarkdown(),
      gfmTaskListItemFromMarkdown(),
    ],
  });
}

function parseLinkReferences(markdown) {
  const references = [];
  for (const line of markdown.split(/\r\n|\r|\n/)) {
    const trimmed = line.trim();
    const match = trimmed.startsWith('[') && trimmed.match(LINK_REFERENCE);
    if (match) references.push([match[1], match[2], match[3] ?? null]);
  }
  return references;
}

/** polib.escape */
function escape(text) {
  return text
    .replaceAll('\\', '\\\\')
    .replaceAll('\t', '\\t')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('"', '\\"');
}

/** mdpo.text.min_not_max_chars_in_a_row */
function minNotMaxCharsInARow(char, text, fallback = 1) {
  const runs = new Set();
  let run = 0;
  for (const c of text) {
    if (c === char) {
      run++;
    } else if (run) {
      runs.add(run);
      run = 0;
    }
  }
  if (run) runs.add(run);
  if (!runs.size) return fallback;
  for (let n = 1; ; n++) if (!runs.has(n)) return n;
}

/**
 * Text chunks of a text node like md4c reports them: escaped characters and
 * entities apart, soft breaks as "\n", whitespace collapsed.
 */
function textChunks(markdown, node) {
  const source = markdown.slice(node.position.start.offset, node.position.end.offset);
  const chunks = [];
  let normal = '';
  const flush = () => {
    if (normal) chunks.push(normal.replace(/[ \t]+/g, ' '));
    normal = '';
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\\' && ASCII_PUNCTUATION.test(source[i + 1] ?? '')) {
      flush();
      chunks.push(source[++i]);
    } else if (c === '&' && ENTITY.test(source.slice(i))) {
      flush();
      const entity = source.slice(i).match(ENTITY)[0];
      chunks.push(entity);
      i += entity.length - 1;
    } else if (c === '\n' || c === '\r') {
      normal = normal.replace(/[ \t]+$/, '');
      flush();
      chunks.push('\n');
      if (c === '\r' && source[i + 1] === '\n') i++;
      // The indentation and the quote markers of the next line.
      while (i + 1 < source.length && /[ \t>]/.test(source[i + 1])) i++;
    } else {
      normal += c;
    }
  }
  flush();
  return chunks;
}

/**
 * Walks the tree, calling the handlers like md4c: enterBlock(type),
 * leaveBlock(type), enterSpan(type, details), leaveSpan(type, details),
 * text(text). `definitions` resolves the link references.
 */
function walk(markdown, tree, handlers) {
  const definitions = new Map();
  (function collect(node) {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    }
    node.children?.forEach(collect);
  })(tree);

  const block = (type, node, children) => {
    handlers.enterBlock(type, node);
    children();
    handlers.leaveBlock(type, node);
  };
  const inline = (nodes) => nodes.forEach(visitInline);

  function visitInline(node) {
    switch (node.type) {
      case 'text':
        textChunks(markdown, node).forEach((chunk) => handlers.text(chunk));
        break;
      case 'break':
        handlers.text('\n');
        break;
      case 'html':
        handlers.text(node.value);
        break;
      case 'inlineCode': {
        handlers.enterSpan('CODE', {});
        handlers.text(node.value);
        handlers.leaveSpan('CODE', {});
        break;
      }
      case 'emphasis':
      case 'strong':
      case 'delete': {
        const type = {emphasis: 'EM', strong: 'STRONG', delete: 'DEL'}[node.type];
        handlers.enterSpan(type, {});
        inline(node.children);
        handlers.leaveSpan(type, {});
        break;
      }
      case 'link':
      case 'linkReference': {
        const target = node.type === 'link' ? node : definitions.get(node.identifier);
        const details = {href: target.url, title: target.title || null};
        handlers.enterSpan('A', details);
        inline(node.children);
        handlers.leaveSpan('A', details);
        break;
      }
      case 'image':
      case 'imageReference': {
        const target = node.type === 'image' ? node : definitions.get(node.identifier);
        const details = {src: target.url, title: target.title || null};
        handlers.enterSpan('IMG', details);
        if (node.alt) handlers.text(node.alt);
        handlers.leaveSpan('IMG', details);
        break;
      }
      default:
        if (node.children) inline(node.children);
    }
  }

  function visitBlock(node, tight) {
    switch (node.type) {
      case 'paragraph':
        // md4c reports no paragraph in the items of tight lists.
        if (tight) inline(node.children);
        else block('P', node, () => inline(node.children));
        break;
      case 'heading':
        block('H', node, () => inline(node.children));
        break;
      case 'thematicBreak':
        block('HR', node, () => {});
        break;
      case 'blockquote':
        block('QUOTE', node, () => node.children.forEach((c) => visitBlock(c)));
        break;
      case 'list':
        block(node.ordered ? 'OL' : 'UL', node, () =>
          node.children.forEach((item) =>
            block('LI', item, () =>
              item.children.forEach((c) => visitBlock(c, !node.spread)),
            ),
          ),
        );
        break;
      case 'code':
        block('CODE', node, () => {});
        break;
      case 'html':
        block('HTML', node, () => handlers.text(node.value));
        break;
      case 'table':
        block('TABLE', node, () => {
          const [head, ...body] = node.children;
          const row = (tr, cell) =>
            block('TR', tr, () =>
              tr.children.forEach((c) => block(cell, c, () => inline(c.children))),
            );
          block('THEAD', head, () => row(head, 'TH'));
          if (body.length) block('TBODY', node, () => body.forEach((tr) => row(tr, 'TD')));
        });
        break;
      default:
        // Link reference definitions are no blocks for md4c.
        break;
    }
  }

  tree.children.forEach((node) => visitBlock(node));
}

/**
 * Messages of a markdown page: [{msgid, msgstr, fuzzy, occurrence, range}],
 * `range` being the source offsets of the block content to translate (none
 * for the link references).
 */
export function extractMessages(markdown, file) {
  const tree = parseMarkdown(markdown);
  const messages = [];
  let linkReferences = null;
  let blockNumber = 0;
  let blockType = null;
  let msgid = '';
  let range = null;

  const state = {
    htmlBlock: false,
    codeBlock: false,
    pBlock: false,
    liBlock: false,
    hBlock: false,
    olBlock: false,
    codeSpan: false,
    quotes: 0,
    uls: 0,
    codeSpanStart: null,
    codeSpanBackticks: null,
    aSpan: false,
    aSpanText: '',
    aSpanRefTarget: null,
    imgSpan: null,
  };

  const topLevel = (type) => {
    blockNumber++;
    blockType = type;
  };
  const save = (msgstr = '', fuzzy = false) => {
    if (msgid) {
      messages.push({
        msgid,
        msgstr,
        fuzzy,
        occurrence: `${file}:block ${blockNumber} (${BLOCK_NAMES[blockType]})`,
        range,
      });
    }
    msgid = '';
    range = null;
  };
  // Source range of the text of the current message.
  const extend = (node) => {
    if (!node?.position) return;
    const {start, end} = node.position;
    range = range
      ? [Math.min(range[0], start.offset), Math.max(range[1], end.offset)]
      : [start.offset, end.offset];
  };
  const add = (text) => {
    msgid += text;
  };

  const handlers = {
    enterBlock(type) {
      if (type === 'P') {
        state.pBlock = true;
        if (!(state.hBlock || state.uls || state.quotes || state.olBlock)) topLevel('P');
      } else if (type === 'CODE') {
        state.codeBlock = true;
        if (!(state.quotes || state.uls || state.olBlock)) topLevel('CODE');
      } else if (type === 'LI') {
        state.liBlock = true;
      } else if (type === 'UL') {
        state.uls++;
        if (state.uls > 1 || state.olBlock) save();
        else if (!(state.quotes || state.olBlock)) topLevel('UL');
      } else if (type === 'H') {
        state.hBlock = true;
        if (!(state.quotes || state.uls || state.olBlock)) topLevel('H');
      } else if (type === 'QUOTE') {
        state.quotes++;
        if (state.liBlock) save();
        if (state.quotes === 1) topLevel('QUOTE');
      } else if (type === 'OL') {
        if (!(state.quotes || state.uls || state.olBlock)) topLevel('OL');
        if (state.olBlock || state.uls) save();
        state.olBlock = true;
      } else if (type === 'HTML') {
        state.htmlBlock = true;
        if (!(state.quotes || state.olBlock || state.uls)) topLevel('HTML');
      } else if (type === 'TABLE' && !(state.quotes || state.olBlock || state.uls)) {
        topLevel('TABLE');
      }
    },
    leaveBlock(type) {
      if (type === 'CODE') {
        state.codeBlock = false;
      } else if (type === 'HTML') {
        state.htmlBlock = false;
      } else {
        if (type === 'P') state.pBlock = false;
        // mdpo never resets it.
        else if (type === 'LI') state.liBlock = true;
        else if (type === 'UL') state.uls--;
        else if (type === 'H') state.hBlock = false;
        else if (type === 'QUOTE') state.quotes--;
        else if (type === 'OL') state.olBlock = false;
        save();
      }
    },
    enterSpan(type, details) {
      if (state.aSpan) state.aSpanText += SPAN_MARKUP[type] ?? '';
      else add(SPAN_MARKUP[type] ?? '');
      if (type === 'A') {
        linkReferences ??= parseLinkReferences(markdown);
        state.aSpan = true;
        state.aSpanRefTarget = null;
        const reference = linkReferences.find(
          ([, href, title]) =>
            href === details.href && (!details.title || title === details.title),
        );
        if (reference) state.aSpanRefTarget = reference[0];
      } else if (type === 'CODE') {
        state.codeSpan = true;
        state.codeSpanStart = msgid.length - 1;
      } else if (type === 'IMG') {
        linkReferences ??= parseLinkReferences(markdown);
        state.imgSpan = {text: ''};
      }
    },
    leaveSpan(type, details) {
      if (state.aSpan) state.aSpanText += SPAN_MARKUP[type] ?? '';
      else add(SPAN_MARKUP[type] ?? '');
      if (type === 'A') {
        if (state.aSpanRefTarget) {
          add(`[${state.aSpanText}]`);
          if (state.aSpanRefTarget !== state.aSpanText) add(`[${state.aSpanRefTarget}]`);
          state.aSpanRefTarget = null;
        } else {
          const title = details.title ?? '';
          if (state.aSpanText === details.href) {
            add(`<${state.aSpanText}${title ? ` "${escape(title)}"` : ''}>`);
          } else {
            add(`[${state.aSpanText}](${details.href}${title ? ` "${escape(title)}"` : ''})`);
          }
        }
        state.aSpan = false;
        state.aSpanText = '';
      } else if (type === 'CODE') {
        state.codeSpan = false;
        state.codeSpanStart = null;
        const backticks = '`'.repeat(state.codeSpanBackticks ?? 0);
        if (state.aSpan) state.aSpanText += backticks;
        else add(backticks);
        state.codeSpanBackticks = null;
      } else if (type === 'IMG') {
        const reference = linkReferences.find(
          ([, href, title]) =>
            href === details.src && (!details.title || title === details.title),
        );
        let markup = `![${state.imgSpan.text}]`;
        if (reference) {
          markup += `[${reference[0]}]`;
        } else {
          markup += `(${details.src}${details.title ? ` "${escape(details.title)}"` : ''})`;
        }
        state.imgSpan = null;
        if (state.aSpan) state.aSpanText += markup;
        else add(markup);
      }
    },
    text(chunk) {
      if (state.htmlBlock || state.codeBlock) return;
      let text = chunk;
      if ((state.liBlock || state.aSpan) && text === '\n') text = ' ';
      if (state.imgSpan) {
        state.imgSpan.text = text;
        return;
      }
      if (state.codeSpan) {
        state.codeSpanBackticks = minNotMaxCharsInARow('`', text) - 1;
        const backticks = '`'.repeat(state.codeSpanBackticks);
        msgid = msgid.slice(0, state.codeSpanStart) + backticks + msgid.slice(state.codeSpanStart);
        if (state.aSpan) {
          state.aSpanText += text;
          return;
        }
      } else if (state.aSpan) {
        state.aSpanText += text;
        return;
      } else if (text === '*') {
        text = '\\*';
      } else if (text === '`') {
        text = '\\`';
      }
      if (state.pBlock) text = text.replaceAll('\n', ' ');
      add(text);
    },
  };

  // The source ranges: the inline content of the blocks holding text.
  const withRanges = {
    ...handlers,
    enterBlock(type, node) {
      handlers.enterBlock(type, node);
      if (['P', 'H', 'TH', 'TD'].includes(type)) {
        range = null;
        node.children.forEach(extend);
      } else if (type === 'LI') {
        // The text of a tight item, before its sub-lists.
        range = null;
        for (const child of node.children) {
          if (child.type !== 'paragraph') break;
          child.children.forEach(extend);
        }
      }
    },
  };

  walk(markdown, tree, withRanges);
  save();
  if (linkReferences) {
    for (const [target, href, title] of linkReferences) {
      msgid = `[${target}]:${href ? ` ${href}` : ''}${title ? ` "${title}"` : ''}`;
      save(msgid, true);
    }
  }
  return messages;
}
