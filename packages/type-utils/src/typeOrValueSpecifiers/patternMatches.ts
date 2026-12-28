export type Pattern = string | RegExp;

export function patternMatches(
  patterns: Pattern | Pattern[],
  value: string,
): boolean {
  patterns = Array.isArray(patterns) ? patterns : [patterns];

  return patterns.some(pattern => {
    const parsed = parsePattern(pattern);

    // `parsePattern` returns the same RegExp object for the same pattern, so
    // we're using `.search` instead of `.test` to avoid stateful regexes that
    // might affect the result of subsequent calls to this function.
    return typeof parsed === 'string'
      ? parsed === value
      : value.search(parsed) !== -1;
  });
}

// cspell:ignore dgimsuvy
const regexLiteral = /^\/(.+)\/([dgimsuvy]*)$/;
const parsedPatterns = new Map<string, Pattern>();

/**
 * Turns a regex literal string, such as `"/^Foo/u"` in rule options, into a `RegExp`.
 * Type, value and package names can't start with `/`, so other strings are kept as is.
 */
export function parsePattern(pattern: Pattern): Pattern {
  if (typeof pattern !== 'string') {
    return pattern;
  }

  let parsed = parsedPatterns.get(pattern);

  if (parsed == null) {
    const match = regexLiteral.exec(pattern);

    parsed = match ? createRegExp(pattern, match[1], match[2]) : pattern;

    parsedPatterns.set(pattern, parsed);
  }

  return parsed;
}

function createRegExp(pattern: string, source: string, flags: string): RegExp {
  try {
    return new RegExp(source, flags);
  } catch (error) {
    throw new Error(
      `Invalid regular expression in a type or value specifier: ${pattern}`,
      { cause: error },
    );
  }
}
