/**
 * Schema explorer: the selected table, the tables at one foreign key from it
 * and the pinned tables. Clicking a table selects it.
 *
 * The state is in the query string (?table=doc_unit&pinned=lot_lot,train_train):
 * the views can be shared and the browser history goes back to the previous
 * tables. Rendered in the browser only: the diagram is anyway.
 */
import React, {useCallback, useId, useMemo, useState, type ReactNode} from 'react';
import {useHistory, useLocation} from '@docusaurus/router';
import Translate, {translate} from '@docusaurus/Translate';

import {SchemaDiagram, TableLink, useTablesCount} from './common';
import {parentNames, useSchema, type Schema} from './data';
import {erDiagram} from './diagram';
import styles from './styles.module.css';
import TableMenu, {type Menu} from './TableMenu';

function neighbors(schema: Schema, name: string): string[] {
  return [
    ...new Set([...parentNames(schema.getTable(name)), ...schema.childNames(name)]),
  ].filter((neighbor) => neighbor !== name);
}

/** Table displayed first: the one with the most relationships. */
function defaultTable(schema: Schema): string {
  return schema.tables.reduce((best, table) =>
    neighbors(schema, table.name).length > neighbors(schema, best.name).length
      ? table
      : best,
  ).name;
}

type State = {table: string; pinned: string[]};

function parse(schema: Schema, search: string): State {
  const names = new Set(schema.tables.map((table) => table.name));
  const params = new URLSearchParams(search);
  const table = params.get('table');
  return {
    table: table && names.has(table) ? table : defaultTable(schema),
    pinned: [...new Set((params.get('pinned') ?? '').split(','))].filter((name) =>
      names.has(name),
    ),
  };
}

/** State in the query string, a new history entry when `push`. */
function useExplorerState(schema: Schema): [State, (state: State, push: boolean) => void] {
  const location = useLocation();
  const history = useHistory();
  const state = useMemo(() => parse(schema, location.search), [schema, location.search]);
  const setState = ({table, pinned}: State, push: boolean) => {
    // The table names need no encoding, the commas stay readable.
    const search = `?table=${table}${pinned.length ? `&pinned=${pinned.join(',')}` : ''}`;
    if (push) history.push({search});
    else history.replace({search});
  };
  return [state, setState];
}

export default function Explorer(): ReactNode {
  const schema = useSchema();
  const names = useMemo(() => new Set(schema.tables.map((t) => t.name)), [schema]);
  const [{table, pinned}, setState] = useExplorerState(schema);
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<Menu | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const listId = useId();
  const tablesCount = useTablesCount();
  const pinnedSet = useMemo(() => new Set(pinned), [pinned]);
  const close = useMemo(() => neighbors(schema, table), [schema, table]);

  // The relationships of the selected and of the pinned tables: the ones
  // between the other tables would hide the paths from the selected one.
  const value = useMemo(
    () =>
      erDiagram(schema, new Set([table, ...close, ...pinned]), {
        focus: table,
        attributes: 'keys',
        elk: true,
        relationships: (fk) =>
          [fk.table, fk.referencedTable].some(
            (name) => name === table || pinnedSet.has(name),
          ),
      }),
    [schema, table, close, pinned, pinnedSet],
  );

  const select = (name: string) => {
    if (name !== table) setState({table: name, pinned}, true);
  };
  const toggle = (name: string) =>
    setState(
      {
        table,
        pinned: pinnedSet.has(name)
          ? pinned.filter((other) => other !== name)
          : [...pinned, name],
      },
      false,
    );

  return (
    <>
      <div className={styles.explorerBar}>
        <input
          type="search"
          list={listId}
          className={styles.filter}
          value={query}
          onChange={(event) => {
            const value = event.target.value.trim();
            if (names.has(value)) {
              select(value);
              setQuery('');
            } else {
              setQuery(event.target.value);
            }
          }}
          placeholder={translate({
            id: 'dbSchema.explorer.search',
            message: 'Select a table',
            description: 'Placeholder of the field selecting a table in the schema explorer',
          })}
          aria-label={translate({
            id: 'dbSchema.explorer.search',
            message: 'Select a table',
          })}
        />
        <datalist id={listId}>
          {schema.tables.map((t) => (
            <option key={t.name} value={t.name} />
          ))}
        </datalist>
        {pinned.length > 0 && (
          <button
            type="button"
            className="button button--sm button--outline button--secondary"
            onClick={() => setState({table, pinned: []}, false)}>
            <Translate
              id="dbSchema.explorer.unpinAll"
              description="Button removing every pin of the schema explorer"
              values={{count: pinned.length}}>
              {'Unpin all ({count})'}
            </Translate>
          </button>
        )}
      </div>
      <p>
        {close.length === 0 ? (
          <Translate
            id="dbSchema.explorer.noRelationship"
            description="Description of the diagram of the schema explorer when the selected table has no relationship"
            values={{table: <TableLink table={table} />}}>
            {'{table} has no relationship with another table.'}
          </Translate>
        ) : (
          <Translate
            id="dbSchema.explorer.selected"
            description="Description of the diagram of the schema explorer: the selected table and the number of tables related to it"
            values={{
              table: <TableLink table={table} />,
              tables: tablesCount(close.length),
            }}>
            {'{table} and the {tables} related to it.'}
          </Translate>
        )}
      </p>
      <SchemaDiagram
        value={value}
        focus={table}
        onSelect={select}
        onMenu={(name, point) => setMenu({table: name, ...point})}
        pins={{pinned: pinnedSet, toggle}}
      />
      {menu && (
        <TableMenu
          menu={menu}
          selected={menu.table === table}
          pinned={pinnedSet.has(menu.table)}
          onSelect={() => select(menu.table)}
          onToggle={() => toggle(menu.table)}
          onClose={closeMenu}
        />
      )}
    </>
  );
}
