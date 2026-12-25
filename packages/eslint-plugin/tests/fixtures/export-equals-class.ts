class Box<T> {
  value: T;
  constructor(value: T) {
    this.value = value;
  }
}

// An `import * as` of a class needs a namespace with the same name.
declare namespace Box {}

export = Box;
