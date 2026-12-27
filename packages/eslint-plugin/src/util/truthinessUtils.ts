import { isTypeLiteralType } from '@typescript-eslint/type-utils';
import * as ts from '@typescript-eslint/typescript-estree/use-at-your-own-risk/typescript';
import * as tsutils from 'ts-api-utils';

import { getValueOfLiteralType } from './getValueOfLiteralType';

// Truthiness utilities
const isTruthyLiteral = (type: ts.Type): boolean =>
  tsutils.isTrueLiteralType(type) ||
  (isTypeLiteralType(type) && !!getValueOfLiteralType(type));

export const isPossiblyFalsy = (type: ts.Type): boolean =>
  tsutils
    .unionConstituents(type)
    // Intersections like `string & {}` can also be possibly falsy,
    // requiring us to look into the intersection.
    .flatMap(type => tsutils.intersectionConstituents(type))
    // PossiblyFalsy flag includes literal values, so exclude ones that
    // are definitely truthy
    .filter(t => !isTruthyLiteral(t))
    .some(type => tsutils.isTypeFlagSet(type, ts.TypeFlags.PossiblyFalsy));

export const isPossiblyTruthy = (type: ts.Type): boolean =>
  tsutils
    .unionConstituents(type)
    .map(type => tsutils.intersectionConstituents(type))
    .some(intersectionParts =>
      // It is possible to define intersections that are always falsy,
      // like `"" & { __brand: string }`.
      intersectionParts.every(type => !tsutils.isFalsyType(type)),
    );
