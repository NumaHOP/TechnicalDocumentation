/**
 * HTML table with a filter field and sortable columns. Every row is rendered
 * server side, so that the search plugin indexes them.
 *
 * The filter hides the rows instead of removing them: the large tables (1371
 * columns, each with links) would be mounted again when the filter is
 * cleared. It is applied in a deferred render, the field stays responsive.
 */
import React, {
  memo,
  useDeferredValue,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import Translate, {translate} from '@docusaurus/Translate';
import {usePluralForm} from '@docusaurus/theme-common';

import styles from './styles.module.css';

export type TableColumn<T> = {
  id: string;
  label: ReactNode;
  /** Text of the cell, used to filter and sort the rows. */
  text: (row: T) => string;
  /** Content of the cell, the text by default. */
  render?: (row: T) => ReactNode;
  numeric?: boolean;
};

type Sort = {column: string; descending: boolean} | null;

type RowProps = {row: unknown; columns: TableColumn<unknown>[]};

/** The cells of a row, rendered once: showing or hiding the row keeps them. */
const Cells = memo(function Cells({row, columns}: RowProps): ReactNode {
  return columns.map((column) => (
    <td key={column.id} className={column.numeric ? styles.numeric : undefined}>
      {column.render ? column.render(row) : column.text(row)}
    </td>
  ));
});

const Row = memo(function Row({hidden, ...props}: RowProps & {hidden: boolean}) {
  return (
    <tr hidden={hidden}>
      <Cells {...props} />
    </tr>
  );
});

export default function FilterableTable<T>({
  rows,
  columns,
  rowKey,
  filter = true,
}: {
  rows: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string;
  filter?: boolean;
}): ReactNode {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>(null);
  const filterId = useId();
  const {selectMessage} = usePluralForm();

  const deferredQuery = useDeferredValue(query);

  // Lower case texts of the cells, by row.
  const texts = useMemo(
    () => new Map(rows.map((row) => [row, columns.map((c) => c.text(row).toLowerCase())])),
    [rows, columns],
  );

  const sorted = useMemo(() => {
    const column = columns.find((c) => c.id === sort?.column);
    if (!column || !sort) return rows;
    const compare = column.numeric
      ? (a: T, b: T) => Number(column.text(a)) - Number(column.text(b))
      : (a: T, b: T) => column.text(a).localeCompare(column.text(b));
    return [...rows].sort((a, b) => (sort.descending ? compare(b, a) : compare(a, b)));
  }, [rows, columns, sort]);

  // Rows having every term of the filter in one of their cells.
  const shown = useMemo(() => {
    const terms = deferredQuery.toLowerCase().split(/\s+/).filter(Boolean);
    return new Set(
      rows.filter((row) =>
        terms.every((term) => texts.get(row)!.some((text) => text.includes(term))),
      ),
    );
  }, [rows, texts, deferredQuery]);

  const toggleSort = (id: string) =>
    setSort((current) =>
      current?.column === id
        ? current.descending
          ? null
          : {column: id, descending: true}
        : {column: id, descending: false},
    );

  return (
    <div className={styles.filterableTable}>
      {filter && (
        <div className={styles.filterBar}>
          <input
            id={filterId}
            type="search"
            className={styles.filter}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={translate({
              id: 'dbSchema.filter.placeholder',
              message: 'Filter the rows',
              description: 'Placeholder of the field filtering a table of the database schema',
            })}
            aria-label={translate({
              id: 'dbSchema.filter.label',
              message: 'Filter the rows of the table',
              description: 'Label of the field filtering a table of the database schema',
            })}
          />
          <span className={styles.filterCount} aria-live="polite">
            {selectMessage(
              shown.size,
              translate(
                {
                  id: 'dbSchema.filter.count',
                  message: '{shown} of {total} rows|{shown} of {total} rows',
                  description:
                    'Number of rows displayed by a filtered table of the database schema, plural forms (of the displayed rows) separated by |',
                },
                {shown: shown.size, total: rows.length},
              ),
            )}
          </span>
        </div>
      )}
      <div className={styles.scroller}>
        <table className={styles.table}>
          <thead>
            <tr>
              {columns.map((column) => {
                const sorted = sort?.column === column.id ? sort : null;
                return (
                  <th
                    key={column.id}
                    aria-sort={
                      sorted ? (sorted.descending ? 'descending' : 'ascending') : undefined
                    }>
                    <button
                      type="button"
                      className={`clean-btn ${styles.sortButton}`}
                      title={translate({
                        id: 'dbSchema.sort',
                        message: 'Sort by this column',
                        description: 'Title of the headers of the tables of the database schema',
                      })}
                      onClick={() => toggleSort(column.id)}>
                      {column.label}
                      <span className={styles.sortIndicator} aria-hidden="true">
                        {sorted ? (sorted.descending ? '▼' : '▲') : '⇅'}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <Row
                key={rowKey(row)}
                row={row}
                columns={columns as TableColumn<unknown>[]}
                hidden={!shown.has(row)}
              />
            ))}
            {!shown.size && (
              <tr>
                <td colSpan={columns.length} className={styles.empty}>
                  <Translate
                    id="dbSchema.filter.empty"
                    description="Displayed when no row of a table of the database schema matches the filter">
                    No row matches the filter.
                  </Translate>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
