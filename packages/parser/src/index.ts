// Loaded first to report unsupported TypeScript versions before anything uses them.
import '@typescript-eslint/typescript-estree/use-at-your-own-risk/typescript';

export { parse, parseForESLint, type ParserOptions } from './parser';
export {
  clearCaches,
  createProgram,
  type ParserServices,
  type ParserServicesWithoutTypeInformation,
  type ParserServicesWithTypeInformation,
  withoutProjectParserOptions,
} from '@typescript-eslint/typescript-estree';

// note - cannot migrate this to an import statement because it will make TSC copy the package.json to the dist folder
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
export const version: string = require('../package.json').version;

export interface Meta {
  name: string;
  version: string;
}

export const meta: Meta = {
  name: 'typescript-eslint/parser',
  version,
};
