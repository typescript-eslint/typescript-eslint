import type { ReactNode } from 'react';

import { Tooltip } from '@base-ui/react/tooltip';
import React from 'react';

import type { CodeDiagnostic } from '../../../../plugins/generated-rule-docs/codeBlockUtils';

import styles from './styles.module.css';

interface DiagnosticMarkerProps {
  children: ReactNode;
  focusable: boolean;
  diagnostics: readonly CodeDiagnostic[];
}

function formatDiagnosticMessage(diagnostic: CodeDiagnostic) {
  const startLocation = `${diagnostic.startLine + 1}:${diagnostic.startColumn + 1}`;
  const endLocation = `${diagnostic.endLine + 1}:${diagnostic.endColumn + 1}`;
  return `${diagnostic.message} ${startLocation} - ${endLocation}`;
}

export function DiagnosticMarker({
  children,
  diagnostics,
  focusable,
}: DiagnosticMarkerProps): React.JSX.Element {
  const diagnosticMessages = diagnostics.map(formatDiagnosticMessage);

  return (
    <Tooltip.Root disableHoverablePopup>
      <Tooltip.Trigger
        aria-label={
          focusable
            ? `Lint error${diagnostics.length > 1 ? 's' : ''}: ${diagnosticMessages.join('; ')}`
            : undefined
        }
        className={styles.diagnostic}
        delay={0}
        render={<span />}
        role={focusable ? 'button' : undefined}
        tabIndex={focusable ? 0 : undefined}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner
          align="start"
          className={styles.diagnosticTooltipPositioner}
          side="bottom"
          sideOffset={8}
        >
          <Tooltip.Popup className={styles.diagnosticTooltip}>
            {diagnosticMessages.map((message, index) => (
              <div key={index} className={styles.diagnosticTooltipItem}>
                {message}
              </div>
            ))}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
