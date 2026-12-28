import React from 'react';

import type { CodePathGraph } from '../linter/createCodePathCollector';

import { ErrorViewer } from '../ErrorsViewer';
import Dropdown from '../inputs/Dropdown';
import styles from './CodePathViewer.module.css';
import { useCodePathIndex } from './useCodePathIndex';
import { useGraphviz } from './useGraphviz';

export interface CodePathViewerProps {
  readonly cursorPosition?: number | undefined;
  readonly value: CodePathGraph[];
}

export function CodePathViewer({
  cursorPosition,
  value: graphs,
}: CodePathViewerProps): React.JSX.Element {
  const [index, setIndex] = useCodePathIndex(graphs, cursorPosition);

  // fall back to the first code path when the selected one was deleted
  const selectedIndex = index < graphs.length ? index : 0;
  const graph = graphs.at(selectedIndex);

  const { error, ref } = useGraphviz(graph?.dot);

  return (
    <div className="padding--sm">
      <Dropdown
        name="codePath"
        onChange={setIndex}
        options={graphs.map((item, i) => ({ label: item.label, value: i }))}
        value={graph ? selectedIndex : undefined}
      />

      {error && (
        <ErrorViewer title="Graphviz error" type="danger" value={error} />
      )}

      <div className={styles.codePathGraph} ref={ref} />
    </div>
  );
}
