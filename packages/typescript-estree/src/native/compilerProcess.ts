import path from 'node:path';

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
