import * as path from 'node:path';

import rule from '../../src/rules/unbound-method';
import { createRuleTesterWithTypes, getFixturesRootDir } from '../RuleTester';

const rootDir = getFixturesRootDir();
const ruleTester = createRuleTesterWithTypes();

ruleTester.run('unbound-method', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    'Promise.resolve().then(console.log);',
    "['1', '2', '3'].map(Number.parseInt);",
    '[5.2, 7.1, 3.6].map(Math.floor);',
    `
const collator = new Intl.Collator('en');
['a', 'b'].sort(collator.compare);
    `,
    `
const { compare } = new Intl.Collator('en');
compare('a', 'b');
    `,
    `
const foo = Number;
['1', '2', '3'].map(foo.parseInt);
    `,
    `
const foo = Math;
[5.2, 7.1, 3.6].map(foo.floor);
    `,
    "['1', '2', '3'].map(Number['floor']);",
    'const x = console.log;',
    'const x = Object.defineProperty;',
    `
const foo = Object;
const x = foo.defineProperty;
    `,
    'const x = String.fromCharCode;',
    `
const foo = String;
const x = foo.fromCharCode;
    `,
    'const x = RegExp.prototype;',
    'const x = Symbol.keyFor;',
    `
const foo = Symbol;
const x = foo.keyFor;
    `,
    'const x = Array.isArray;',
    `
const foo = Array;
const x = foo.isArray;
    `,
    `
class Foo extends Array {}
const x = Foo.isArray;
    `,
    'const x = Proxy.revocable;',
    `
const foo = Proxy;
const x = foo.revocable;
    `,
    'const x = Date.parse;',
    `
const foo = Date;
const x = foo.parse;
    `,
    'const x = Atomics.load;',
    `
const foo = Atomics;
const x = foo.load;
    `,
    'const x = Reflect.deleteProperty;',
    'const x = JSON.stringify;',
    `
const foo = JSON;
const x = foo.stringify;
    `,
    `
const o = {
  f: function (this: void) {},
};
const f = o.f;
    `,
    `
class Foo {
  f = function (this: void) {};
}
const f = new Foo().f;
    `,
    `
const { alert } = window;
    `,
    `
let b = window.blur;
    `,
    `
function foo() {}
const fooObject = { foo };
const { foo: bar } = fooObject;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound();
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound();
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic();
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.unboundStatic();
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const bound = instance.bound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const boundStatic = ContainsMethods;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const { bound } = instance;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const { boundStatic } = ContainsMethods;
    `,
    `
class ContainsMethods {
  bound?: () => void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound();
    `,
    `
class ContainsMethods {
  unbound?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound();
    `,
    `
class ContainsMethods {
  static boundStatic?: () => void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic();
    `,
    `
class ContainsMethods {
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.unboundStatic();
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound\`\`;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound\`\`;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (instance.bound) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (instance.unbound) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (instance.bound !== undefined) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (instance.unbound !== undefined) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (ContainsMethods.boundStatic) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (ContainsMethods.unboundStatic) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (ContainsMethods.boundStatic !== undefined) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (ContainsMethods.unboundStatic !== undefined) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (ContainsMethods.boundStatic && instance) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (ContainsMethods.unboundStatic && instance) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (instance.bound || instance) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (instance.unbound || instance) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

(ContainsMethods.unboundStatic && 0) || ContainsMethods;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound || instance ? 1 : 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound || instance ? 1 : 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (instance.bound) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (instance.unbound) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (instance.bound !== undefined) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (instance.unbound !== undefined) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (ContainsMethods.boundStatic) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (ContainsMethods.unboundStatic) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (ContainsMethods.boundStatic !== undefined) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

while (ContainsMethods.unboundStatic !== undefined) {}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound as any;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic as any;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound++;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

+instance.bound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

++instance.bound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound--;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

-instance.bound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

--instance.bound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound += 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound -= 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound *= 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound /= 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound || 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound && 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.bound ? 1 : 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound ? 1 : 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic++;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

+ContainsMethods.boundStatic;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

++ContainsMethods.boundStatic;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic--;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

-ContainsMethods.boundStatic;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

--ContainsMethods.boundStatic;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic += 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic -= 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic *= 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic /= 1;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic || 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instane.boundStatic && 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.boundStatic ? 1 : 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.unboundStatic ? 1 : 0;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

typeof instance.bound === 'function';
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

typeof instance.unbound === 'function';
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

typeof ContainsMethods.boundStatic === 'function';
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

typeof ContainsMethods.unboundStatic === 'function';
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound = () => {};
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound = instance.unbound.bind(instance);
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

if (!!instance.unbound) {
}
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

void instance.unbound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

delete instance.unbound;
    `,
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const { double } = arith;
    `,
    `
interface RecordA {
  readonly type: 'A';
  readonly a: {};
}
interface RecordB {
  readonly type: 'B';
  readonly b: {};
}
type AnyRecord = RecordA | RecordB;

function test(obj: AnyRecord) {
  switch (obj.type) {
  }
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/496
    `
class CommunicationError {
  constructor() {
    const x = CommunicationError.prototype;
  }
}
    `,
    `
class CommunicationError {}
const x = CommunicationError.prototype;
    `,
    // optional chain
    `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

function foo(instance: ContainsMethods | null) {
  instance?.bound();
  instance?.unbound();

  if (instance?.bound) {
  }
  if (instance?.unbound) {
  }

  typeof instance?.bound === 'function';
  typeof instance?.unbound === 'function';
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/1425
    `
interface OptionalMethod {
  mightBeDefined?(): void;
}

const x: OptionalMethod = {};
declare const myCondition: boolean;
if (myCondition || x.mightBeDefined) {
  console.log('hello world');
}
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/1256
    `
class A {
  unbound(): void {
    this.unbound = undefined;
    this.unbound = this.unbound.bind(this);
  }
}
    `,
    'const { parseInt } = Number;',
    'const { log } = console;',
    `
let parseInt;
({ parseInt } = Number);
    `,
    `
let log;
({ log } = console);
    `,
    `
const foo = {
  bar: 'bar',
};
const { bar } = foo;
    `,
    `
class Foo {
  unbnound() {}
  bar = 4;
}
const { bar } = new Foo();
    `,
    `
class Foo {
  bound = () => 'foo';
}
const { bound } = new Foo();
    `,
    `
class Foo {
  bound = () => 'foo';
}
function foo({ bound } = new Foo()) {}
    `,
    `
class Foo {
  bound = () => 'foo';
}
declare const bar: Foo;
function foo({ bound }: Foo) {}
    `,
    `
class Foo {
  bound = () => 'foo';
}
class Bar {
  bound = () => 'bar';
}
function foo({ bound }: Foo | Bar) {}
    `,
    `
class Foo {
  bound = () => 'foo';
}
type foo = ({ bound }: Foo) => void;
    `,
    `
class Foo {
  unbound = function () {};
}
type foo = ({ unbound }: Foo) => void;
    `,
    `
class Foo {
  bound = () => 'foo';
}
class Bar {
  bound = () => 'bar';
}
function foo({ bound }: Foo & Bar) {}
    `,
    `
class Foo {
  unbound = function () {};
}
declare const { unbound }: Foo;
    `,
    "declare const { unbound } = '***';",
    `
class Foo {
  unbound = function () {};
}
type foo = (a: (b: (c: ({ unbound }: Foo) => void) => void) => void) => void;
    `,
    `
class Foo {
  unbound = function () {};
}
class Bar {
  property: ({ unbound }: Foo) => void;
}
    `,
    `
class Foo {
  unbound = function () {};
}
function foo<T extends ({ unbound }: Foo) => void>() {}
    `,
    `
class Foo {
  unbound = function () {};
}
abstract class Bar {
  abstract foo({ unbound }: Foo);
}
    `,
    `
class Foo {
  unbound = function () {};
}
declare class Bar {
  foo({ unbound }: Foo);
}
    `,
    `
class Foo {
  unbound = function () {};
}
declare function foo({ unbound }: Foo);
    `,
    `
class Foo {
  unbound = function () {};
}
interface Bar {
  foo: ({ unbound }: Foo) => void;
}
    `,
    `
class Foo {
  unbound = function () {};
}
interface Bar {
  foo({ unbound }: Foo): void;
}
    `,
    `
class Foo {
  unbound = function () {};
}
interface Bar {
  new ({ unbound }: Foo): Foo;
}
    `,
    `
class Foo {
  unbound = function () {};
}
type foo = new ({ unbound }: Foo) => void;
    `,
    'const { unbound } = { unbound: () => {} };',
    'function foo({ unbound }: { unbound: () => void } = { unbound: () => {} }) {}',
    // https://github.com/typescript-eslint/typescript-eslint/issues/1866
    `
class BaseClass {
  x: number = 42;
  logThis() {}
}
class OtherClass extends BaseClass {
  superLogThis: any;
  constructor() {
    super();
    this.superLogThis = super.logThis;
  }
}
const oc = new OtherClass();
oc.superLogThis();
    `,
    // https://github.com/typescript-eslint/typescript-eslint/issues/11683
    `
class Foo {
  bound = () => {};
}
class Bar {
  bound = 1;
}
declare const union: Foo | Bar;
const bound = union.bound;
    `,
    `
class Foo {
  bazz() {}
}
declare const foo: Foo;
declare const key: string;
const bound = foo[key];
    `,
    `
class Foo {
  bazz() {}
}
declare const foo: Foo;
declare const bazz: string;
foo[bazz];
    `,
    `
interface Foo {
  m(): void;
}
declare const foo: { [K in keyof Foo]: () => void };
const m = foo.m;
    `,
    `
interface Foo {
  m(this: void): void;
}
declare const foo: Partial<Foo>;
const m = foo.m;
    `,
    `
interface Service {
  fetch(): void;
}
declare const original: { callback: Service['fetch'] };
const callback = original.callback;
    `,
    `
interface Service {
  fetch(): void;
}
declare const original: { callback: Service['fetch'] };
declare const readonly: Readonly<typeof original>;
const callback = readonly.callback;
    `,
    `
const callback = function () {};
const frozen = Object.freeze({ callback });
const f = frozen.callback;
    `,
    `
interface Props {
  onClick?: { bivarianceHack(): void }['bivarianceHack'];
  type?: string;
}
function button({ onClick }: Omit<Props, 'type'>) {
  return onClick;
}
    `,
    `
interface Service {
  fetch(): void;
}
type Flags<T> = { [K in keyof T]: boolean };
declare const flags: Flags<Service>;
const canFetch = flags.fetch;
    `,
    `
class Foo {
  arrow = () => {};
  bound = function (this: void) {};
}
declare const foo: Readonly<Foo>;
const { arrow, bound } = foo;
    `,
    `
class Foo {
  m: () => void = function () {};
}
declare const foo: { [K in keyof Foo]: () => void };
const m = foo.m;
    `,
    {
      code: `
class Foo {
  static m() {}
}
declare const foo: Readonly<typeof Foo>;
const m = foo.m;
      `,
      options: [{ ignoreStatic: true }],
    },
    `
declare const math: Pick<Math, 'floor'>;
const floor = math.floor;
    `,
    `
declare const collator: Pick<Intl.Collator, 'compare'>;
const { compare } = collator;
    `,
    `
declare const formatter: Readonly<Intl.NumberFormat>;
[1].map(formatter.format);
    `,
  ],
  invalid: [
    {
      code: `
class Console {
  log(str) {
    process.stdout.write(str);
  }
}

const console = new Console();

Promise.resolve().then(console.log);
      `,
      errors: [
        {
          column: 24,
          endColumn: 35,
          endLine: 10,
          line: 10,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
import { console } from './class';
const x = console.log;
      `,
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

function foo(arg: ContainsMethods | null) {
  const unbound = arg?.unbound;
}
      `,
      errors: [
        {
          column: 19,
          endColumn: 31,
          endLine: 19,
          line: 19,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

function foo(arg: ContainsMethods | null) {
  arg.unbound += 1;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 14,
          endLine: 19,
          line: 19,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

function foo(arg: ContainsMethods | null) {
  arg?.unbound as any;
}
      `,
      errors: [
        {
          column: 3,
          endColumn: 15,
          endLine: 19,
          line: 19,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const unbound = instance.unbound;
      `,
      errors: [
        {
          column: 17,
          endColumn: 33,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const unboundStatic = ContainsMethods.unboundStatic;
      `,
      errors: [
        {
          column: 23,
          endColumn: 52,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const { unbound } = instance;
      `,
      errors: [
        {
          column: 9,
          endColumn: 16,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

const { unboundStatic } = ContainsMethods;
      `,
      errors: [
        {
          column: 9,
          endColumn: 22,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

<any>instance.unbound;
      `,
      errors: [
        {
          column: 6,
          endColumn: 22,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound as any;
      `,
      errors: [
        {
          column: 1,
          endColumn: 17,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

<any>ContainsMethods.unboundStatic;
      `,
      errors: [
        {
          column: 6,
          endColumn: 35,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.unboundStatic as any;
      `,
      errors: [
        {
          column: 1,
          endColumn: 30,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound || 0;
      `,
      errors: [
        {
          column: 1,
          endColumn: 17,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

ContainsMethods.unboundStatic || 0;
      `,
      errors: [
        {
          column: 1,
          endColumn: 30,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  bound?: () => void;
  unbound?(): void;

  static boundStatic?: () => void;
  static unboundStatic?(): void;
}

let instance = new ContainsMethods();

const arith = {
  double(this: void, x: number): number {
    return x * 2;
  },
};

instance.unbound ? instance.unbound : null;
      `,
      errors: [
        {
          column: 20,
          endColumn: 36,
          endLine: 18,
          line: 18,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class ContainsMethods {
  unbound?(): void;

  static unboundStatic?(): void;
}

new ContainsMethods().unbound;

ContainsMethods.unboundStatic;
      `,
      errors: [
        {
          column: 1,
          endColumn: 30,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
      options: [{ ignoreStatic: true }],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/496
    {
      code: `
class CommunicationError {
  foo() {}
}
const x = CommunicationError.prototype.foo;
      `,
      errors: [
        {
          column: 11,
          endColumn: 43,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      // Promise.all is not auto-bound to Promise
      code: 'const x = Promise.all;',
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 1,
          line: 1,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound() {}
}
const instance = new Foo();

let x;

x = instance.unbound; // THIS SHOULD ERROR
instance.unbound = x; // THIS SHOULD NOT
      `,
      errors: [
        {
          column: 5,
          endColumn: 21,
          endLine: 9,
          line: 9,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo extends Number {
  static parseInt = function (string: string, radix?: number): number {};
}
const foo = Foo;
['1', '2', '3'].map(foo.parseInt);
      `,
      errors: [
        {
          column: 21,
          endColumn: 33,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
declare const foo: Number;
const x = foo.toFixed;
      `,
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
declare const foo: Object;
const x = foo.hasOwnProperty;
      `,
      errors: [
        {
          column: 11,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
declare const foo: String;
const x = foo.slice;
      `,
      errors: [
        {
          column: 11,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
declare const foo: Date;
const x = foo.getTime;
      `,
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo extends Number {}
const x = Foo.parseInt;
      `,
      errors: [
        {
          column: 11,
          endColumn: 23,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo extends String {}
const x = Foo.fromCharCode;
      `,
      errors: [
        {
          column: 11,
          endColumn: 27,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo extends Object {}
const x = Foo.defineProperty;
      `,
      errors: [
        {
          column: 11,
          endColumn: 29,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo extends Date {}
const x = Foo.parse;
      `,
      errors: [
        {
          column: 11,
          endColumn: 20,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
const unbound = new Foo().unbound;
      `,
      errors: [
        {
          column: 17,
          endColumn: 34,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function (this: Foo) {};
}
const unbound = new Foo().unbound;
      `,
      errors: [
        {
          column: 17,
          endColumn: 34,
          endLine: 5,
          line: 5,
          messageId: 'unbound',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound() {}
}
const { unbound } = new Foo();
      `,
      errors: [
        {
          column: 9,
          endColumn: 16,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
const { unbound } = new Foo();
      `,
      errors: [
        {
          column: 9,
          endColumn: 16,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound() {}
}
let unbound;
({ unbound } = new Foo());
      `,
      errors: [
        {
          column: 4,
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
let unbound;
({ unbound } = new Foo());
      `,
      errors: [
        {
          column: 4,
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
function foo({ unbound }: Foo = new Foo()) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
declare const bar: Foo;
function foo({ unbound }: Foo = bar) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
declare const bar: Foo;
function foo({ unbound }: Foo = { unbound: () => {} }) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
declare const bar: Foo;
function foo({ unbound }: Foo = { unbound: function () {} }) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
function foo({ unbound }: Foo) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
function bar(cb: (arg: Foo) => void) {}
bar(({ unbound }) => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
function bar(cb: (arg: { unbound: () => void }) => void) {}
bar(({ unbound } = new Foo()) => {});
      `,
      errors: [
        {
          column: 8,
          endColumn: 15,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
for (const { unbound } of [new Foo(), new Foo()]) {
}
      `,
      errors: [
        {
          column: 14,
          endColumn: 21,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};

  foo({ unbound }: Foo) {}
}
      `,
      errors: [
        {
          column: 9,
          endColumn: 16,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
class Bar {
  unbound = function () {};
}
function foo({ unbound }: Foo | Bar) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
function foo({ unbound }: { unbound: () => string } | Foo) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
class Bar {
  unbound = () => {};
}
function foo({ unbound }: Foo | Bar) {}
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
const foo = ({ unbound }: Foo & { foo: () => 'bar' }) => {};
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
class Bar {
  unbound = () => {};
}
const foo = ({ unbound }: (Foo & { foo: () => 'bar' }) | Bar) => {};
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};
}
class Bar {
  unbound = () => {};
}
const foo = ({ unbound }: Foo & Bar) => {};
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  unbound = function () {};

  other = function () {};
}
class Bar {
  unbound = () => {};
}
const foo = ({ unbound, ...rest }: Foo & Bar) => {};
      `,
      errors: [
        {
          column: 16,
          endColumn: 23,
          endLine: 10,
          line: 10,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: 'const { unbound } = { unbound: function () {} };',
      errors: [
        {
          column: 9,
          endColumn: 16,
          endLine: 1,
          line: 1,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
function foo(
  { unbound }: { unbound: () => void } = { unbound: function () {} },
) {}
      `,
      errors: [
        {
          column: 5,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  floor = function () {};
}

const { floor } = Math.random() > 0.5 ? new Foo() : Math;
      `,
      errors: [
        {
          column: 9,
          endColumn: 14,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class CommunicationError {
  foo() {}
}
const { foo } = CommunicationError.prototype;
      `,
      errors: [
        {
          column: 9,
          endColumn: 12,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class CommunicationError {
  foo() {}
}
let foo;
({ foo } = CommunicationError.prototype);
      `,
      errors: [
        {
          column: 4,
          endColumn: 7,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
import { console } from './class';
const { log } = console;
      `,
      errors: [
        {
          column: 9,
          endColumn: 12,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: 'const { all } = Promise;',
      errors: [
        {
          column: 9,
          endColumn: 12,
          endLine: 1,
          line: 1,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/1866
    {
      code: `
class BaseClass {
  logThis() {}
}
class OtherClass extends BaseClass {
  constructor() {
    super();
    const x = super.logThis;
  }
}
      `,
      errors: [
        {
          column: 15,
          endColumn: 28,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/1866
    {
      code: `
class BaseClass {
  logThis() {}
}
class OtherClass extends BaseClass {
  constructor() {
    super();
    let x;
    x = super.logThis;
  }
}
      `,
      errors: [
        {
          column: 9,
          endColumn: 22,
          endLine: 9,
          line: 9,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
const values = {
  a() {},
  b: () => {},
};

const { a, b } = values;
      `,
      errors: [
        {
          column: 9,
          endColumn: 10,
          endLine: 7,
          line: 7,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
const values = {
  a() {},
  b: () => {},
};

const { a: c } = values;
      `,
      errors: [
        {
          column: 9,
          endColumn: 10,
          endLine: 7,
          line: 7,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
const values = {
  a() {},
  b: () => {},
};

const { b, a } = values;
      `,
      errors: [
        {
          column: 12,
          endColumn: 13,
          endLine: 7,
          line: 7,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/8636
    {
      code: `
const objectLiteral = {
  f: function () {},
};
const f = objectLiteral.f;
      `,
      errors: [
        {
          column: 11,
          endColumn: 26,
          endLine: 5,
          line: 5,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    // https://github.com/typescript-eslint/typescript-eslint/issues/11683
    {
      code: `
class Foo {
  bazz() {}
}
class Bar {
  bazz = 1;
}
declare const union: Foo | Bar;
const bound = union.bazz;
      `,
      errors: [
        {
          column: 15,
          endColumn: 25,
          endLine: 9,
          line: 9,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  bazz() {}
}
class Bar {
  bazz = 1;
}
declare const union: Foo | Bar;
declare const bazz: 'bazz';
const bound = union[bazz];
      `,
      errors: [
        {
          column: 15,
          endColumn: 26,
          endLine: 10,
          line: 10,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  bazz() {}
}
declare const foo: Foo;
foo['bazz'];
      `,
      errors: [
        {
          column: 1,
          endColumn: 12,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  bazz() {}
}
declare const foo: Foo;
declare const bazz: keyof Foo;
const bound = foo[bazz];
      `,
      errors: [
        {
          column: 15,
          endColumn: 24,
          endLine: 7,
          line: 7,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  bazz() {}
}
declare const foo: Foo;
const bound = foo[\`ba\${'zz'}\`];
      `,
      errors: [
        {
          column: 15,
          endColumn: 31,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  1() {}
}
declare const foo: Foo;
foo[1];
      `,
      errors: [
        {
          column: 1,
          endColumn: 7,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
const collator = new Intl.Collator('en');
const f = collator.resolvedOptions;
f();
      `,
      errors: [
        {
          column: 11,
          endColumn: 35,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  compare(a: string, b: string): number {
    return a.length - b.length;
  }
}
declare const foo: Foo;
const f = foo.compare;
      `,
      errors: [
        {
          column: 11,
          endColumn: 22,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Collator {
  compare(a: string, b: string): number {
    return a.length - b.length;
  }
}
declare const collator: Collator;
const f = collator.compare;
      `,
      errors: [
        {
          column: 11,
          endColumn: 27,
          endLine: 8,
          line: 8,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
declare const o: { m: () => void } & { m(): void };
const f = o.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 14,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
interface Foo {
  m(): void;
}
declare const foo: Partial<Foo>;
const m = foo.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 16,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
interface Foo {
  m(): void;
}
declare const foo: Readonly<Foo>;
const { m } = foo;
      `,
      errors: [
        {
          column: 9,
          endColumn: 10,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  m = function () {};
}
declare const foo: Readonly<Foo>;
const m = foo.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 16,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  m: (this: Foo) => void = function (this: Foo) {};
}
declare const foo: Readonly<Foo>;
const m = foo.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 16,
          endLine: 6,
          line: 6,
          messageId: 'unbound',
        },
      ],
    },
    {
      code: `
type Handler<T> = (value: T) => void;
class Foo<T> {
  m: Handler<T> = function () {};
}
declare const foo: Partial<Foo<string>>;
const m = foo.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 16,
          endLine: 7,
          line: 7,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
const foo = Object.freeze({ m: function () {} });
const { m } = foo;
      `,
      errors: [
        {
          column: 9,
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
class Foo {
  static m() {}
}
declare const foo: Readonly<typeof Foo>;
const m = foo.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 16,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
interface Foo {
  m(): void;
  m(value: string): void;
}
declare const foo: Partial<Foo> | null;
const m = foo?.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
    {
      code: `
interface Foo extends Array<number> {
  m(): void;
}
declare const foo: Pick<Foo, 'm'>;
const m = foo.m;
      `,
      errors: [
        {
          column: 11,
          endColumn: 16,
          endLine: 6,
          line: 6,
          messageId: 'unboundWithoutThisAnnotation',
        },
      ],
    },
  ],
});

ruleTester.run('unbound-method', rule, {
  assertionOptions: {
    requireData: true,
  },
  valid: [
    // checkImplementations is off by default
    `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
}
    `,
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  bound() {
    return 3;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  x = 3;
  bound() {
    return function (this: unknown) {
      return this;
    };
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound() {
    return class {
      y = this;
      z() {
        return this;
      }
      static {
        this;
      }
    };
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound = () => this.x;
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  unbound(): number;
}
class Example implements Foo {
  x = 3;
  unbound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  unknownValue: unknown;
  anyValue: any;
}
class Example implements Foo {
  x = 3;
  unknownValue() {
    return this.x;
  }
  anyValue() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  explicitThis: (this: Foo) => number;
}
class Example implements Foo {
  x = 3;
  explicitThis() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  get bound() {
    return () => this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: (value?: number) => number;
}
class Example implements Foo {
  x = 3;
  bound(): number;
  bound(value: number): number;
  bound(value?: number) {
    return value ?? 3;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
declare class Example implements Foo {
  bound(): number;
}
abstract class Abstract implements Foo {
  abstract bound(): number;
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  [key: string]: () => number;
}
class Example implements Foo {
  [key: string]: () => number;
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound() {
    const y: typeof this.x = 3;
    return y;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  static bound = () => 1;
}
class Derived extends Base {
  static bound() {
    return this.name.length;
  }
}
      `,
      options: [{ checkImplementations: true, ignoreStatic: true }],
    },
    {
      code: `
interface Instance {
  bound: () => number;
}
class Base {}
class Derived extends Base implements Instance {
  bound = () => 1;
  static bound() {
    return this.name.length;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  #x = 3;
  bound = () => this.#x;
  #bound() {
    return this.#x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const key = 'bound' as string;
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound = () => 3;
  [key]() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
declare function getKey(): string;
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound = () => 3;
  [getKey()]() {
    return this.x;
  }
}
const value: Foo = {
  bound: () => 3,
  [getKey()]() {
    return this;
  },
};
class Base {
  [getKey()] = () => 1;
}
class Derived extends Base {
  [getKey()]() {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const value = {
  x: 3,
  bound() {
    return this.x;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
declare function create(options: Foo & ThisType<{ x: number }>): void;
create({
  bound() {
    return this.x;
  },
});
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Options {
  computed: { [key: string]: () => number };
}
declare function create(options: Options & ThisType<{ x: number }>): void;
create({
  computed: {
    value() {
      return this.x;
    },
  },
});
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
const value: Foo = {
  bound() {
    return 3;
  },
  get other() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
declare const element: {
  onclick: ((this: { id: string }, event: Event) => unknown) | null;
};
element.onclick = function () {
  return this.id;
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Plugins {
  plugin: () => unknown;
}
declare const plugins: Plugins;
plugins.plugin = function () {
  return this;
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
declare const anything: any;
anything.bound = function () {
  return this;
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  unbound() {}
  bound = () => {};
  constructor() {
    this.unbound = function () {
      return this;
    };
    this.bound = () => this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  bound?: () => void;
  other?: () => void;
  constructor() {
    this.other = this.bound;
    this.other += function () {
      return this;
    };
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Discriminated =
  { kind: 'bound'; method: () => void } | { kind: 'unbound'; method(): void };
const value: Discriminated = {
  kind: 'unbound',
  method() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Either = { method: () => void } | { method: (this: { x: 1 }) => void };
const value: Either = {
  method() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound(this: undefined) {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  static bound?: () => void;
}
Example.bound = function () {
  return this;
};
      `,
      options: [{ checkImplementations: true, ignoreStatic: true }],
    },
    {
      code: `
class Example {
  bound?: () => void;
}
declare const example: Example;
declare const key: 'bound';
example[key] = function () {
  return this;
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound(this: void) {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => void;
}
class Example implements Foo {
  bound() {
    function inner(this: unknown) {
      return this;
    }
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound() {
    return class {
      accessor y = this;
    };
  }
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Foo = {
  unbound(): number;
};
class Example implements Foo {
  x = 3;
  unbound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  unbound(): number;
}
interface Bar {
  other?: string;
}
type Both = Foo & Bar;
class Example implements Both {
  x = 3;
  unbound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  bound(this: Example) {
    return 3;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound(this: unknown) {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound(this: Example | void) {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
declare const Untyped: any;
class Example extends Untyped {
  bound() {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound() {
    let self: typeof this | undefined;
    return self;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
declare function create(
  options: (Foo & ThisType<{ x: number }>) | undefined,
): void;
create({
  bound() {
    return this.x;
  },
});
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Options {
  computed: { value: () => number };
}
declare function create(options: Options & ThisType<{ x: number }>): void;
create({
  computed: {
    value() {
      return this.x;
    },
  },
});
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const value: object = {
  method() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  x: number;
  bound: () => number;
}
const value: Foo = {
  x: 3,
  get bound() {
    const { x } = this;
    return () => x;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  x = 3;
  unbound = function () {
    return 1;
  };
}
class Derived extends Base {
  override unbound = function (this: Derived) {
    return this.x;
  };
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Methods {
  unbound(): number;
}
class Example implements Readonly<Methods> {
  x = 3;
  unbound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Methods {
  unbound(): number;
}
type WithThis<T> = { [K in keyof T]: (this: T) => number };
class Example implements WithThis<Methods> {
  x = 3;
  unbound(this: Example) {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Methods {
  bound(): number;
}
type WithFunctions<T> = { [K in keyof T]: T[K] | (() => number) };
class Example implements WithFunctions<Methods> {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  unbound(): number;
  unbound(value: number): number;
  unbound(value?: number) {
    return value ?? 3;
  }
}
class Derived extends Base {
  x = 3;
  override unbound() {
    return this.x;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
declare const key: unique symbol;
const value: Record<string, () => unknown> = {
  [key]() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
declare function getKey(): symbol;
const value: Record<string, () => unknown> = {
  [getKey()]() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const value: Record<string, unknown> = {
  method() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  [key: string]: () => unknown;
  unbound(): unknown;
}
const value: Foo = {
  unbound() {
    return this;
  },
};
      `,
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {}
class Derived extends Base {
  static constructor() {
    return this;
  }
}
      `,
      options: [{ checkImplementations: true }],
    },
  ],
  invalid: [
    {
      // https://github.com/typescript-eslint/typescript-eslint/issues/3503
      code: `
interface Foo {
  unbound(): number;
  unboundOk(this: void): number;
}
class Example implements Foo {
  x = 3;
  unbound() {
    return this.x;
  }
  unboundOk() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'unboundOk', typeName: 'Foo' },
          endColumn: 12,
          endLine: 11,
          line: 11,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      // https://github.com/typescript-eslint/typescript-eslint/issues/3503
      code: `
interface Foo {
  unbound(): number;
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  unbound() {
    return this.x;
  }
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 11,
          line: 11,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Foo = {
  bound: () => number;
};
class Example implements Foo {
  x = 3;
  bound = function (this: Example) {
    return this.x;
  };
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Foo = {
  bound: (this: void) => number;
};
class Example implements Foo {
  x = 3;
  accessor bound = function () {
    return this.x;
  };
}
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 12,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Foo = {
  bound?: () => Promise<number>;
};
class Example implements Foo {
  x = 3;
  async bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 9,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 14,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
type Foo = {
  bound: (() => Iterator<number>) | undefined;
};
class Example implements Foo {
  x = 3;
  *bound() {
    yield this.x;
  }
}
      `,
      errors: [
        {
          column: 4,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 9,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return [1].map(() => this.x)[0];
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  method() {
    return 1;
  }
}
interface Foo {
  bound: () => number;
}
class Example extends Base implements Foo {
  bound() {
    return super.method();
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 11,
          line: 11,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  x = 3;
  method(this: void) {
    return 1;
  }
}
class Derived extends Base {
  override method() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 12,
          data: { name: 'method', typeName: 'Base' },
          endColumn: 18,
          endLine: 9,
          line: 9,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  bound = () => 1;
}
class Implementer implements Base {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Base' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  x = 3;
  bound = function (this: void) {
    return 1;
  };
}
class Derived extends Base {
  override bound = function (this: Derived) {
    return this.x;
  };
}
      `,
      errors: [
        {
          column: 12,
          data: { name: 'bound', typeName: 'Base' },
          endColumn: 17,
          endLine: 9,
          line: 9,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Implementer implements Foo {
  bound() {
    return 1;
  }
}
class Subclass extends Implementer {
  x = 3;
  override bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 12,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 17,
          endLine: 12,
          line: 12,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
abstract class Abstract implements Foo {
  abstract bound(): number;
}
class Concrete extends Abstract {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 10,
          line: 10,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo<T> {
  bound: () => T;
}
class Example implements Foo<number> {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo<number>' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Readonly<Foo> {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Readonly<Foo>' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
interface Redeclared extends Foo {
  bound(): number;
}
class Example implements Redeclared {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 10,
          line: 10,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
const Example = class implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
import { BoundStyle } from './class';
class Example implements BoundStyle {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'BoundStyle' },
          endColumn: 8,
          endLine: 5,
          line: 5,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
function mixin(Base: new () => object) {
  return class extends Base implements Foo {
    bound = () => 1;
  };
}
class Example extends mixin(Object) {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: {
            name: 'bound',
            typeName: '(Anonymous class)',
          },
          endColumn: 8,
          endLine: 12,
          line: 12,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  'quoted-bound': () => number;
}
class Example implements Foo {
  x = 3;
  'quoted-bound'() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'quoted-bound', typeName: 'Foo' },
          endColumn: 17,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  ['bound']() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 4,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 11,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  [Symbol.iterator]: () => Iterator<number>;
}
class Example implements Foo {
  x = 3;
  *[Symbol.iterator]() {
    yield this.x;
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: '[Symbol.iterator]', typeName: 'Foo' },
          endColumn: 20,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Instance {
  bound: () => number;
}
class Base {
  static bound = () => 1;
}
class Derived extends Base implements Instance {
  bound = () => 1;
  static bound() {
    return this.name.length;
  }
}
      `,
      errors: [
        {
          column: 10,
          data: { name: 'bound', typeName: 'typeof Base' },
          endColumn: 15,
          endLine: 10,
          line: 10,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  x: number;
  bound: () => number;
}
const value: Foo = {
  x: 3,
  bound() {
    return this.x;
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 8,
          line: 8,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  x: number;
  bound: () => number;
}
const value = {
  x: 3,
  bound: function () {
    return this.x;
  },
} satisfies Foo;
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 8,
          line: 8,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  x: number;
  bound: () => number;
}
const value = {
  x: 3,
  bound() {
    return this.x;
  },
} as Foo;
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 8,
          line: 8,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  x: number;
  bound: () => number;
}
const value: Foo | undefined = {
  x: 3,
  bound() {
    return this.x;
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 8,
          line: 8,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  x: number;
  bound: () => number;
}
declare function takesFoo(foo: Foo): void;
takesFoo({
  x: 3,
  bound() {
    return this.x;
  },
});
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 9,
          line: 9,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      // https://github.com/typescript-eslint/typescript-eslint/issues/3503#issuecomment-3369321736
      code: `
class Base {
  bound?: () => void;
  constructor() {
    this.bound = function () {
      console.log(this.bound);
    };
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: 'bound', typeName: 'Base' },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  constructor(public parameter: () => void) {
    this.parameter = function () {
      console.log(this);
    };
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: 'parameter', typeName: 'Base' },
          endColumn: 19,
          endLine: 4,
          line: 4,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Base {
  bound?: () => void;
}
declare const base: Base;
base.bound = function () {
  console.log(this);
};
      `,
      errors: [
        {
          column: 1,
          data: { name: 'bound', typeName: 'Base' },
          endColumn: 11,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return class {
      [this.x] = 1;
    };
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound?: () => number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      languageOptions: {
        parserOptions: {
          tsconfigRootDir: path.join(rootDir, 'unstrict'),
        },
      },
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const value: Record<'bound', () => number> = {
  bound() {
    return this.bound();
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Record<"bound", () => number>' },
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
declare const condition: boolean;
const value: Foo = {
  bound: condition
    ? function () {
        return this.bound();
      }
    : () => 1,
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  bound = (): unknown => 1;
}
class Derived extends Example {
  override bound = function () {
    return this;
  } as () => unknown;
}
      `,
      errors: [
        {
          column: 12,
          data: { name: 'bound', typeName: 'Example' },
          endColumn: 17,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  bound?: () => void;
  constructor() {
    this.bound ||= function () {
      console.log(this);
    };
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: 'bound', typeName: 'Example' },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  static bound?: () => void;
}
Example.bound = function () {
  return this;
};
      `,
      errors: [
        {
          column: 1,
          data: { name: 'bound', typeName: 'Example' },
          endColumn: 14,
          endLine: 5,
          line: 5,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  bound?: () => void;
}
declare const example: Example;
example['bound'] = function () {
  return this;
};
      `,
      errors: [
        {
          column: 1,
          data: { name: 'bound', typeName: 'Example' },
          endColumn: 17,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
declare const other: (() => unknown) | undefined;
const value: Foo = {
  bound:
    other ??
    function () {
      return this;
    },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
class Example implements Foo {
  bound(this: any) {
    return this;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => number;
}
class Implementer implements Foo {
  bound() {
    return 1;
  }
}
declare const Mixed: new () => Implementer & { x: number };
class Example extends Mixed {
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 12,
          line: 12,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound(this: undefined): number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound(this: unknown): number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: (this: unknown) => number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound(this: Foo | void): number;
}
class Example implements Foo {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Methods {
  bound(): number;
}
type FunctionProperties<T> = { [K in keyof T]: () => number };
class Example implements FunctionProperties<Methods> {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'FunctionProperties<Methods>' },
          endColumn: 8,
          endLine: 8,
          line: 8,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Methods {
  bound(): unknown;
}
type VoidThis<T> = { [K in keyof T]: (this: void) => unknown };
const value: VoidThis<Methods> = {
  bound() {
    return this;
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'VoidThis<Methods>' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const value: Record<string, () => number> = {
  bound() {
    return this.other();
  },
  other: () => 1,
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Record<string, () => number>' },
          endColumn: 8,
          endLine: 3,
          line: 3,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const base = { bound: () => 1 };
type Base = typeof base;
class Example implements Base {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: '{ bound: () => number; }' },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const bound = () => 1;
const base = { bound };
type Base = typeof base;
class Example implements Base {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: '{ bound: () => number; }' },
          endColumn: 8,
          endLine: 7,
          line: 7,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Example {
  bound?: () => void;
  constructor() {
    this.bound &&= function () {
      console.log(this);
    };
  }
}
      `,
      errors: [
        {
          column: 5,
          data: { name: 'bound', typeName: 'Example' },
          endColumn: 15,
          endLine: 5,
          line: 5,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
const value: Foo = {
  bound: function (this: Foo) {
    return this;
  }!,
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
const value: Foo = {
  bound: function (this: Foo) {
    return this;
  } satisfies () => unknown,
};
      `,
      dependencyConstraints: { typescript: '4.9' },
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Foo {
  bound: () => unknown;
}
const value: Foo = {
  bound: <() => unknown>function (this: Foo) {
    return this;
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Foo' },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
class Methods {
  bound() {
    return 1;
  }
}
type FunctionProperties<T> = { [K in keyof T]: () => number };
class Example implements FunctionProperties<Methods> {
  x = 3;
  bound() {
    return this.x;
  }
}
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'FunctionProperties<Methods>' },
          endColumn: 8,
          endLine: 10,
          line: 10,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
interface Methods {
  method(): unknown;
}
const value: Record<'bound', Methods['method']> = {
  bound() {
    return this;
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: 'bound', typeName: 'Record<"bound", () => unknown>' },
          endColumn: 8,
          endLine: 6,
          line: 6,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
    {
      code: `
const value: Record<string, () => unknown> = {
  __bound() {
    return this;
  },
};
      `,
      errors: [
        {
          column: 3,
          data: { name: '__bound', typeName: 'Record<string, () => unknown>' },
          endColumn: 10,
          endLine: 3,
          line: 3,
          messageId: 'unboundImplementation',
        },
      ],
      options: [{ checkImplementations: true }],
    },
  ],
});
