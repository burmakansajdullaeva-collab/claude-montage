import { resolve } from 'node:path';
import { createMontageServer } from '../server.js';

export const help = 'serve [--port 3000] [--dir workspace]   Веб интерфейсти иштетет';
export const options = { port: { type: 'string' }, dir: { type: 'string' } };

export async function run({ values }) {
  const port = Number(values.port ?? 3000);
  const workDir = resolve(values.dir ?? 'workspace');
  const server = await createMontageServer({ workDir });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Montage иштеп жатат: http://127.0.0.1:${port}  (файлдар: ${workDir})`);
  });
  await new Promise((res) => server.on('close', res));
}
