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
  // Ctrl+C же SIGTERM: иштеп жаткан FFmpeg'дерди токтотуп, андан соң чыгабыз (процесстер жетим калбасын)
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.once(sig, async () => {
      console.log('\nТоктотулууда…');
      const n = await server.cancelAll();
      if (n) console.log(`${n} жумуш токтотулду`);
      server.close(() => process.exit(0));
      server.closeAllConnections?.();
    });
  }
  await new Promise((res) => server.on('close', res));
}
