// A separate `export =` class with the same shape as `export-equals-class.ts`.
class Box<T> {
  value: T;

  constructor(value: T) {
    this.value = value;
  }
}

declare namespace Box {}

export = Box;
