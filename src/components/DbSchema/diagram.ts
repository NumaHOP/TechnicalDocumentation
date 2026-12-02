/**
 * Mermaid entity relationship diagrams of the schema. They are built from
 * the data only, nothing in them is translated.
 */
import {isPrimaryKey, type ForeignKey, type Schema, type Table} from './data';

export type Attributes = 'all' | 'keys' | 'none';

function isUnique(table: Table, columns: string[]): boolean {
  return table.indexes.some(
    (index) =>
      index.unique &&
      index.columns.length === columns.length &&
      columns.every((column) => index.columns.includes(column)),
  );
}

export function keyMarkers(table: Table, column: string): string {
  const markers = [];
  if (isPrimaryKey(table, column)) markers.push('PK');
  if (table.foreignKeys.some((fk) => fk.columns.includes(column))) {
    markers.push('FK');
  }
  if (!markers.length && isUnique(table, [column])) markers.push('UK');
  return markers.join(', ');
}

function entity(table: Table, attributes: Attributes, shown: Set<string>) {
  const columns = table.columns.filter(
    (column) =>
      attributes === 'all' ||
      (attributes === 'keys' &&
        (isPrimaryKey(table, column.name) || shown.has(column.name))),
  );
  if (!columns.length) return [`  ${table.name}`];
  return [
    `  ${table.name} {`,
    ...columns.map((column) =>
      `    ${column.type} ${column.name} ${keyMarkers(table, column.name)}`.trimEnd(),
    ),
    '  }',
  ];
}

/**
 * Crow's foot notation: a child has zero or one parent (one when the columns
 * are not null), a parent zero or many children (zero or one when the columns
 * are unique). The line is solid when the columns are part of the primary
 * key of the child (identifying relationship).
 */
function relationship(schema: Schema, fk: ForeignKey): string {
  const child = schema.getTable(fk.table);
  const columns = child.columns.filter((c) => fk.columns.includes(c.name));
  const childSide = isUnique(child, fk.columns) ? '|o' : '}o';
  const parentSide = columns.some((c) => c.nullable) ? 'o|' : '||';
  const line = fk.columns.every((c) => isPrimaryKey(child, c)) ? '--' : '..';
  return `  ${fk.table} ${childSide}${line}${parentSide} ${fk.referencedTable} : "${fk.columns.join(', ')}"`;
}

/**
 * Whether a foreign key is displayed in the diagram of the tables close to
 * a table, given their distance to it. Only the foreign keys from one
 * distance to the next are displayed (and the ones of the table to itself):
 * the foreign keys between tables at the same distance would hide the
 * paths from the table.
 */
function isOnPath(fk: ForeignKey, distances: Map<string, number>): boolean {
  const child = distances.get(fk.table)!;
  const parent = distances.get(fk.referencedTable)!;
  return Math.abs(child - parent) === 1 || (child === 0 && parent === 0);
}

/**
 * Diagram of the tables and of the foreign keys between them. The columns
 * of `focus` are all displayed, for the other tables `attributes` selects
 * the columns: all of them, the keys of the displayed relationships or none.
 *
 * With `distances` (see closeTables), the diagram displays the tables close
 * to `focus` and only the foreign keys leading away from it, with the ELK
 * layout, more readable than dagre for these star-shaped diagrams.
 * `relationships` selects the displayed foreign keys too, `elk` sets the
 * ELK layout without `distances`.
 */
export function erDiagram(
  schema: Schema,
  names: Iterable<string>,
  {
    focus,
    attributes,
    distances,
    relationships,
    elk = Boolean(distances),
  }: {
    focus?: string;
    attributes: Attributes;
    distances?: Map<string, number>;
    relationships?: (fk: ForeignKey) => boolean;
    elk?: boolean;
  },
): string {
  const included = new Set(names);
  const shown = schema.tables.filter((table) => included.has(table.name));
  const fks = shown
    .flatMap((table) => table.foreignKeys)
    .filter((fk) => included.has(fk.referencedTable))
    .filter((fk) => !distances || isOnPath(fk, distances))
    .filter((fk) => !relationships || relationships(fk));

  // Columns used by the displayed relationships, per table.
  const keyColumns = new Map<string, Set<string>>(
    shown.map((table) => [table.name, new Set()]),
  );
  for (const fk of fks) {
    fk.columns.forEach((c) => keyColumns.get(fk.table)!.add(c));
    fk.referencedColumns.forEach((c) => keyColumns.get(fk.referencedTable)!.add(c));
  }

  return [
    ...(elk ? ['---', 'config:', '  layout: elk', '---'] : []),
    'erDiagram',
    '  direction LR',
    ...shown.flatMap((table) =>
      entity(
        table,
        table.name === focus ? 'all' : attributes,
        keyColumns.get(table.name)!,
      ),
    ),
    ...fks.map((fk) => relationship(schema, fk)),
  ].join('\n');
}
