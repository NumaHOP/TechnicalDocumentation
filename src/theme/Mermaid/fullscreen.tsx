/**
 * Fullscreen display of the mermaid diagrams, with pan and zoom.
 *
 * Uses the browser Fullscreen API. When it is not available (Safari on
 * iPhone), the diagram is displayed in a fixed overlay covering the page.
 * In fullscreen the whole diagram is fitted to the screen and can be zoomed
 * (wheel, pinch, buttons, + - 0 keys) and panned (drag) with
 * @panzoom/panzoom, loaded only when a diagram is displayed in fullscreen.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {translate} from '@docusaurus/Translate';
import type {PanzoomObject} from '@panzoom/panzoom';

import styles from './styles.module.css';

type Mode = 'none' | 'native' | 'overlay';

export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [mode, setMode] = useState<Mode>('none');

  // Leaving the native fullscreen with Esc or the browser UI.
  useEffect(() => {
    const onChange = () => {
      if (document.fullscreenElement !== ref.current) {
        setMode((current) => (current === 'native' ? 'none' : current));
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [ref]);

  // Leaving the overlay with Esc.
  useEffect(() => {
    if (mode !== 'overlay') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMode('none');
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  const toggle = useCallback(async () => {
    const element = ref.current;
    if (!element) return;
    if (mode === 'native') {
      await document.exitFullscreen();
    } else if (mode === 'overlay') {
      setMode('none');
    } else if (document.fullscreenEnabled && element.requestFullscreen) {
      await element.requestFullscreen();
      setMode('native');
    } else {
      setMode('overlay');
    }
  }, [ref, mode]);

  return {isFullscreen: mode !== 'none', isOverlay: mode === 'overlay', toggle};
}

/**
 * Pan and zoom the svg of the container while enabled. The svg is restored
 * to its original state when disabled. `svg` (the markup) is a dependency
 * because the svg element is replaced when the color mode changes.
 */
export function usePanZoom(
  containerRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  svg: string,
): PanzoomObject | null {
  const [panzoom, setPanzoom] = useState<PanzoomObject | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const element = container?.querySelector('svg');
    if (!enabled || !container || !element) return undefined;

    let instance: PanzoomObject | null = null;
    let cancelled = false;
    import('@panzoom/panzoom').then(({default: Panzoom}) => {
      if (cancelled) return;
      instance = Panzoom(element, {
        canvas: true, // drag from anywhere in the container
        cursor: 'grab',
        minScale: 0.5,
        maxScale: 10,
        step: 0.3,
      });
      container.addEventListener('wheel', instance.zoomWithWheel);
      setPanzoom(instance);
    });

    return () => {
      cancelled = true;
      if (instance) {
        container.removeEventListener('wheel', instance.zoomWithWheel);
        instance.destroy();
        instance.resetStyle();
        element.style.removeProperty('transform');
        element.style.removeProperty('transition');
      }
      setPanzoom(null);
    };
  }, [containerRef, enabled, svg]);

  // Keyboard shortcuts.
  useEffect(() => {
    if (!panzoom) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === '+' || event.key === '=') panzoom.zoomIn();
      else if (event.key === '-') panzoom.zoomOut();
      else if (event.key === '0') panzoom.reset();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [panzoom]);

  return panzoom;
}

function Icon({path}: {path: string}) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="currentColor" d={path} />
    </svg>
  );
}

const icons = {
  expand:
    'M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z',
  collapse:
    'M8 4h2v6H4V8h4V4zm6 0h2v4h4v2h-6V4zM4 14h6v6H8v-4H4v-2zm10 0h6v2h-4v4h-2v-6z',
  zoomIn: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z',
  zoomOut: 'M5 11h14v2H5v-2z',
  reset:
    'M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  // Three linked nodes.
  relationships:
    'M18 16a3 3 0 0 0-2.1.9l-7-4.1a3 3 0 0 0 0-1.6l7-4.1A3 3 0 1 0 15 5c0 .3 0 .5.1.8l-7 4.1a3 3 0 1 0 0 4.2l7 4.1A3 3 0 1 0 18 16z',
};

/**
 * Buttons added to the toolbar by the component displaying the diagram
 * (see ToolbarButton), before the fullscreen button.
 */
export const ToolbarExtrasContext = createContext<ReactNode>(null);

export function ToolbarButton({
  label,
  icon,
  onClick,
  pressed,
}: {
  label: string;
  icon: keyof typeof icons;
  onClick: () => void;
  /** State of a toggle button. */
  pressed?: boolean;
}): ReactNode {
  return (
    <button
      type="button"
      className={`clean-btn ${styles.toolbarButton}`}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}>
      <Icon path={icons[icon]} />
    </button>
  );
}

export function Toolbar({
  isFullscreen,
  panzoom,
  onToggleFullscreen,
}: {
  isFullscreen: boolean;
  panzoom: PanzoomObject | null;
  onToggleFullscreen: () => void;
}): ReactNode {
  const extras = useContext(ToolbarExtrasContext);
  return (
    // The anchor sticks under the navbar while the diagram is scrolled.
    <div className={styles.toolbarAnchor}>
      <div className={styles.toolbar}>
        {isFullscreen && panzoom && (
          <>
            <ToolbarButton
              icon="zoomOut"
              label={translate({
                id: 'mermaid.zoom.out',
                message: 'Zoom out (-)',
                description: 'Label of the button zooming out of a diagram',
              })}
              onClick={() => panzoom.zoomOut()}
            />
            <ToolbarButton
              icon="reset"
              label={translate({
                id: 'mermaid.zoom.reset',
                message: 'Fit the diagram to the screen (0)',
                description: 'Label of the button resetting the zoom of a diagram',
              })}
              onClick={() => panzoom.reset()}
            />
            <ToolbarButton
              icon="zoomIn"
              label={translate({
                id: 'mermaid.zoom.in',
                message: 'Zoom in (+)',
                description: 'Label of the button zooming in a diagram',
              })}
              onClick={() => panzoom.zoomIn()}
            />
          </>
        )}
        {extras}
        <ToolbarButton
          icon={isFullscreen ? 'collapse' : 'expand'}
          label={
            isFullscreen
              ? translate({
                  id: 'mermaid.fullscreen.exit',
                  message: 'Exit full screen',
                  description: 'Label of the button closing a fullscreen diagram',
                })
              : translate({
                  id: 'mermaid.fullscreen.enter',
                  message: 'View the diagram in full screen',
                  description:
                    'Label of the button displaying a diagram in fullscreen',
                })
          }
          onClick={onToggleFullscreen}
        />
      </div>
    </div>
  );
}
