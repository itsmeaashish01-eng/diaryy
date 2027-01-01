import { defineConfig } from 'vitest/config';
export default defineConfig({ test: {
    // The reminder tests replay weeks minute by minute, which a busy CI machine does slowly.
    testTimeout: 30_000, include: ['tests/*.test.ts'], environment: 'node' } });
