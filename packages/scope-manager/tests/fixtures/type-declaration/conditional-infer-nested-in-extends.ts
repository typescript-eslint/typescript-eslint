type Test<T> = T extends (T extends string ? infer U : never) ? U : never;
