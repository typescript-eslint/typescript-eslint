/** Classic's `parseDiagnostics` leave out the grammar errors that `getJSSyntacticDiagnosticsForFile` adds for JavaScript files. */
export const JS_ONLY_SYNTACTIC_CODES: ReadonlySet<number> = new Set([
  1206, 1486, 8002, 8003, 8004, 8005, 8006, 8008, 8009, 8010, 8011, 8012, 8013,
  8016, 8017, 8037, 8038,
]);
