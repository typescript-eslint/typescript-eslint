import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

import { EXPERIMENTAL_getNativeParserServices } from '@typescript-eslint/utils/native';

import { deferListeners } from './deferListeners';

/**
 * {@link deferListeners} that still runs every listener call, but first gets
 * the types they will ask for in one IPC call: the listeners then find them in
 * the shared cache instead of asking one node at a time.
 */
export function prefetchTypes(
  context: Readonly<TSESLint.RuleContext<string, readonly unknown[]>>,
  listeners: TSESLint.RuleListener,
  selectorsToDefer: readonly string[],
  getNodesToPrefetch: (node: never) => readonly TSESTree.Node[],
): TSESLint.RuleListener {
  const services = EXPERIMENTAL_getNativeParserServices(context);

  return deferListeners(listeners, selectorsToDefer, nodes => {
    services.native.getTypesAtLocations(nodes.flatMap(getNodesToPrefetch));

    return nodes.map(() => true);
  });
}
