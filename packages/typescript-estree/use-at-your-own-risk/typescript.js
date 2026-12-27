/* eslint-disable @typescript-eslint/no-require-imports */
'use strict';

const ts = require('typescript');

// TypeScript 7's root export only has its version.
module.exports =
  ts.SyntaxKind || Number.parseInt(ts.versionMajorMinor, 10) < 7
    ? ts
    : require('../dist/createTypeScriptFromNative').createTypeScriptFromNative(
        ts,
      );
