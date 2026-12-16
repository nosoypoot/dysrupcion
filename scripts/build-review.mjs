import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'public');
const output = path.join(root, 'dist', 'review');

// Only replace this known, generated directory; never modify public/ or Wrangler.
if (path.relative(root, output) !== path.join('dist', 'review')) throw new Error('Unexpected review output path');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, {
  recursive: true,
  filter: file => file !== path.join(source, 'admin') && !file.startsWith(path.join(source, 'admin') + path.sep),
});

const robots = '<meta name="robots" content="noindex, nofollow, noarchive">';

async function labelPages(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await labelPages(file);
    else if (entry.name.endsWith('.html')) {
      let html = await readFile(file, 'utf8');
      html = html.replace(/<html\b/, '<html data-review="true"')
        .replace('</head>', robots + '\n</head>')
        .replace(/(<form id="(?:event|initiative)-form"[^>]*>)/,
          '$1\n<p class="input-hint">Usa datos ficticios. Esta propuesta no se guarda ni se publica.</p>');
      if (['directorio.html', 'metricas.html'].includes(entry.name)) {
        html = html.replace(/(<p class="eyebrow">[^<]+)/, '$1 · Datos de ejemplo');
      }
      await writeFile(file, html);
    }
  }
}
await labelPages(output);
await writeFile(path.join(output, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log('Vercel review built in dist/review (real registration, other forms simulated, admin excluded).');
