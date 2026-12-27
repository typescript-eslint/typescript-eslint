import type { RuleTesterConfig } from '../types/RuleTesterConfig';

export function omitCustomConfigProperties(
  config: Partial<RuleTesterConfig>,
): Omit<typeof config, 'cwd' | 'defaultFilenames' | 'dependencyConstraints'> {
  const copy = { ...config };

  delete copy.cwd;
  delete copy.defaultFilenames;
  delete copy.dependencyConstraints;

  return copy;
}
