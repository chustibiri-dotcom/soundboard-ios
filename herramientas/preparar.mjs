// Apunta en sw.js qué archivos forman la app y su versión. Se ejecuta antes de publicar: npm run preparar
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const FOLDERS = ['css', 'js', 'fuentes', 'iconos', 'vendor'];

/** Todo lo que hace falta para arrancar. Los sonidos se guardan aparte, poco a poco. */
export async function shellFiles() {
  const inside = await Promise.all(FOLDERS.map(async (folder) => (await readdir(new URL(`${folder}/`, ROOT), { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && !f.name.endsWith('.txt')).map((f) => `${f.parentPath ?? f.path}/${f.name}`.slice(fileURLToPath(ROOT).length).replace(/\/+/g, '/'))));
  return ['./', 'manifest.webmanifest', 'catalogo.json', 'biblioteca/indice.json', ...inside.flat().sort()];
}

export async function version() {
  const hash = createHash('sha256');
  for (const file of await shellFiles()) hash.update(file).update(await readFile(new URL(file === './' ? 'index.html' : file, ROOT)));
  for (const folder of ['sonidos', 'biblioteca']) for (const file of (await readdir(new URL(`${folder}/`, ROOT))).sort()) hash.update(file);
  return hash.digest('hex').slice(0, 12);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = new URL('sw.js', ROOT), code = await readFile(path, 'utf8'), files = await shellFiles(), v = await version();
  await writeFile(path, code.replace(/const VERSION = '[^']*'/, `const VERSION = '${v}'`).replace(/const SHELL = \[[\s\S]*?\];/, `const SHELL = ${JSON.stringify(files, null, 1)};`));
  console.log(`Versión ${v}: ${files.length} archivos`);
}
