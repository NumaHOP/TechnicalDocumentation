/**
 * Highlight of the relationships of the entity relationship diagrams on
 * hover: a relationship (its line or label) or all the relationships of a
 * table, the other ones are dimmed.
 *
 * Relies on the SVG of mermaid 12: the line of a relationship has the id
 * "<svg id>-id_entity-<child>-<n>_entity-<parent>-<n>_<n>", its label the
 * data-id "id_entity-...", the tables the id "<svg id>-entity-<name>-<n>".
 */
import {useEffect, type RefObject} from 'react';
import {MermaidContainerClassName} from '@docusaurus/theme-mermaid/client';

type Edge = {
  line: Element;
  hitArea: Element;
  label: Element | null;
  /** Ids of the two tables. */
  ends: string[];
};

const EDGE_ID = /^id_(entity-.+?-\d+)_(entity-.+-\d+)_\d+$/;
const HIT_AREA = 'nh-edge-hit-area';
const HIGHLIGHTED = 'nh-highlighted';
const HAS_HIGHLIGHT = 'nh-has-highlight';

/** The svg of the diagram (the toolbar buttons have svg icons too). */
function diagramSvg(container: HTMLElement): SVGSVGElement | null {
  return container.querySelector(`.${MermaidContainerClassName} > svg`);
}

const edgesBySvg = new WeakMap<SVGSVGElement, Map<string, Edge>>();

/** Indexes the relationships of the svg and adds their hit areas. */
function prepare(svg: SVGSVGElement): Map<string, Edge> {
  let edges = edgesBySvg.get(svg);
  if (edges) return edges;
  edges = new Map();
  for (const line of svg.querySelectorAll('path.relationshipLine')) {
    const id = line.id.slice(svg.id.length + 1);
    const ends = id.match(EDGE_ID);
    if (!ends) continue;
    // A wider transparent copy of the line, easier to hover.
    const hitArea = line.cloneNode() as SVGPathElement;
    hitArea.removeAttribute('id');
    hitArea.removeAttribute('marker-start');
    hitArea.removeAttribute('marker-end');
    hitArea.setAttribute('class', HIT_AREA);
    hitArea.removeAttribute('style');
    hitArea.dataset.edge = id;
    line.after(hitArea);
    edges.set(id, {
      line,
      hitArea,
      label: svg.querySelector(`g.edgeLabel:has(> [data-id="${id}"])`),
      ends: [`${svg.id}-${ends[1]}`, `${svg.id}-${ends[2]}`],
    });
  }
  edgesBySvg.set(svg, edges);
  return edges;
}

/** Relationships to highlight for the hovered element. */
function hovered(target: Element, edges: Map<string, Edge>): Edge[] {
  const hitArea = target.closest(`.${HIT_AREA}`) as SVGElement | null;
  if (hitArea) return [edges.get(hitArea.dataset.edge!)!];
  const label = target.closest('g.edgeLabel')?.querySelector('[data-id]');
  if (label) {
    const edge = edges.get(label.getAttribute('data-id')!);
    return edge ? [edge] : [];
  }
  const table = target.closest('g.node')?.id;
  if (table) return [...edges.values()].filter((e) => e.ends.includes(table));
  return [];
}

function clear(svg: SVGSVGElement) {
  svg.classList.remove(HAS_HIGHLIGHT);
  svg
    .querySelectorAll(`.${HIGHLIGHTED}`)
    .forEach((element) => element.classList.remove(HIGHLIGHTED));
}

export function useEdgeHighlight(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
): void {
  useEffect(() => {
    const container = ref.current;
    if (!container || !enabled) return undefined;
    let current: Edge[] = [];

    const onOver = (event: MouseEvent) => {
      const svg = diagramSvg(container);
      if (!svg) return;
      const prepared = edgesBySvg.has(svg);
      const edges = prepare(svg);
      // The hit areas didn't exist when the event was dispatched.
      const target = prepared
        ? (event.target as Element)
        : (document.elementFromPoint(event.clientX, event.clientY) ?? svg);
      const highlighted = hovered(target, edges);
      if (
        highlighted.length === current.length &&
        highlighted.every((edge, i) => edge === current[i])
      ) {
        return;
      }
      current = highlighted;
      clear(svg);
      if (!highlighted.length) return;
      svg.classList.add(HAS_HIGHLIGHT);
      for (const edge of highlighted) {
        edge.line.classList.add(HIGHLIGHTED);
        edge.label?.classList.add(HIGHLIGHTED);
        for (const end of edge.ends) {
          svg.getElementById(end)?.classList.add(HIGHLIGHTED);
        }
      }
    };
    const onLeave = () => {
      current = [];
      const svg = diagramSvg(container);
      if (svg) clear(svg);
    };

    // The svg is rendered after this effect and replaced when the color
    // mode changes: prepare it on the first hover.
    container.addEventListener('mouseover', onOver);
    container.addEventListener('mouseleave', onLeave);
    return () => {
      container.removeEventListener('mouseover', onOver);
      container.removeEventListener('mouseleave', onLeave);
      onLeave();
    };
  }, [ref, enabled]);
}
