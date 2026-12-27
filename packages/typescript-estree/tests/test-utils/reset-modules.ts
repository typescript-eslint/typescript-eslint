// Runs before each test file, so files that mock modules get a fresh module
// graph while still sharing a worker with the rest of the suite.
vi.resetModules();
