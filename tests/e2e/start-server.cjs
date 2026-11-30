const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const projectRoot = path.resolve(__dirname, '../..');
const buildDir = process.env.CZ_BUILD_DIR || path.join(projectRoot, 'build');
const executable = process.env.CZ_E2E_SERVER_PATH || path.join(
  buildDir,
  process.platform === 'win32' ? 'CharacterZeroE2EServer.exe' : 'CharacterZeroE2EServer',
);
const tempRoot = process.env.CZ_E2E_TMPDIR || os.tmpdir();
const dataDir = fs.mkdtempSync(path.join(tempRoot, 'characterzero-e2e-'));
const port = process.env.CZ_E2E_PORT || '18088';

if (!fs.existsSync(executable)) {
  fs.rmSync(dataDir, { recursive: true, force: true });
  console.error(`E2E server executable not found: ${executable}`);
  process.exit(1);
}

const server = spawn(
  executable,
  [
    path.join(dataDir, 'characterzero.db'),
    path.join(projectRoot, 'web'),
    path.join(projectRoot, 'src', 'db', 'migrations'),
    port,
  ],
  { stdio: 'inherit' },
);

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    stopping = true;
    server.kill(signal);
  });
}

server.once('error', error => {
  console.error(`Could not start E2E server: ${error.message}`);
  fs.rmSync(dataDir, { recursive: true, force: true });
  process.exitCode = 1;
});

server.once('exit', code => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  process.exitCode = stopping ? 0 : (code ?? 1);
});
