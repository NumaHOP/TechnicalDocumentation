/**
 * Page of a table: its columns, indexes and close relationships.
 */
import React, {useState, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Translate, {translate} from '@docusaurus/Translate';
import Heading from '@theme/Heading';

import {
  CellList,
  Code,
  ColumnName,
  labels,
  SchemaDiagram,
  TableLink,
  useDocPath,
  SchemaProvider,
  useTablesCount,
  yesNo,
} from './common';
import {
  useSchema,
  type Column,
  type ForeignKey,
  type Index,
  type Schema,
  type SchemaData,
  type Table,
} from './data';
import {erDiagram, keyMarkers} from './diagram';
import FilterableTable, {type TableColumn} from './FilterableTable';
import {foreignKeyColumns} from './foreignKeyColumns';
import styles from './styles.module.css';

function columnsColumns(schema: Schema, table: Table): TableColumn<Column>[] {
  const parents = (column: Column) =>
    table.foreignKeys
      .filter((fk) => fk.columns.includes(column.name))
      .map((fk) => ({
        table: fk.referencedTable,
        column: fk.referencedColumns[fk.columns.indexOf(column.name)]!,
      }));
  const children = (column: Column) =>
    schema.childForeignKeys(table.name)
      .filter((fk) => fk.referencedColumns.includes(column.name))
      .map((fk) => ({
        table: fk.table,
        column: fk.columns[fk.referencedColumns.indexOf(column.name)]!,
      }));
  const links = (refs: {table: string; column: string}[]) => (
    <CellList>
      {refs.map((ref) => (
        <TableLink key={`${ref.table}.${ref.column}`} {...ref} />
      ))}
    </CellList>
  );
  const refsText = (refs: {table: string; column: string}[]) =>
    refs.map((ref) => `${ref.table}.${ref.column}`).join(' ');

  const columns: TableColumn<Column>[] = [
    {
      id: 'name',
      label: labels.column(),
      text: (column) => column.name,
      weight: 1,
      render: (column) => <ColumnName column={column.name} />,
    },
    {id: 'type', label: labels.type(), text: (c) => c.type, render: (c) => <Code>{c.type}</Code>},
    {id: 'nullable', label: labels.nullable(), text: (c) => yesNo(c.nullable)},
    {
      id: 'default',
      label: labels.default(),
      text: (c) => c.default ?? '',
      render: (c) => c.default !== null && <Code>{c.default}</Code>,
    },
    {id: 'key', label: labels.key(), text: (c) => keyMarkers(table, c.name)},
    {
      id: 'parents',
      label: labels.parents(),
      text: (c) => refsText(parents(c)),
      render: (c) => links(parents(c)),
    },
    {
      id: 'children',
      label: labels.children(),
      text: (c) => refsText(children(c)),
      render: (c) => links(children(c)),
    },
  ];
  if (table.columns.some((column) => column.extra)) {
    columns.splice(4, 0, {
      id: 'extra',
      label: translate({
        id: 'dbSchema.label.extra',
        message: 'Extra',
        description: 'Header of the extra information of a database column (auto_increment...)',
      }),
      text: (c) => c.extra,
      render: (c) => c.extra && <Code>{c.extra}</Code>,
    });
  }
  if (table.columns.some((column) => column.comment)) {
    columns.push({id: 'comment', label: labels.comment(), text: (c) => c.comment});
  }
  return columns;
}

function indexesColumns(): TableColumn<Index>[] {
  return [
    {
      id: 'name',
      label: translate({id: 'dbSchema.label.index', message: 'Index', description: 'Header of the name of a database index'}),
      text: (index) => index.name,
      render: (index) => <Code>{index.name}</Code>,
    },
    {
      id: 'columns',
      label: translate({id: 'dbSchema.label.columns', message: 'Columns', description: 'Header of the columns of a database index'}),
      text: (index) => index.columns.join(' '),
      render: (index) => (
        <CellList>
          {index.columns.map((column) => <Code key={column}>{column}</Code>)}
        </CellList>
      ),
    },
    {
      id: 'unique',
      label: translate({id: 'dbSchema.label.unique', message: 'Unique', description: 'Header telling if a database index is unique'}),
      text: (index) => yesNo(index.unique),
    },
    {
      id: 'type',
      label: labels.type(),
      text: (index) => index.type,
      render: (index) => <Code>{index.type}</Code>,
    },
  ];
}

/** Foreign keys from or to the table. */
function ForeignKeys({
  id,
  title,
  rows,
  empty,
}: {
  id: string;
  title: ReactNode;
  rows: ForeignKey[];
  empty: ReactNode;
}): ReactNode {
  return (
    <>
      <Heading as="h3" id={id}>
        {title}
      </Heading>
      {rows.length ? (
        <FilterableTable
          rows={rows}
          columns={foreignKeyColumns()}
          rowKey={(fk) => `${fk.table}.${fk.name}`}
          filter={rows.length > 10}
        />
      ) : (
        <p>{empty}</p>
      )}
    </>
  );
}

function Relationships({table}: {table: Table}): ReactNode {
  const [degree, setDegree] = useState(1);
  const tablesCount = useTablesCount();
  const explorer = `${useDocPath('database/schema/explorer')}?table=${table.name}`;
  const schema = useSchema();
  const close = [1, 2].map((d) => schema.closeTables(table.name, d));
  if (close[0]!.size === 1) {
    return (
      <>
        <p>
          <Translate
            id="dbSchema.table.noRelationship"
            description="Displayed on the page of a database table without foreign keys">
            This table has no foreign key and no other table references it.
          </Translate>
        </p>
        <SchemaDiagram
          value={erDiagram(schema, [table.name], {focus: table.name, attributes: 'all'})}
          focus={table.name}
        />
      </>
    );
  }
  return (
    <>
      <div className={styles.degrees}>
        <div className="button-group" role="group">
          {[1, 2].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={degree === d}
              className={clsx(
                'button button--sm button--secondary',
                degree === d && 'button--active',
              )}
              onClick={() => setDegree(d)}>
              {d === 1
                ? translate({
                    id: 'dbSchema.table.degree1',
                    message: 'Direct relationships',
                    description: 'Button displaying the tables directly linked to a database table',
                  })
                : translate({
                    id: 'dbSchema.table.degree2',
                    message: 'Within two degrees',
                    description: 'Button displaying the tables at most two foreign keys away from a database table',
                  })}{' '}
              ({tablesCount(close[d - 1]!.size - 1)})
            </button>
          ))}
        </div>
        <Link to={explorer}>
          <Translate
            id="dbSchema.table.explore"
            description="Link opening the schema explorer from the page of a database table">
            Explore from this table
          </Translate>
        </Link>
      </div>
      <SchemaDiagram
        key={degree}
        focus={table.name}
        value={erDiagram(schema, close[degree - 1]!.keys(), {
          focus: table.name,
          distances: close[degree - 1],
          // The keys of 70 tables would make the diagram unreadable.
          attributes: degree === 1 ? 'keys' : 'none',
        })}
        note={
          <Translate
            id="dbSchema.table.diagramNote"
            description="Note of the relationships diagram of a database table">
            Only the foreign keys leading away from this table are displayed:
            the ones between two tables at the same distance from it are
            hidden.
          </Translate>
        }
      />
    </>
  );
}

function TableContent({name}: {name: string}): ReactNode {
  const schema = useSchema();
  const table = schema.getTable(name);
  return (
    <>
      {table.comment && <p>{table.comment}</p>}
      <dl className={styles.properties}>
        <dt>
          <Translate id="dbSchema.table.engine" description="Storage engine of a database table">
            Engine
          </Translate>
        </dt>
        <dd><Code>{table.engine}</Code></dd>
        <dt>
          <Translate id="dbSchema.table.collation" description="Collation of a database table">
            Collation
          </Translate>
        </dt>
        <dd><Code>{table.collation}</Code></dd>
      </dl>

      <Heading as="h2" id="columns">
        <Translate id="dbSchema.table.columns" description="Title of the columns of a database table">
          Columns
        </Translate>
      </Heading>
      <FilterableTable
        rows={table.columns}
        columns={columnsColumns(schema, table)}
        rowKey={(column) => column.name}
        filter={table.columns.length > 10}
      />

      <Heading as="h2" id="indexes">
        <Translate id="dbSchema.table.indexes" description="Title of the indexes of a database table">
          Indexes
        </Translate>
      </Heading>
      {table.indexes.length ? (
        <FilterableTable
          rows={table.indexes}
          columns={indexesColumns()}
          rowKey={(index) => index.name}
          filter={false}
        />
      ) : (
        <p>
          <Translate id="dbSchema.table.noIndex" description="Displayed on the page of a database table without index">
            This table has no index.
          </Translate>
        </p>
      )}

      <Heading as="h2" id="foreign-keys">
        <Translate id="dbSchema.table.foreignKeys" description="Title of the foreign keys of a database table, in both directions">
          Foreign keys
        </Translate>
      </Heading>
      <ForeignKeys
        id="references"
        title={
          <Translate id="dbSchema.table.references" description="Title of the foreign keys of a database table to other tables">
            References
          </Translate>
        }
        rows={table.foreignKeys}
        empty={
          <Translate id="dbSchema.table.noReference" description="Displayed on the page of a database table without foreign key">
            This table references no table.
          </Translate>
        }
      />
      <ForeignKeys
        id="referenced-by"
        title={
          <Translate id="dbSchema.table.referencedBy" description="Title of the foreign keys of other tables to a database table">
            Referenced by
          </Translate>
        }
        rows={schema.childForeignKeys(table.name)}
        empty={
          <Translate id="dbSchema.table.noReferencedBy" description="Displayed on the page of a database table no foreign key references">
            No table references this table.
          </Translate>
        }
      />

      <Heading as="h2" id="relationships">
        <Translate id="dbSchema.table.relationships" description="Title of the relationships diagram of a database table">
          Relationships
        </Translate>
      </Heading>
      <Relationships table={table} />
    </>
  );
}

/** Page of a table, with the schema of its version (its _schema.json). */
export default function TablePage({
  schema,
  name,
}: {
  schema: SchemaData;
  name: string;
}): ReactNode {
  return (
    <SchemaProvider data={schema}>
      <TableContent name={name} />
    </SchemaProvider>
  );
}
