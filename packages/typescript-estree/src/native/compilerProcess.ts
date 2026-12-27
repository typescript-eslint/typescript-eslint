import type { API } from '@typescript/native/sync';
import type { ChildProcess } from 'node:child_process';

import path from 'node:path';

interface APIInternals {
  client?: { channel?: { child?: ChildProcess; close(): void } };
}

function getExitedChannel(api: API) {
  const channel = (api as unknown as APIInternals).client?.channel;
  const { exitCode, signalCode } = channel?.child ?? {};
  return exitCode != null || signalCode != null ? channel : undefined;
}

/** Once Node.js knows that the compiler exited, its file descriptors may belong to other files. */
export function hasCompilerExited(api: API): boolean {
  return !!getExitedChannel(api);
}

export function closeCompiler(api: API): void {
  try {
    // Closing the API sends requests, which mustn't go to other files.
    (getExitedChannel(api) ?? api).close();
  } catch {
    // Intentionally ignored.
  }
}

export function isNativeProcessFailure(error: unknown): boolean {
  return (
    error instanceof Error &&
    /EBADF|EPIPE|Unexpected EOF while reading from child process/.test(
      error.message,
    )
  );
}

export function toCompilerPath(filePath: string): string {
  return path
    .resolve(filePath)
    .replaceAll('\\', '/')
    .replace(/^[A-Z]:\//, drive => drive.toLowerCase());
}
