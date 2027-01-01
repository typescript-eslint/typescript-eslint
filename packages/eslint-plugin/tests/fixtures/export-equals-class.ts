class Box<T> {
  value: T;

  constructor(value: T) {
    this.value = value;
  }
}

// `import * as` of an `export =` class needs a namespace with the same name.
declare namespace Box {}

export = Box;
