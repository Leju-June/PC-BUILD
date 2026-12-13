// 웹 연습 화면을 한 파일(dist/index.html)로 묶는다.
import { build } from 'esbuild';
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const walk = (d) =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.ya?ml$/.test(n) ? [p] : [];
  });
const sources = walk(join(root, 'patterns'))
  .sort()
  .map((f) => ({ file: relative(root, f), text: readFileSync(f, 'utf8') }));

const patterns = {
  name: 'patterns',
  setup(b) {
    b.onResolve({ filter: /^virtual:patterns$/ }, () => ({ path: 'patterns', namespace: 'virtual' }));
    b.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
      contents: `export const PATTERN_SOURCES = ${JSON.stringify(sources)};`,
      loader: 'js',
    }));
  },
};

const common = { bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, plugins: [patterns] };
const w = await build({ ...common, entryPoints: [join(root, 'src/web/worker.ts')] });
const workerSrc = w.outputFiles[0].text;
const a = await build({
  ...common,
  entryPoints: [join(root, 'src/web/app.ts')],
  define: { __WORKER_SRC__: JSON.stringify(workerSrc) },
});
const app = a.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync(join(root, 'web/index.html'), 'utf8').replace('/*APP*/', () => app);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), html);
console.log(`dist/index.html (${(html.length / 1024).toFixed(0)} KB)`);
