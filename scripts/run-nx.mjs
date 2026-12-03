import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Windows named-pipe limits are exceeded by long OneDrive/non-Latin checkout paths.
// In-process plugins avoid those pipes without requiring machine-specific configuration.
const env = { ...process.env };
if (process.platform === 'win32') {
  env.NX_DAEMON = 'false';
  env.NX_ISOLATE_PLUGINS = 'false';
}
const child = spawn(
  process.execPath,
  [
    fileURLToPath(new URL('../node_modules/nx/dist/bin/nx.js', import.meta.url)),
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit', env },
);
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
