import type { Viz } from '@viz-js/viz';
import type React from 'react';

import { useEffect, useRef, useState } from 'react';

export interface GraphvizResult {
  error: Error | undefined;
  ref: React.RefObject<HTMLDivElement>;
}

// Renders Graphviz DOT into the returned ref's element
export function useGraphviz(dot: string | undefined): GraphvizResult {
  const [error, setError] = useState<Error>();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (dot == null) {
      ref.current?.replaceChildren();
      setError(undefined);

      return;
    }

    let cancelled = false;

    loadViz()
      .then(viz => {
        if (cancelled) {
          return;
        }

        const svg = viz.renderSVGElement(dot);

        svg.style.maxWidth = '100%';
        svg.style.height = 'auto';
        ref.current?.replaceChildren(svg);

        setError(undefined);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          ref.current?.replaceChildren();
          setError(e instanceof Error ? e : new Error(String(e)));
        }
      });

    return (): void => {
      cancelled = true;
    };
  }, [dot]);

  return { error, ref };
}

let vizPromise: Promise<Viz> | undefined;

// Graphviz is a large wasm bundle, so only load it once this tab is opened
function loadViz(): Promise<Viz> {
  return (vizPromise ??= import('@viz-js/viz').then(viz => viz.instance()));
}
