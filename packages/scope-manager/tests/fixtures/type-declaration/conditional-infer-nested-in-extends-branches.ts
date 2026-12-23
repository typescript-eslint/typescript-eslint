type Test<T> = T extends (
  [infer A] extends [string] ? Array<infer B> : Set<infer B>
)
  ? [A, B]
  : never;
