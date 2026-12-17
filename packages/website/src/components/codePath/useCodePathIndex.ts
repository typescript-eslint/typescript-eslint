import { useState } from 'react';

import type { CodePathGraph } from '../linter/createCodePathCollector';

// The selected code path, which follows the cursor. A code path picked from the dropdown is kept until the cursor moves or the code changes
export function useCodePathIndex(
  graphs: CodePathGraph[],
  cursorPosition: number | undefined,
): [number, (index: number) => void] {
  const [index, setIndex] = useState(0);
  const [prevGraphs, setPrevGraphs] = useState<CodePathGraph[]>();
  const [prevCursorPosition, setPrevCursorPosition] = useState<number>();

  if (cursorPosition !== prevCursorPosition || graphs !== prevGraphs) {
    setPrevGraphs(graphs);
    setPrevCursorPosition(cursorPosition);

    const found =
      cursorPosition == null
        ? -1
        : findInnermostCodePathIndex(graphs, cursorPosition);

    if (found !== -1) {
      setIndex(found);
    }
  }

  return [index, setIndex];
}

function findInnermostCodePathIndex(
  graphs: CodePathGraph[],
  position: number,
): number {
  let found = -1;
  let foundSize = Infinity;

  for (const [i, { range }] of graphs.entries()) {
    const size = range[1] - range[0];

    if (range[0] <= position && position <= range[1] && size < foundSize) {
      found = i;
      foundSize = size;
    }
  }

  return found;
}
