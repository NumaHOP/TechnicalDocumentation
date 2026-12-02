/**
 * Reading, writing and merging of the PO files, keeping the layout written
 * by polib and `msgmerge --no-wrap` until now: no wrapping, messages split
 * after their "\n", comments in the order "# ", "#.", "#:", "#,", "#|".
 *
 * An entry: {tcomment, comment, occurrences: [string], flags: [string],
 * msgctxt, msgid, msgstr, previous: {msgctxt, msgid} | null, obsolete}.
 */

function unquote(line) {
  return JSON.parse(
    line
      .replace(/^(?:#~\s*|#\|\s*)?(?:msgctxt|msgid|msgstr)?\s*/, '')
      // PO escapes that are not JSON ones.
      .replaceAll("\\'", "'")
      .replaceAll('\\a', '\\u0007')
      .replaceAll('\\v', '\\u000b'),
  );
}

export function parsePo(text) {
  const entries = [];
  let entry = null;
  let field = null;
  const start = () => {
    entry = {
      tcomment: [],
      comment: [],
      occurrences: [],
      flags: [],
      msgctxt: null,
      msgid: null,
      msgstr: null,
      previous: null,
      obsolete: false,
    };
    field = null;
  };
  const finish = () => {
    if (entry && entry.msgid !== null) entries.push(entry);
    entry = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line) {
      finish();
      continue;
    }
    if (!entry || (entry.msgstr !== null && !line.startsWith('"') && !line.startsWith('#~ "'))) {
      finish();
      start();
    }
    if (line.startsWith('#|')) {
      const previous = line.slice(2).trim();
      entry.previous ??= {msgctxt: null, msgid: ''};
      if (previous.startsWith('msgctxt')) {
        entry.previous.msgctxt = unquote(previous);
        field = 'previous.msgctxt';
      } else if (previous.startsWith('msgid')) {
        entry.previous.msgid = unquote(previous);
        field = 'previous.msgid';
      } else {
        const [, key] = field.split('.');
        entry.previous[key] += unquote(previous);
      }
    } else if (line.startsWith('#~')) {
      entry.obsolete = true;
      const rest = line.slice(2).trim();
      for (const key of ['msgctxt', 'msgid', 'msgstr']) {
        if (rest.startsWith(`${key} `)) {
          entry[key] = unquote(rest);
          field = key;
        }
      }
      if (rest.startsWith('"')) entry[field] += unquote(rest);
    } else if (line.startsWith('#.')) {
      entry.comment.push(line.slice(3));
    } else if (line.startsWith('#:')) {
      entry.occurrences.push(line.slice(3));
    } else if (line.startsWith('#,')) {
      entry.flags.push(...line.slice(3).split(',').map((f) => f.trim()).filter(Boolean));
    } else if (line.startsWith('#')) {
      entry.tcomment.push(line.slice(2));
    } else {
      for (const key of ['msgctxt', 'msgid', 'msgstr']) {
        if (line.startsWith(`${key} `)) {
          entry[key] = unquote(line);
          field = key;
        }
      }
      if (line.startsWith('"')) entry[field] += unquote(line);
    }
  }
  finish();
  const header = entries[0]?.msgid === '' && !entries[0].msgctxt ? entries.shift() : null;
  return {header, entries};
}

function quote(text) {
  return `"${text
    .replaceAll('\\', '\\\\')
    .replaceAll('\t', '\\t')
    .replaceAll('\r', '\\r')
    .replaceAll('"', '\\"')}"`;
}

/** A field, split after each "\n" when it has several lines. */
function field(prefix, name, value) {
  const lines = value.split('\n');
  if (lines.length === 1 || (lines.length === 2 && lines[1] === '')) {
    return [`${prefix}${name} ${quote(value.replaceAll('\n', '\\n'))}`];
  }
  const parts = value.match(/[^\n]*\n|[^\n]+$/g);
  return [
    `${prefix}${name} ""`,
    ...parts.map((part) => `${prefix}${quote(part).replaceAll('\n', '\\n')}`),
  ];
}

function formatEntry(entry) {
  const lines = [
    ...entry.tcomment.map((c) => (c ? `# ${c}` : '#')),
    ...entry.comment.map((c) => `#. ${c}`),
  ];
  if (!entry.obsolete && entry.occurrences.length) {
    lines.push(`#: ${entry.occurrences.join(' ')}`);
  }
  if (entry.flags.length) lines.push(`#, ${entry.flags.join(', ')}`);
  if (entry.previous) {
    if (entry.previous.msgctxt !== null) lines.push(...field('#| ', 'msgctxt', entry.previous.msgctxt));
    lines.push(...field('#| ', 'msgid', entry.previous.msgid));
  }
  const prefix = entry.obsolete ? '#~ ' : '';
  if (entry.msgctxt !== null) lines.push(...field(prefix, 'msgctxt', entry.msgctxt));
  lines.push(...field(prefix, 'msgid', entry.msgid));
  lines.push(...field(prefix, 'msgstr', entry.msgstr));
  return lines.join('\n');
}

/** The header ("#" then the metadata) and the entries. */
export function formatPo({metadata: fields, entries}) {
  const metadata = Object.entries(fields)
    .map(([key, value]) => `${key}: ${value}\n`)
    .join('');
  return `${[
    `#\nmsgid ""\nmsgstr ""\n${metadata
      .match(/[^\n]*\n/g)
      .map((line) => quote(line).replaceAll('\n', '\\n'))
      .join('\n')}`,
    ...entries.map(formatEntry),
  ].join('\n\n')}\n`;
}

export function headerMetadata(header) {
  const metadata = {};
  for (const line of (header?.msgstr ?? '').split('\n')) {
    const index = line.indexOf(':');
    if (index > 0) metadata[line.slice(0, index)] = line.slice(index + 1).trim();
  }
  return metadata;
}

export function newEntry(fields) {
  return {
    tcomment: [],
    comment: [],
    occurrences: [],
    flags: [],
    msgctxt: null,
    msgstr: '',
    previous: null,
    obsolete: false,
    ...fields,
  };
}

const key = (entry) => `${entry.msgctxt ?? '\u0004'}\u0000${entry.msgid}`;

/** Similarity of two strings: 2 * common characters / total, like gettext. */
function similarity(a, b) {
  if (!a.length && !b.length) return 1;
  // Length of the longest common subsequence, on two rows.
  let previous = new Uint16Array(b.length + 1);
  let current = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      current[j] =
        a[i - 1] === b[j - 1] ? previous[j - 1] + 1 : Math.max(previous[j], current[j - 1]);
    }
    [previous, current] = [current, previous];
  }
  return (2 * previous[b.length]) / (a.length + b.length);
}

/** gettext's threshold of the fuzzy matches. */
const FUZZY_THRESHOLD = 0.6;

/**
 * Merge of the translations of `po` into the entries of `template`, like
 * `msgmerge --previous`: the exact matches keep their translation, the other
 * messages take the one of the most similar translated message, fuzzy, with
 * the previous msgid; the unused translations become obsolete.
 */
export function merge(po, template) {
  const existing = new Map(po.entries.map((entry) => [key(entry), entry]));
  const used = new Set();
  const translated = po.entries.filter((entry) => entry.msgstr && !entry.obsolete);
  const entries = template.map((entry) => {
    const match = existing.get(key(entry));
    if (match) {
      used.add(match);
      return {
        ...entry,
        tcomment: match.tcomment,
        msgstr: match.msgstr,
        flags: [...new Set([...match.flags.filter((f) => f === 'fuzzy'), ...entry.flags.filter((f) => f !== 'fuzzy')])],
        previous: match.flags.includes('fuzzy') ? match.previous : null,
        obsolete: false,
      };
    }
    let best = null;
    let bestScore = FUZZY_THRESHOLD;
    for (const candidate of translated) {
      if (candidate.msgctxt !== entry.msgctxt) continue;
      const score = similarity(candidate.msgid, entry.msgid);
      if (score >= bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    if (best) {
      used.add(best);
      return {
        ...entry,
        msgstr: best.msgstr,
        flags: [...new Set(['fuzzy', ...entry.flags])],
        previous: {msgctxt: best.msgctxt, msgid: best.msgid},
      };
    }
    return {...entry, msgstr: '', flags: entry.flags.filter((f) => f !== 'fuzzy')};
  });
  // The translated messages that are not used anymore.
  const obsolete = po.entries
    .filter((entry) => !used.has(entry) && entry.msgstr)
    .map((entry) => ({...entry, obsolete: true, occurrences: [], comment: [], previous: null}));
  return {metadata: headerMetadata(po.header), entries: [...entries, ...obsolete]};
}
