const path = require('node:path');
const { defineConfig } = require('@playwright/test');

const projectRoot = path.resolve(__dirname, '../..');
const buildDir = process.env.CZ_BUILD_DIR || path.join(projectRoot, 'build');
const port = process.env.CZ_E2E_PORT || '18088';

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  reporter: 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: 'chromium',
    headless: true,
  },
  webServer: {
    command: 'node start-server.cjs',
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    gracefulShutdown: {
      signal: 'SIGTERM',
      timeout: 5_000,
    },
    env: {
      ...process.env,
      CZ_E2E_PORT: port,
      CZ_BUILD_DIR: buildDir,
    },
  },
});
