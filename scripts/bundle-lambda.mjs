import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'backend', 'lambda-bundle');

try {
  await fs.rm(outDir, { recursive: true, force: true });
} catch {
  // On Windows/OneDrive, removing an existing synced folder can throw EPERM/EBUSY; overwrite files in place.
}
await fs.mkdir(outDir, { recursive: true });

await build({
  entryPoints: [path.join(root, 'backend', 'src', 'lambda.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile: path.join(outDir, 'index.mjs'),
  sourcemap: true,
  banner: {
    js: `import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);`,
  },
  external: [],
});

await fs.writeFile(
  path.join(outDir, 'package.json'),
  JSON.stringify({ name: 'fogroute-lambda-bundle', type: 'module', version: '1.0.0' }, null, 2),
  'utf8'
);

const stat = await fs.stat(path.join(outDir, 'index.mjs'));
console.log(`Bundled AWS Lambda artifact: backend/lambda-bundle/index.mjs (${(stat.size / 1024).toFixed(1)} KB)`);
