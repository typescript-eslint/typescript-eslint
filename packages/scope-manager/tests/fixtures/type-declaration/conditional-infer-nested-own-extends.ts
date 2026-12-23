type Test<T> = T extends (T extends Array<infer U> ? U : infer V) ? V : never;
