import { readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const roots = process.argv.slice(2);
const files = [];

function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', 'dist', '.angular', '.claude', '.git'].includes(entry.name))
        collect(file);
    } else if (entry.name.endsWith('.test.mjs')) files.push(file);
  }
}

for (const directory of roots.length
  ? roots
  : ['server', 'broadcaster', 'web/src', 'web/scripts', 'libs', 'tests/integration'])
  collect(resolve(root, directory));

if (!files.length) throw new Error('No Node test files found in the requested directories.');
console.log(`Running ${files.length} Node test files.`);
const result = spawnSync(process.execPath, ['--test', ...files.sort()], {
  cwd: root,
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
