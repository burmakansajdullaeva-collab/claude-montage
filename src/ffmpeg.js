import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';

/** Тышкы программаны иштетип, stdout'ту кайтарат. */
export function run(cmd, args, { inherit = false } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: inherit ? ['ignore', 'inherit', 'inherit'] : ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout?.on('data', (d) => (out += d));
    p.stderr?.on('data', (d) => (err += d));
    p.on('error', (e) =>
      reject(e.code === 'ENOENT' ? new Error(`"${cmd}" табылган жок. FFmpeg орнотуңуз (scripts/setup.sh).`) : e));
    p.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} ${code} коду менен аяктады\n${err.split('\n').slice(-8).join('\n')}`)));
  });
}

/** FFmpeg'ди иштетет. Чыгуучу файлды ар дайым ашык жазат (-y). */
export function ffmpeg(args, opts) {
  return run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-stats', '-y', ...args], { inherit: true, ...opts });
}

/** ffprobe аркылуу медиа маалыматын JSON катары алат. */
export async function probe(file) {
  const out = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  return JSON.parse(out);
}

export async function assertFile(file) {
  try { await access(file); } catch { throw new Error(`Файл табылган жок: ${file}`); }
}
