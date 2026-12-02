/**
 * Pages of the whole schema: the overview searching the tables, columns and
 * foreign keys, the relationships, the explorer and the insertion order. Their text is translated with the UI strings (code.json).
 */
import React, {type ReactNode} from 'react';
import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import Translate, {translate} from '@docusaurus/Translate';
import Heading from '@theme/Heading';
import TabItem from '@theme/TabItem';
import Tabs from '@theme/Tabs';

import {
  Code,
  labels,
  SchemaDiagram,
  SchemaProvider,
  TableLink,
  useDocPath,
  useTablesCount,
  yesNo,
} from './common';
import {
  parentNames,
  useSchema,
  type Column,
  type SchemaData,
  type Table,
} from './data';
import {erDiagram, keyMarkers} from './diagram';
import Explorer from './Explorer';
import FilterableTable, {type TableColumn} from './FilterableTable';
import {foreignKeyColumns} from './foreignKeyColumns';
import styles from './styles.module.css';

const columnCount = (tables: Table[]) =>
  tables.reduce((sum, table) => sum + table.columns.length, 0);

type SchemaPageId = 'index' | 'relationships' | 'explorer' | 'order';

/** Links to the other pages of the schema. */
function SchemaLinks({current}: {current: SchemaPageId}): ReactNode {
  const pages: Record<SchemaPageId, ReactNode> = {
    index: <Translate id="dbSchema.schema.title">Schema</Translate>,
    relationships: (
      <Translate id="dbSchema.relationships.title">Relationships</Translate>
    ),
    explorer: <Translate id="dbSchema.explorer.title">Explorer</Translate>,
    order: <Translate id="dbSchema.order.title">Insertion order</Translate>,
  };
  const paths = {
    index: useDocPath('database/schema/index'),
    relationships: useDocPath('database/schema/relationships'),
    explorer: useDocPath('database/schema/explorer'),
    order: useDocPath('database/schema/order'),
  };
  return (
    <ul className={styles.schemaLinks}>
      {(Object.keys(pages) as SchemaPageId[])
        .filter((page) => page !== current)
        .map((page) => (
          <li key={page}>
            <Link to={paths[page]}>{pages[page]}</Link>
          </li>
        ))}
    </ul>
  );
}

/**
 * Overview of the schema: the tables, columns and foreign keys in tabs (the
 * query string "view" selects one).
 */
function SchemaOverview(): ReactNode {
  const schema = useSchema();
  const {tables, foreignKeys} = schema;
  const tablesCount = useTablesCount();
  const columns: TableColumn<Table>[] = [
    {
      id: 'name',
      label: labels.table(),
      text: (table) => table.name,
      weight: 1,
      render: (table) => <TableLink table={table.name} />,
    },
    {
      id: 'columns',
      label: translate({id: 'dbSchema.label.columns', message: 'Columns'}),
      text: (table) => String(table.columns.length),
      numeric: true,
    },
    {
      id: 'parents',
      label: labels.parents(),
      text: (table) => String(parentNames(table).length),
      numeric: true,
    },
    {
      id: 'children',
      label: labels.children(),
      text: (table) => String(schema.childNames(table.name).length),
      numeric: true,
    },
  ];
  if (tables.some((table) => table.comment)) {
    columns.push({id: 'comment', label: labels.comment(), text: (t) => t.comment});
  }
  return (
    <>
      <p>
        <Translate
          id="dbSchema.tables.intro"
          description="Introduction of the database schema"
          values={{
            tables: tablesCount(tables.length),
            columns: columnCount(tables),
            foreignKeys: foreignKeys.length,
            migrations: (
              <Link to={useDocPath('database/migrations')}>
                <Translate id="dbSchema.tables.intro.migrations">
                  Liquibase migrations
                </Translate>
              </Link>
            ),
          }}>
          {'The NumaHOP database has {tables}, {columns} columns and {foreignKeys} foreign keys. This schema is generated from the database created by the {migrations}.'}
        </Translate>
      </p>
      <SchemaLinks current="index" />
      <Tabs queryString="view" lazy>
        <TabItem
          value="tables"
          label={`${translate({id: 'dbSchema.tables.title', message: 'Tables'})} (${tables.length})`}>
          <FilterableTable rows={tables} columns={columns} rowKey={(t) => t.name} />
        </TabItem>
        <TabItem
          value="columns"
          label={`${translate({id: 'dbSchema.columns.title', message: 'Columns'})} (${columnCount(tables)})`}>
          <ColumnsSearch />
        </TabItem>
        <TabItem
          value="foreign-keys"
          label={`${translate({id: 'dbSchema.foreignKeys.title', message: 'Foreign keys'})} (${foreignKeys.length})`}>
          <ForeignKeysSearch />
        </TabItem>
      </Tabs>
    </>
  );
}

type ColumnRow = {table: Table; column: Column};

function ColumnsSearch(): ReactNode {
  const {tables} = useSchema();
  const rows: ColumnRow[] = tables.flatMap((table) =>
    table.columns.map((column) => ({table, column})),
  );
  const parent = ({table, column}: ColumnRow) =>
    table.foreignKeys.find((fk) => fk.columns.includes(column.name));
  const columns: TableColumn<ColumnRow>[] = [
    {
      id: 'table',
      label: labels.table(),
      text: (row) => row.table.name,
      // The column names first: searching a column finds it before the
      // columns of the tables with this word in their name.
      weight: 1,
      render: (row) => <TableLink table={row.table.name} />,
    },
    {
      id: 'column',
      label: labels.column(),
      text: (row) => row.column.name,
      weight: 2,
      render: (row) => (
        <TableLink table={row.table.name} column={row.column.name}>
          {row.column.name}
        </TableLink>
      ),
    },
    {id: 'type', label: labels.type(), text: (row) => row.column.type, render: (row) => <Code>{row.column.type}</Code>},
    {id: 'nullable', label: labels.nullable(), text: (row) => yesNo(row.column.nullable)},
    {
      id: 'default',
      label: labels.default(),
      text: (row) => row.column.default ?? '',
      render: (row) => row.column.default !== null && <Code>{row.column.default}</Code>,
    },
    {id: 'key', label: labels.key(), text: (row) => keyMarkers(row.table, row.column.name)},
    {
      id: 'parent',
      label: translate({
        id: 'dbSchema.label.references',
        message: 'References',
        description: 'Header of the column referenced by a foreign key column',
      }),
      text: (row) => {
        const fk = parent(row);
        return fk ? `${fk.referencedTable}.${fk.referencedColumns[fk.columns.indexOf(row.column.name)]}` : '';
      },
      render: (row) => {
        const fk = parent(row);
        return fk && (
          <TableLink
            table={fk.referencedTable}
            column={fk.referencedColumns[fk.columns.indexOf(row.column.name)]}
          />
        );
      },
    },
  ];
  if (rows.some((row) => row.column.comment)) {
    columns.push({id: 'comment', label: labels.comment(), text: (row) => row.column.comment});
  }
  return (
    <>
      <p>
        <Translate
          id="dbSchema.columns.intro"
          description="Introduction of the page listing the columns of every database table"
          values={{count: rows.length}}>
          {'The {count} columns of the tables. Filter them by name, type or table, several words narrow the search. The columns whose name matches come first, then the columns of the tables whose name matches.'}
        </Translate>
      </p>
      <FilterableTable
        rows={rows}
        columns={columns}
        rowKey={(row) => `${row.table.name}.${row.column.name}`}
      />
    </>
  );
}

function ForeignKeysSearch(): ReactNode {
  const {foreignKeys} = useSchema();
  const columns = foreignKeyColumns();
  return (
    <>
      <p>
        <Translate
          id="dbSchema.foreignKeys.intro"
          description="Introduction of the page listing the foreign keys of the database"
          values={{count: foreignKeys.length}}>
          {'The {count} foreign keys of the database. The child column references a row of the parent table.'}
        </Translate>
      </p>
      <FilterableTable
        rows={foreignKeys}
        columns={columns}
        rowKey={(fk) => `${fk.table}.${fk.name}`}
      />
    </>
  );
}

function Relationships(): ReactNode {
  const schema = useSchema();
  const {tables} = schema;
  const tablesCount = useTablesCount();
  const linked = tables.filter(
    (table) => table.foreignKeys.length || schema.childNames(table.name).length,
  );
  const orphans = tables.filter((table) => !linked.includes(table));
  return (
    <>
      <p>
        <Translate
          id="dbSchema.relationships.intro"
          description="Introduction of the diagram of every database table"
          values={{tables: tablesCount(linked.length)}}>
          {'The foreign keys between the {tables} having relationships. Display the diagram in full screen to zoom in.'}
        </Translate>
      </p>
      <SchemaLinks current="relationships" />
      <SchemaDiagram value={erDiagram(schema, linked.map((t) => t.name), {attributes: 'none'})} />

      <Heading as="h2" id="orphans">
        <Translate
          id="dbSchema.relationships.orphans"
          description="Title of the list of the database tables without foreign keys">
          Tables without relationships
        </Translate>
      </Heading>
      <p>
        <Translate
          id="dbSchema.relationships.orphans.intro"
          description="Introduction of the list of the database tables without foreign keys"
          values={{tables: tablesCount(orphans.length)}}>
          {'These {tables} have no foreign key and no other table references them.'}
        </Translate>
      </p>
      <ul className={styles.orphans}>
        {orphans.map((table) => (
          <li key={table.name}>
            <TableLink table={table.name} />
          </li>
        ))}
      </ul>
    </>
  );
}

function TableList({tables: list}: {tables: Table[]}): ReactNode {
  return (
    <ol>
      {list.map((table) => (
        <li key={table.name}>
          <TableLink table={table.name} />
        </li>
      ))}
    </ol>
  );
}

function Order(): ReactNode {
  const {insertionOrder, selfReferencing} = useSchema();
  const tablesCount = useTablesCount();
  const {tables: order, deferred} = insertionOrder;
  return (
    <>
      <p>
        <Translate
          id="dbSchema.order.intro"
          description="Introduction of the page giving the insertion and deletion order of the database tables">
          {'The order in which to insert the rows of the tables, the parents before their children, and to delete them, the children first. The tables are created and dropped in the same order.'}
        </Translate>
      </p>
      <SchemaLinks current="order" />
      {deferred.length > 0 && (
        <>
          <p>
            <Translate
              id="dbSchema.order.deferred"
              description="Explanation of the foreign keys of a cycle, listed below">
              {'These foreign keys form a cycle: insert their rows with NULL in these columns and set them once the referenced rows are inserted. Set them to NULL before deleting the rows.'}
            </Translate>
          </p>
          <ul>
            {deferred.flatMap((fk) =>
              fk.columns.map((column, i) => (
                <li key={`${fk.name}.${column}`}>
                  <TableLink table={fk.table} column={column} />
                  {' → '}
                  <TableLink table={fk.referencedTable} column={fk.referencedColumns[i]} />
                </li>
              )),
            )}
          </ul>
        </>
      )}
      {selfReferencing.length > 0 && (
        <p>
          <Translate
            id="dbSchema.order.selfReferencing"
            description="Explanation of the database tables referencing themselves, listed after"
            values={{
              tables: tablesCount(selfReferencing.length),
              list: (
                <>
                  {selfReferencing.map((table, i) => (
                    <React.Fragment key={table.name}>
                      {i > 0 && ', '}
                      <TableLink table={table.name} />
                    </React.Fragment>
                  ))}
                </>
              ),
            }}>
            {'These {tables} reference themselves, a row is inserted after the row it references: {list}.'}
          </Translate>
        </p>
      )}
      <div className={styles.orders}>
        <section>
          <Heading as="h2" id="insertion">
            <Translate id="dbSchema.order.insertion" description="Title of the list of the database tables in insertion order">
              Insertion order
            </Translate>
          </Heading>
          <TableList tables={order} />
        </section>
        <section>
          <Heading as="h2" id="deletion">
            <Translate id="dbSchema.order.deletion" description="Title of the list of the database tables in deletion order">
              Deletion order
            </Translate>
          </Heading>
          <TableList tables={[...order].reverse()} />
        </section>
      </div>
    </>
  );
}

function ExplorerContent(): ReactNode {
  return (
    <>
      <p>
        <Translate
          id="dbSchema.explorer.intro"
          description="Introduction of the schema explorer">
          {'Explore the relationships table by table: the diagram displays the selected table and the tables at one foreign key from it. The pinned tables stay displayed, with their relationships.'}
        </Translate>
      </p>
      <SchemaLinks current="explorer" />
      <BrowserOnly>{() => <Explorer />}</BrowserOnly>
    </>
  );
}

/** A page of the schema, with the data of its version (its _schema.json). */
function withSchema(Page: () => ReactNode) {
  return function SchemaPageWithData({schema}: {schema: SchemaData}): ReactNode {
    return (
      <SchemaProvider data={schema}>
        <Page />
      </SchemaProvider>
    );
  };
}

export const SchemaPage = withSchema(SchemaOverview);
export const RelationshipsPage = withSchema(Relationships);
export const OrderPage = withSchema(Order);
export const ExplorerPage = withSchema(ExplorerContent);
