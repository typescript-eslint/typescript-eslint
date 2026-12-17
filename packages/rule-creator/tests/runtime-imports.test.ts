vi.mock('@typescript-eslint/types-eslint', () => {
  throw new Error('@typescript-eslint/types-eslint should not be loaded.');
});

// Loading types-eslint at runtime would load eslint, which might not be installed.
it('does not load @typescript-eslint/types-eslint at runtime', async () => {
  await expect(import('../src/index.js')).resolves.toHaveProperty(
    'RuleCreator',
  );
});
