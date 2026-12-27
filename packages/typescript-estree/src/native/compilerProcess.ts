import type { API } from '@typescript/native/sync';
import type { ChildProcess } from 'node:child_process';

import path from 'node:path';

interface Channel {
  child?: ChildProcess;
  close(): void;
  requestBytesSync(method: string, payload: unknown): Uint8Array;
}

interface APIInternals {
  client?: { channel?: Channel };
}

const INTERRUPTED_ERROR =
  'The connection to the native compiler was interrupted.';

/** Channels in the middle of a request, which only stay here if it was interrupted. */
const requestingChannels = new WeakSet<Channel>();

function getChannel(api: API) {
  return (api as unknown as APIInternals).client?.channel;
}

/**
 * A stack overflow can interrupt a request before its response is read, and later
 * requests would then read the responses of earlier ones.
 */
export function stopAfterInterruptions(api: API): API {
  const channel = getChannel(api);
  if (channel) {
    const requestBytesSync = channel.requestBytesSync.bind(channel);
    channel.requestBytesSync = (method, payload) => {
      if (requestingChannels.has(channel)) {
        throw new Error(INTERRUPTED_ERROR);
      }
      requestingChannels.add(channel);
      try {
        const response = requestBytesSync(method, payload);
        requestingChannels.delete(channel);
        return response;
      } catch (error) {
        if ((error as Error).name !== 'RangeError') {
          requestingChannels.delete(channel);
        }
        throw error;
      }
    };
  }
  return api;
}

function getUnusableChannel(api: API) {
  const channel = getChannel(api);
  const { exitCode, signalCode } = channel?.child ?? {};
  return channel &&
    (exitCode != null || signalCode != null || requestingChannels.has(channel))
    ? channel
    : undefined;
}

/** Once Node.js knows that the compiler exited, its file descriptors may belong to other files. */
export function isCompilerUnusable(api: API): boolean {
  return !!getUnusableChannel(api);
}

export function closeCompiler(api: API): void {
  try {
    // Closing the API sends requests, which mustn't go to other files.
    (getUnusableChannel(api) ?? api).close();
  } catch {
    // Intentionally ignored.
  }
}

export function isNativeProcessFailure(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === INTERRUPTED_ERROR ||
      /\b(?:EBADF|EOF|EPIPE)\b/.test(error.message))
  );
}

export function toCompilerPath(filePath: string): string {
  return path
    .resolve(filePath)
    .replaceAll('\\', '/')
    .replace(/^[A-Z]:\//, drive => drive.toLowerCase());
}
