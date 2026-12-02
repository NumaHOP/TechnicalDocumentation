#!/usr/bin/env node
/**
 * Generate the database schema pages of each documentation version from the
 * MariaDB XML dumps of its NumaHOP version:
 *
 *     reference/<version>/schema.xml        mariadb-dump --xml --no-data numahop
 *     reference/<version>/foreign_keys.xml  mariadb --xml numahop < foreign_keys.sql
 *
 * Writes the data read by the components of src/components/DbSchema in
 * <docs of the version>/database/schema/_schema.json, and a page per table in
 * <docs of the version>/database/schema/tables/. The pages contain no text:
 * their interface is translated with the other UI strings
 * (i18n/<lang>/code.json) and the data stays as it is in the database.
 *
 * Usage: [DOCS_VERSIONS=...] node build_scripts/db_schema/index.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {DOMParser} from '@xmldom/xmldom';

import {
  docsDirectory,
  referenceDirectory,
  ROOT,
  selectedVersions,
} from '../versions.mjs';

const tablePage = ({name, position}) => `---
sidebar_position: ${position}
unlisted: true
hide_table_of_contents: true
---

# ${name}

import TablePage from '@site/src/components/DbSchema/TablePage';
import schema from '../_schema.json';

<TablePage schema={schema} name="${name}" />
`;

function parse(file) {
  return new DOMParser().parseFromString(fs.readFileSync(file, 'utf8'), 'text/xml');
}

/** Descendants of an element with this tag, in document order. */
function elements(parent, tag) {
  return [...parent.getElementsByTagName(tag)];
}

/** Value of an attribute, null when it is missing. */
function attribute(element, name) {
  return element.hasAttribute(name) ? element.getAttribute(name) : null;
}

/** Compares strings and arrays of strings by code points, like Python. */
function compare(a, b) {
  if (Array.isArray(a)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const order = compare(a[i], b[i]);
      if (order) return order;
    }
    return a.length - b.length;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Return {table: [foreign key]} from the foreign_keys.sql result. */
function readForeignKeys(file) {
  const constraints = new Map();
  for (const row of elements(parse(file), 'row')) {
    const values = Object.fromEntries(
      elements(row, 'field').map((field) => [
        field.getAttribute('name'),
        // An empty element has no value.
        field.firstChild ? field.textContent : null,
      ]),
    );
    const key = `${values.TABLE_NAME}\0${values.CONSTRAINT_NAME}`;
    if (!constraints.has(key)) {
      constraints.set(key, {
        name: values.CONSTRAINT_NAME,
        table: values.TABLE_NAME,
        columns: [],
        referencedTable: values.REFERENCED_TABLE_NAME,
        referencedColumns: [],
        onUpdate: values.UPDATE_RULE,
        onDelete: values.DELETE_RULE,
      });
    }
    // The rows are ordered by ORDINAL_POSITION.
    const foreignKey = constraints.get(key);
    foreignKey.columns.push(values.COLUMN_NAME);
    foreignKey.referencedColumns.push(values.REFERENCED_COLUMN_NAME);
  }

  const byTable = new Map();
  for (const foreignKey of constraints.values()) {
    if (!byTable.has(foreignKey.table)) byTable.set(foreignKey.table, []);
    byTable.get(foreignKey.table).push(foreignKey);
  }
  return byTable;
}

function readTable(element, foreignKeys) {
  const columns = elements(element, 'field').map((field) => ({
    name: attribute(field, 'Field'),
    type: attribute(field, 'Type'),
    nullable: attribute(field, 'Null') === 'YES',
    // No Default attribute: the column has no default value.
    default: attribute(field, 'Default'),
    extra: attribute(field, 'Extra') ?? '',
    comment: attribute(field, 'Comment') ?? '',
  }));

  const indexes = new Map();
  for (const key of elements(element, 'key')) {
    const name = attribute(key, 'Key_name');
    if (!indexes.has(name)) {
      indexes.set(name, {
        name,
        unique: attribute(key, 'Non_unique') === '0',
        type: attribute(key, 'Index_type'),
        columns: [],
      });
    }
    indexes.get(name).columns.push(attribute(key, 'Column_name'));
  }

  const options = elements(element, 'options')[0];
  const option = (name) => (options && attribute(options, name)) ?? '';
  return {
    name: attribute(element, 'name'),
    engine: option('Engine'),
    collation: option('Collation'),
    comment: option('Comment'),
    columns,
    indexes: [...indexes.values()],
    foreignKeys: [...foreignKeys].sort((a, b) => compare(a.columns, b.columns)),
  };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function generate(version) {
  const reference = path.join(ROOT, referenceDirectory(version));
  const schema = path.join(reference, 'schema.xml');
  const foreignKeysFile = path.join(reference, 'foreign_keys.xml');
  const OUTPUT = path.join(ROOT, docsDirectory(version), 'database', 'schema');
  if (!fs.existsSync(schema)) {
    console.log(`warning: ${path.relative(ROOT, schema)} not found, no schema pages for ${version}`);
    return;
  }
  const database = elements(parse(schema), 'database')[0];
  if (!database) fail(`${schema}: no <database> element, is it a mariadb-dump XML?`);

  let foreignKeys = new Map();
  if (fs.existsSync(foreignKeysFile)) {
    foreignKeys = readForeignKeys(foreignKeysFile);
  } else {
    console.log(`warning: ${foreignKeysFile} not found, the relationships are not documented`);
  }

  const tables = elements(database, 'table_structure')
    .map((table) => readTable(table, foreignKeys.get(attribute(table, 'name')) ?? []))
    .sort((a, b) => compare(a.name.toLowerCase(), b.name.toLowerCase()));
  const names = new Set(tables.map((table) => table.name));
  for (const table of tables) {
    for (const fk of table.foreignKeys) {
      if (!names.has(fk.referencedTable)) fail(`${fk.name}: unknown table ${fk.referencedTable}`);
    }
  }

  fs.mkdirSync(OUTPUT, {recursive: true});
  fs.writeFileSync(
    path.join(OUTPUT, '_schema.json'),
    `${JSON.stringify({database: attribute(database, 'name'), tables})}\n`,
  );

  const pages = path.join(OUTPUT, 'tables');
  fs.rmSync(pages, {recursive: true, force: true});
  fs.mkdirSync(pages);
  tables.forEach((table, index) => {
    fs.writeFileSync(
      path.join(pages, `${table.name}.mdx`),
      tablePage({name: table.name, position: index + 1}),
    );
  });
  const count = [...foreignKeys.values()].reduce((sum, fks) => sum + fks.length, 0);
  console.log(`${version}: ${tables.length} tables, ${count} foreign keys`);
}

for (const version of selectedVersions()) generate(version);
