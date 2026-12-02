/**
 * Relationships of the tables to themselves, drawn again: the layouts draw
 * them as a flat arch on top of the table, too short for the crow's foot
 * markers, which lie on the curve. They become a taller loop on top of the
 * table (under it when a table above is too close), with straight ends
 * holding the markers. The other relationships are on the left and right
 * sides of the tables (left to right layout), the loop crosses none.
 *
 * Relies on the SVG of mermaid 12 (see highlight.ts): the line has the id
 * "<svg id>-id_entity-<name>-<n>_entity-<name>-<n>_<n>", its label the
 * data-id "id_entity-...".
 */
import {useEffect, type RefObject} from 'react';
import {MermaidContainerClassName} from '@docusaurus/theme-mermaid/client';

const SELF_LOOP = /^id_(entity-.+-\d+)_\1_\d+$/;
/** Height of the loop: the markers take about 20 units. */
const HEIGHT = 36;
const RADIUS = 8;
/** Space around the label. */
const LABEL_GAP = 4;

/** The outline of a table (rows and header), not its pin. */
function outline(node: Element): SVGGraphicsElement {
  return (
    node.querySelector<SVGGraphicsElement>(
      ':scope > .outer-path, :scope > rect.label-container',
    ) ?? (node as SVGGraphicsElement)
  );
}

const fixed = new WeakSet<SVGSVGElement>();

/** Bounding box of an element in the coordinates of another one. */
function boxIn(element: SVGGraphicsElement, reference: SVGGraphicsElement): DOMRect {
  const matrix = reference.getScreenCTM()!.inverse().multiply(element.getScreenCTM()!);
  const box = element.getBBox();
  const corners = [
    new DOMPoint(box.x, box.y).matrixTransform(matrix),
    new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(matrix),
  ];
  return new DOMRect(
    Math.min(corners[0]!.x, corners[1]!.x),
    Math.min(corners[0]!.y, corners[1]!.y),
    Math.abs(corners[1]!.x - corners[0]!.x),
    Math.abs(corners[1]!.y - corners[0]!.y),
  );
}

function fixSelfLoops(svg: SVGSVGElement) {
  if (fixed.has(svg)) return;
  fixed.add(svg);
  let top = Infinity;
  let bottom = -Infinity;
  for (const line of svg.querySelectorAll<SVGPathElement>('path.relationshipLine')) {
    const id = line.id.slice(svg.id.length + 1);
    const entity = id.match(SELF_LOOP)?.[1];
    if (!entity) continue;
    const node = svg.getElementById(`${svg.id}-${entity}`);
    const parent = line.parentElement as unknown as SVGGraphicsElement | null;
    if (!node || !parent) continue;
    const label = svg.querySelector<SVGGraphicsElement>(
      `g.edgeLabel:has(> [data-id="${id}"])`,
    );
    const labelHeight = label?.getBBox().height ?? 0;
    const table = boxIn(outline(node), parent);

    // Free space above and under the table, up to the closest tables.
    let above = Infinity;
    let under = Infinity;
    for (const other of svg.querySelectorAll('g.node[id*="-entity-"]')) {
      if (other === node) continue;
      const box = boxIn(outline(other), parent);
      if (box.right < table.left || box.left > table.right) continue;
      if (box.bottom <= table.top) above = Math.min(above, table.top - box.bottom);
      if (box.top >= table.bottom) under = Math.min(under, box.top - table.bottom);
    }
    const needed = HEIGHT + labelHeight + 2 * LABEL_GAP;
    const side = above < needed && under >= needed ? 1 : -1;

    // From the left end (child side, start of the line) to the right one.
    const border = side < 0 ? table.top : table.bottom;
    const end = border + side * HEIGHT;
    const middle = table.x + table.width / 2;
    const spread = Math.min(table.width / 4, 60);
    const [x0, x1] = [middle - spread, middle + spread];
    line.setAttribute(
      'd',
      `M${x0},${border}V${end - side * RADIUS}Q${x0},${end} ${x0 + RADIUS},${end}` +
        `H${x1 - RADIUS}Q${x1},${end} ${x1},${end - side * RADIUS}V${border}`,
    );

    // The label beyond the loop, in the middle.
    const labelMiddle = end + side * (LABEL_GAP + labelHeight / 2);
    label?.setAttribute('transform', `translate(${middle}, ${labelMiddle})`);
    const extent = labelMiddle + side * (labelHeight / 2 + LABEL_GAP);
    top = Math.min(top, extent);
    bottom = Math.max(bottom, extent);
  }

  // The loops of the tables at the top or bottom would overflow the svg.
  const {x, y, width, height} = svg.viewBox.baseVal;
  const before = Math.max(0, y - top);
  const after = Math.max(0, bottom - (y + height));
  if (before || after) {
    svg.setAttribute('viewBox', `${x} ${y - before} ${width} ${height + before + after}`);
  }
}

/** Draws again the relationships of the tables to themselves, at each render. */
export function useSelfLoops(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const container = ref.current;
    if (!container) return undefined;
    const fix = () => {
      const svg = container.querySelector<SVGSVGElement>(
        `.${MermaidContainerClassName} > svg`,
      );
      if (svg) fixSelfLoops(svg);
    };
    fix();
    // The svg is rendered asynchronously, and again when the diagram or the
    // color mode changes.
    const observer = new MutationObserver(fix);
    observer.observe(container, {childList: true, subtree: true});
    return () => observer.disconnect();
  }, [ref]);
}
