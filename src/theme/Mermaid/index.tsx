/**
 * Replaces the Mermaid component of @docusaurus/theme-mermaid to:
 * - use a different palette per color mode: the plugin config only allows
 *   one set of mermaid options for both modes;
 * - add a button displaying the diagram in fullscreen, with pan and zoom.
 *
 * Based on @docusaurus/theme-mermaid 3.10.2 (lib/theme/Mermaid/index.js),
 * check it when upgrading Docusaurus.
 */
import React, {useEffect, useMemo, useRef, type ReactNode} from 'react';
import clsx from 'clsx';
import ErrorBoundary from '@docusaurus/ErrorBoundary';
import {
  ErrorBoundaryErrorMessageFallback,
  useColorMode,
} from '@docusaurus/theme-common';
import {
  MermaidContainerClassName,
  useMermaidConfig,
  useMermaidRenderResult,
} from '@docusaurus/theme-mermaid/client';
import type {Props} from '@theme/Mermaid';

import {Toolbar, useFullscreen, usePanZoom} from './fullscreen';
import palettes from './palettes';
import styles from './styles.module.css';

type RenderResult = NonNullable<ReturnType<typeof useMermaidRenderResult>>;

function MermaidRenderResult({renderResult}: {renderResult: RenderResult}) {
  const ref = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const {isFullscreen, isOverlay, toggle} = useFullscreen(wrapperRef);
  const panzoom = usePanZoom(ref, isFullscreen, renderResult.svg);
  useEffect(() => {
    const div = ref.current;
    if (div) renderResult.bindFunctions?.(div);
  }, [renderResult]);
  return (
    <div
      ref={wrapperRef}
      className={clsx(styles.wrapper, isOverlay && styles.overlay)}>
      <Toolbar
        isFullscreen={isFullscreen}
        panzoom={panzoom}
        onToggleFullscreen={toggle}
      />
      <div
        ref={ref}
        className={`${MermaidContainerClassName} ${styles.container}`}
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{__html: renderResult.svg}}
      />
    </div>
  );
}

function MermaidRenderer({value}: Props) {
  const {colorMode} = useColorMode();
  const defaultConfig = useMermaidConfig();
  const config = useMemo(
    () => ({...defaultConfig, themeVariables: palettes[colorMode]}),
    [defaultConfig, colorMode],
  );
  const renderResult = useMermaidRenderResult({text: value, config});
  if (renderResult === null) {
    return null;
  }
  return <MermaidRenderResult renderResult={renderResult} />;
}

export default function Mermaid(props: Props): ReactNode {
  return (
    <ErrorBoundary
      fallback={(params) => <ErrorBoundaryErrorMessageFallback {...params} />}>
      <MermaidRenderer {...props} />
    </ErrorBoundary>
  );
}
