/**
 * Pins of the tables of the explorer diagram: a button on the top left
 * corner of each table, added to the svg rendered by mermaid (mermaid can't
 * add elements to the entities).
 *
 * Relies on the SVG of mermaid 12: the tables have the id
 * "<svg id>-entity-<name>-<n>" (see highlight.ts).
 */
import {useEffect, type RefObject} from 'react';
import {MermaidContainerClassName} from '@docusaurus/theme-mermaid/client';

export const PIN_CLASS = 'nh-pin';
const PINNED_CLASS = 'nh-pinned';
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Push pin, centered on 0, 16 units high. */
const PIN_PATH =
  'M-3-7h6v1.5h-1v4l3 2.5v1.5h-4v5l-1 1.5-1-1.5v-5h-4v-1.5l3-2.5v-4h-1z';

/** Table of a node of the diagram, or of an element in it. */
export function entityTable(element: Element): string | undefined {
  return element
    .closest('g.node[id*="-entity-"]')
    ?.id.match(/-entity-(.+)-\d+$/)?.[1];
}

/**
 * Room added to the left and top of the svg: the pins of the tables on these
 * sides would overflow it (radius and outline of the pins).
 */
const PIN_MARGIN = 14;

function makeRoom(svg: SVGSVGElement) {
  if (svg.dataset.nhPins) return;
  svg.dataset.nhPins = 'true';
  const {x, y, width, height} = svg.viewBox.baseVal;
  svg.setAttribute(
    'viewBox',
    `${x - PIN_MARGIN} ${y - PIN_MARGIN} ${width + PIN_MARGIN} ${height + PIN_MARGIN}`,
  );
  // Mermaid limits the width of the svg to the one of the diagram.
  const maxWidth = parseFloat(svg.style.maxWidth);
  if (maxWidth) svg.style.maxWidth = `${maxWidth + PIN_MARGIN}px`;
}

function createPin(node: SVGGraphicsElement, table: string): SVGGElement {
  // Top left corner of the table, in the coordinates of its node.
  const box = node.getBBox();
  const pin = document.createElementNS(SVG_NS, 'g');
  pin.setAttribute('class', PIN_CLASS);
  pin.setAttribute('transform', `translate(${box.x} ${box.y})`);
  pin.setAttribute('role', 'button');
  pin.setAttribute('tabindex', '0');
  pin.dataset.table = table;
  const title = document.createElementNS(SVG_NS, 'title');
  const circle = document.createElementNS(SVG_NS, 'circle');
  circle.setAttribute('r', '11');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', PIN_PATH);
  path.setAttribute('transform', 'rotate(30)');
  pin.append(title, circle, path);
  node.append(pin);
  return pin;
}

/**
 * Adds the pins to the tables of the diagram of the container, every time
 * mermaid renders it, and shows which tables are pinned. The clicks are
 * handled by the diagram (see SchemaDiagram).
 */
export function useTablePins(
  ref: RefObject<HTMLElement | null>,
  pinned: ReadonlySet<string> | undefined,
  labels: {pin: string; unpin: string},
): void {
  useEffect(() => {
    const container = ref.current;
    if (!container || !pinned) return undefined;
    const decorate = () => {
      const svg = container.querySelector<SVGSVGElement>(
        `.${MermaidContainerClassName} > svg`,
      );
      if (!svg) return;
      makeRoom(svg);
      for (const node of svg.querySelectorAll<SVGGraphicsElement>(
        'g.node[id*="-entity-"]',
      )) {
        const table = entityTable(node)!;
        const pin =
          node.querySelector<SVGGElement>(`:scope > .${PIN_CLASS}`) ??
          createPin(node, table);
        const isPinned = pinned.has(table);
        pin.classList.toggle(PINNED_CLASS, isPinned);
        pin.setAttribute('aria-pressed', String(isPinned));
        const label = isPinned ? labels.unpin : labels.pin;
        pin.setAttribute('aria-label', label);
        // Only when changed: the text would trigger the observer again.
        const title = pin.querySelector('title')!;
        if (title.textContent !== label) title.textContent = label;
      }
    };
    decorate();
    // The svg is rendered asynchronously, and again when the diagram or the
    // color mode changes. Adding the pins triggers the observer once more:
    // the nodes already have their pin then.
    const observer = new MutationObserver(decorate);
    observer.observe(container, {childList: true, subtree: true});
    return () => observer.disconnect();
  }, [ref, pinned, labels.pin, labels.unpin]);
}
