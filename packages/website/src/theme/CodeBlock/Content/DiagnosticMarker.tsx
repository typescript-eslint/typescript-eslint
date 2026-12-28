import type { ReactNode } from 'react';

import { Popover } from '@base-ui/react/popover';
import React, { createContext, useContext, useId } from 'react';

import type { CodeDiagnostic } from '../../../../plugins/generated-rule-docs/codeBlockUtils';

import styles from './styles.module.css';

export const DiagnosticPopoverContext = createContext<
  readonly [string | null, (id: string) => void] | null
>(null);

export interface DiagnosticMarkerProps {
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
  const popover = useContext(DiagnosticPopoverContext);
  if (!popover) {
    throw new Error('DiagnosticMarker requires a diagnostic popover.');
  }
  const [activeTriggerId, openDiagnostic] = popover;
  const triggerId = useId();
  const descriptionId = `${triggerId}-description`;
  const label = `Lint error${diagnostics.length > 1 ? 's' : ''}`;

  return (
    <>
      <Popover.Trigger
        aria-describedby={focusable ? descriptionId : undefined}
        className={styles.diagnostic}
        delay={0}
        id={triggerId}
        nativeButton={false}
        onFocus={event => {
          // Show lint errors on keyboard focus without requiring Enter.
          if (event.currentTarget.matches(':focus-visible')) {
            openDiagnostic(triggerId);
          }
        }}
        openOnHover
        render={<span />}
        {...(!focusable && {
          'aria-expanded': undefined,
          'aria-haspopup': undefined,
          role: undefined,
          tabIndex: undefined,
        })}
      >
        {children}
      </Popover.Trigger>
      {focusable && (
        // For `aria-describedby`; replaceable with `aria-description` once WAI-ARIA 1.3 stabilizes.
        <span hidden id={descriptionId}>
          {`${label}: ${diagnosticMessages.join('; ')}`}
        </span>
      )}
      {activeTriggerId === triggerId && (
        <Popover.Portal>
          <Popover.Positioner
            align="start"
            className={styles.diagnosticPopoverPositioner}
            side="bottom"
            sideOffset={8}
          >
            <Popover.Popup
              aria-label={label}
              className={styles.diagnosticPopover}
              initialFocus={false}
            >
              {diagnosticMessages.map((message, index) => (
                <div key={index} className={styles.diagnosticPopoverItem}>
                  {message}
                </div>
              ))}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      )}
    </>
  );
}
