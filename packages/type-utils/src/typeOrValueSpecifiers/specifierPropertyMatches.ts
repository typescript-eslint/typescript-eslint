import type { TypeOrValueSpecifier } from '../TypeOrValueSpecifier';

export function specifierPropertyMatches(
  specifier: TypeOrValueSpecifier,
  propertyName: string | undefined,
): boolean {
  if (typeof specifier === 'string' || specifier.properties == null) {
    return propertyName == null;
  }

  return propertyName != null && specifier.properties.includes(propertyName);
}
