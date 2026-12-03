import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Use the web workspace's declared compiler, without another parser dependency.
const ts = createRequire(new URL('../web/package.json', import.meta.url))('typescript');
const root = fileURLToPath(new URL('../', import.meta.url));
const files = [];
const problems = [];
const graph = new Map();
const local = (file) => relative(root, file).split(sep).join('/');

function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', 'tests'].includes(entry.name)) collect(file);
    } else if (
      /\.(ts|mjs)$/.test(entry.name) &&
      !/\.(spec|test)\.|\.d\.(ts|mts)$/.test(entry.name)
    ) {
      files.push(file);
    }
  }
}

collect(resolve(root, 'web/src'));
collect(resolve(root, 'server'));
collect(resolve(root, 'broadcaster'));
collect(resolve(root, 'studio/src'));
collect(resolve(root, 'libs'));

function dependency(file, specifier) {
  if (!specifier.startsWith('.') && !specifier.startsWith('@radialla/')) return null;
  // Workspace libraries are imported by package name: @radialla/<name> is libs/<name>/src/index.
  const base = specifier.startsWith('@radialla/')
    ? resolve(root, 'libs', specifier.slice('@radialla/'.length), 'src/index')
    : resolve(dirname(file), specifier);
  const target = [base, base + '.ts', base + '.mjs', base + '.json'].find((file) =>
    existsSync(file),
  );
  if (!target) {
    problems.push(`${local(file)}: unresolved import ${specifier}`);
    return null;
  }
  const from = local(file);
  const to = local(target);
  const application = (path) => /^(web|studio|server|broadcaster)\//.exec(path)?.[1];
  if (application(from) && application(to) && application(from) !== application(to))
    problems.push(`${from}: runtime code must not import another application (${to})`);
  if (from.startsWith('libs/') && application(to))
    problems.push(`${from}: libraries must not depend on applications (${to})`);
  // The live protocol signs with the shared server secret; browsers must never bundle it.
  if (/^(web|studio)\//.test(from) && to.startsWith('libs/live-protocol/'))
    problems.push(`${from}: browser code must not import the server-only live protocol`);
  if (
    /^(web|studio)\/src\/app\/shared\//.test(from) &&
    /^(web|studio)\/src\/app\/(core|features)\//.test(to)
  )
    problems.push(`${from}: shared must not depend on core or features (${to})`);
  if (
    /^(web|studio)\/src\/app\/core\//.test(from) &&
    /^(web|studio)\/src\/app\/(features|shared\/ui)\//.test(to)
  )
    problems.push(`${from}: core must not depend on presentation (${to})`);
  return target;
}

for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const edges = [];
  if (/^(web|studio)\/src\/app\/core\//.test(local(file)) && /@Component\s*\(/.test(source.text))
    problems.push(`${local(file)}: components belong in features or shared/ui`);
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const target = dependency(file, node.moduleSpecifier.text);
      if (target && !node.isTypeOnly && !node.importClause?.isTypeOnly) edges.push(target);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const target = dependency(file, node.arguments[0].text);
      if (target) edges.push(target);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  graph.set(file, edges);
}

const visited = new Set();
const active = new Set();
function visit(file, path = []) {
  if (active.has(file)) {
    problems.push(
      `Circular dependency: ${[...path.slice(path.indexOf(file)), file].map(local).join(' -> ')}`,
    );
    return;
  }
  if (visited.has(file)) return;
  visited.add(file);
  active.add(file);
  for (const next of graph.get(file) || []) visit(next, [...path, file]);
  active.delete(file);
}
for (const file of files) visit(file);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else
  console.log(
    `Architecture checked: ${files.length} source files; no forbidden dependencies or cycles.`,
  );
