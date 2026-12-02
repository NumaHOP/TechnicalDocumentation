/**
 * Context menu of a table of the explorer: its page, exploring from it, its
 * pin. In a portal, over the page or in the diagram displayed in fullscreen
 * (the fullscreen element only displays its content).
 */
import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {createPortal} from 'react-dom';
import Link from '@docusaurus/Link';
import Translate, {translate} from '@docusaurus/Translate';

import {useDocPath} from './common';
import styles from './styles.module.css';

export type Menu = {table: string; x: number; y: number};

/** Space between the menu and the borders of the window. */
const MARGIN = 4;

export default function TableMenu({
  menu,
  selected,
  pinned,
  onSelect,
  onToggle,
  onClose,
}: {
  menu: Menu;
  selected: boolean;
  pinned: boolean;
  onSelect: () => void;
  onToggle: () => void;
  onClose: () => void;
}): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({left: menu.x, top: menu.y});
  const path = useDocPath(`database/schema/tables/${menu.table}`);

  // In the window, its first item focused.
  useLayoutEffect(() => {
    const element = ref.current!;
    const {width, height} = element.getBoundingClientRect();
    setPosition({
      left: Math.max(MARGIN, Math.min(menu.x, window.innerWidth - width - MARGIN)),
      top: Math.max(MARGIN, Math.min(menu.y, window.innerHeight - height - MARGIN)),
    });
    element.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menu]);

  // Closed by a click outside, or when the diagram moves under it.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const close = () => onClose();
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('wheel', close, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('wheel', close, true);
    };
  }, [onClose]);

  const keyDown = (event: React.KeyboardEvent) => {
    const items = [
      ...ref.current!.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ];
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape' || event.key === 'Tab') {
      // Not leaving the fullscreen overlay too.
      event.stopPropagation();
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    }
  };
  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={menu.table}
      className={styles.menu}
      style={position}
      onKeyDown={keyDown}>
      <div className={styles.menuTitle}>{menu.table}</div>
      <Link role="menuitem" className={styles.menuItem} to={path} onClick={onClose}>
        <Translate
          id="dbSchema.explorer.openPage"
          description="Item of the context menu of a table of the schema explorer opening the page of the table">
          Open the page of the table
        </Translate>
      </Link>
      {!selected && (
        <button type="button" role="menuitem" className={styles.menuItem} onClick={run(onSelect)}>
          <Translate id="dbSchema.table.explore">Explore from this table</Translate>
        </button>
      )}
      <button type="button" role="menuitem" className={styles.menuItem} onClick={run(onToggle)}>
        {pinned
          ? translate({id: 'dbSchema.diagram.unpin', message: 'Unpin the table'})
          : translate({id: 'dbSchema.diagram.pin', message: 'Pin the table'})}
      </button>
    </div>,
    document.fullscreenElement ?? document.body,
  );
}
