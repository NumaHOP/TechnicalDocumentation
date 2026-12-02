/**
 * Elements shared by the pages of the database schema.
 */
import React, {useId, useRef, type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useBrokenLinks from '@docusaurus/useBrokenLinks';
import {useHistory} from '@docusaurus/router';
import Translate, {translate} from '@docusaurus/Translate';
import {useActiveVersion} from '@docusaurus/plugin-content-docs/client';
import {usePluralForm, useStorageSlot} from '@docusaurus/theme-common';
import Mermaid from '@theme/Mermaid';
import {
  ToolbarButton,
  ToolbarExtrasContext,
} from '@site/src/theme/Mermaid/fullscreen';

import {SchemaContext, schemaOf, type SchemaData} from './data';
import {useEdgeHighlight} from './highlight';
import {entityTable, PIN_CLASS, useTablePins} from './pins';
import {useSelfLoops} from './selfLoops';
import styles from './styles.module.css';

type Docs = NonNullable<ReturnType<typeof useActiveVersion>>['docs'];

// Shared by the links: the tables have thousands of them.
const docPathsCache = new WeakMap<Docs, Map<string, string>>();

/** Gives the schema of a version to the components (see useSchema). */
export function SchemaProvider({
  data,
  children,
}: {
  data: SchemaData;
  children: ReactNode;
}): ReactNode {
  return <SchemaContext.Provider value={schemaOf(data)}>{children}</SchemaContext.Provider>;
}

/** Path of the pages of the developer docs, by doc id. */
function useDocPaths(): Map<string, string> {
  const docs = useActiveVersion('default')?.docs ?? [];
  let paths = docPathsCache.get(docs);
  if (!paths) {
    paths = new Map(docs.map((doc) => [doc.id, doc.path]));
    docPathsCache.set(docs, paths);
  }
  return paths;
}

export function useDocPath(id: string): string {
  const path = useDocPaths().get(id);
  if (!path) throw new Error(`Unknown doc ${id}`);
  return path;
}

export function columnAnchor(column: string): string {
  return `column-${column}`;
}

/** Target of the links to a column, declared to the broken links checker. */
export function ColumnName({column}: {column: string}): ReactNode {
  const id = columnAnchor(column);
  useBrokenLinks().collectAnchor(id);
  return (
    <span id={id} className={clsx(styles.code, styles.anchor)}>
      {column}
    </span>
  );
}

/** Link to the page of a table, or to one of its columns. */
export function TableLink({
  table,
  column,
  children,
}: {
  table: string;
  column?: string;
  /** Text of the link, the table and column names by default. */
  children?: ReactNode;
}): ReactNode {
  const path = useDocPath(`database/schema/tables/${table}`);
  return (
    <Link
      to={column ? `${path}#${columnAnchor(column)}` : path}
      className={styles.code}>
      {children ??
        (column ? (
          <>
            {table}.<wbr />
            {column}
          </>
        ) : (
          table
        ))}
    </Link>
  );
}

export function yesNo(value: boolean): string {
  return value
    ? translate({id: 'dbSchema.yes', message: 'yes', description: 'Yes in a table of the database schema'})
    : translate({id: 'dbSchema.no', message: 'no', description: 'No in a table of the database schema'});
}

/** List of values in a table cell, one per line. */
export function CellList({children}: {children: ReactNode[]}): ReactNode {
  return (
    <ul className={styles.cellList}>
      {children.map((child, index) => (
        <li key={index}>{child}</li>
      ))}
    </ul>
  );
}

export function Code({children}: {children: ReactNode}): ReactNode {
  return <span className={styles.code}>{children}</span>;
}

/** Labels of the columns of the tables, shared by the pages. */
export const labels = {
  table: () =>
    translate({id: 'dbSchema.label.table', message: 'Table', description: 'Header of a table column listing database tables'}),
  column: () =>
    translate({id: 'dbSchema.label.column', message: 'Column', description: 'Header of a table column listing database columns'}),
  type: () =>
    translate({id: 'dbSchema.label.type', message: 'Type', description: 'Header of the type of a database column'}),
  nullable: () =>
    translate({id: 'dbSchema.label.nullable', message: 'Nullable', description: 'Header telling if a database column accepts NULL'}),
  default: () =>
    translate({id: 'dbSchema.label.default', message: 'Default', description: 'Header of the default value of a database column'}),
  key: () =>
    translate({id: 'dbSchema.label.key', message: 'Key', description: 'Header of the keys (PK, FK, UK) of a database column'}),
  comment: () =>
    translate({id: 'dbSchema.label.comment', message: 'Comment', description: 'Header of the comment of a database table or column'}),
  parents: () =>
    translate({id: 'dbSchema.label.parents', message: 'Parents', description: 'Header of the tables or columns referenced by foreign keys'}),
  children: () =>
    translate({id: 'dbSchema.label.children', message: 'Children', description: 'Header of the tables or columns referencing a table with foreign keys'}),
};

/**
 * Emphasis of a table of a diagram: header in the primary color and thicker
 * border (not a bold title: mermaid sizes the texts for their font weight). The svg is rendered in the browser, the id of the table is
 * "<svg id>-entity-<name>-<n>" (the table names contain no dash). The styles
 * of mermaid are set with the id of the svg, hence the !important.
 */
function focusStyle(diagram: string, table: string): string {
  const node = `[data-diagram="${diagram}"] g.node[id*="-entity-${table}-"]`;
  return `
    ${node} .outer-path path {
      fill: var(--ifm-color-primary) !important;
      stroke: var(--ifm-color-primary) !important;
      stroke-width: 3px !important;
    }
    ${node} .label.name,
    ${node} .label.name * {
      color: var(--ifm-font-color-base-inverse) !important;
      fill: var(--ifm-font-color-base-inverse) !important;
    }
  `;
}

/**
 * Entity relationship diagram. Clicking the title of a table opens its page
 * (mermaid can't link the entities of these diagrams), or clicking a table
 * selects it with `onSelect`. Hovering a relationship or a table highlights
 * it. With `pins`, a button on each table pins it.
 */
export function SchemaDiagram({
  value,
  focus,
  note,
  onSelect,
  onMenu,
  pins,
}: {
  value: string;
  /** Table emphasized in the diagram. */
  focus?: string;
  /** Displayed after the legend. */
  note?: ReactNode;
  /** Called with the clicked table, instead of opening its page. */
  onSelect?: (table: string) => void;
  /** Called with the table and the point of a context menu (right click). */
  onMenu?: (table: string, point: {x: number; y: number}) => void;
  pins?: {pinned: ReadonlySet<string>; toggle: (table: string) => void};
}): ReactNode {
  const id = useId();
  const paths = useDocPaths();
  const history = useHistory();
  const ref = useRef<HTMLDivElement>(null);
  // Where the pointer was pressed: releasing it after panning the diagram
  // (fullscreen) is a click too, ignored. Captured: the pan and zoom stops
  // the propagation of the pointer events.
  const pressed = useRef({x: 0, y: 0});
  // Shared by the diagrams of every page, enabled by default.
  const [disabled, storage] = useStorageSlot('nh.dbSchema.highlightDisabled');
  const highlight = disabled !== 'true';
  useSelfLoops(ref);
  useEdgeHighlight(ref, highlight);
  useTablePins(ref, pins?.pinned, {
    pin: translate({
      id: 'dbSchema.diagram.pin',
      message: 'Pin the table',
      description: 'Label of the button of a table of the schema explorer keeping it displayed',
    }),
    unpin: translate({
      id: 'dbSchema.diagram.unpin',
      message: 'Unpin the table',
      description: 'Label of the button of a pinned table of the schema explorer',
    }),
  });
  const toggle = (
    <ToolbarButton
      icon="relationships"
      pressed={highlight}
      label={translate({
        id: 'dbSchema.diagram.highlight',
        message: 'Highlight the relationships on hover',
        description: 'Label of the toggle button of the database diagrams highlighting the relationships under the mouse',
      })}
      onClick={() => (highlight ? storage.set('true') : storage.del())}
    />
  );
  const click = (event: React.MouseEvent) => {
    const {x, y} = pressed.current;
    if (Math.hypot(event.clientX - x, event.clientY - y) > 5) return;
    const target = event.target as Element;
    const table = entityTable(target);
    if (!table) return;
    if (target.closest(`.${PIN_CLASS}`)) {
      pins?.toggle(table);
      return;
    }
    if (onSelect) {
      onSelect(table);
      return;
    }
    // The title of a table or the header behind it (the rows of the columns
    // cover the rest of the outer path). A table without columns is only a
    // title.
    if (
      target.closest('g.node')!.querySelector('.outer-path') &&
      !target.closest('.label.name, .outer-path')
    ) {
      return;
    }
    const path = paths.get(`database/schema/tables/${table}`);
    if (path) history.push(path);
  };
  const contextMenu = (event: React.MouseEvent) => {
    const target = event.target as Element;
    const table = onMenu && entityTable(target);
    if (!table) return;
    event.preventDefault();
    // From the keyboard (context menu key on a pin), no point: the element.
    if (!event.clientX && !event.clientY) {
      const box = target.getBoundingClientRect();
      onMenu(table, {x: box.right, y: box.bottom});
    } else {
      onMenu(table, {x: event.clientX, y: event.clientY});
    }
  };
  const keyDown = (event: React.KeyboardEvent) => {
    const pin = (event.target as Element).closest?.(`.${PIN_CLASS}`);
    if (pin && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      pins?.toggle(entityTable(pin)!);
    }
  };
  return (
    <figure className={styles.diagram} data-diagram={id}>
      {focus && (
        // Not as text: the build minifies the inline styles of the HTML, the
        // text would differ from the rendered one and fail the hydration.
        <style dangerouslySetInnerHTML={{__html: focusStyle(id, focus)}} />
      )}
      {/* The keyboard reaches the pins (focusable), the tables are
          selected with the field of the explorer. */}
      <div
        ref={ref}
        className={clsx(styles.diagramClickable, onSelect && styles.diagramSelectable)}
        onPointerDownCapture={(event) => {
          pressed.current = {x: event.clientX, y: event.clientY};
        }}
        onClick={click}
        onContextMenu={contextMenu}
        onKeyDown={keyDown}>
        <ToolbarExtrasContext.Provider value={toggle}>
          <Mermaid value={value} />
        </ToolbarExtrasContext.Provider>
      </div>
      <figcaption className={styles.legend}>
        <Translate
          id="dbSchema.diagram.legend"
          description="Legend of the entity relationship diagrams of the database schema">
          Crow's foot notation: a dashed line is a foreign key outside the
          primary key of the child table.
        </Translate>{' '}
        {onSelect ? (
          <Translate
            id="dbSchema.diagram.select"
            description="Legend of the diagram of the schema explorer">
            Click a table to display its relationships, right-click it to open
            its page, pin a table with the button on its top left corner to
            keep it displayed.
          </Translate>
        ) : (
          <Translate
            id="dbSchema.diagram.open"
            description="Legend of the entity relationship diagrams of the database schema">
            Click the title of a table to open its page.
          </Translate>
        )}
        {note && <> {note}</>}
      </figcaption>
    </figure>
  );
}

/** Returns a function formatting a number of tables ("1 table", "2 tables"). */
export function useTablesCount(): (count: number) => string {
  const {selectMessage} = usePluralForm();
  return (count) =>
    selectMessage(
      count,
      translate(
        {
          id: 'dbSchema.tablesCount',
          message: '1 table|{count} tables',
          description: 'Number of database tables, plural forms separated by |',
        },
        {count},
      ),
    );
}
