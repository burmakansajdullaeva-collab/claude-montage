import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';

/** Тышкы программаны иштетип, stdout'ту кайтарат. onLine берилсе, stdout саптары ошого жөнөтүлөт. */
export function run(cmd, args, { inherit = false, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: inherit ? ['ignore', 'inherit', 'inherit'] : ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', buf = '';
    p.stdout?.on('data', (d) => {
      if (!onLine) { out += d; return; }
      buf += d;
      const lines = buf.split('\n'); buf = lines.pop();
      lines.forEach(onLine);
    });
    p.stderr?.on('data', (d) => (err += d));
    p.on('error', (e) =>
      reject(e.code === 'ENOENT' ? new Error(`"${cmd}" табылган жок. FFmpeg орнотуңуз (scripts/setup.sh).`) : e));
    p.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} ${code} коду менен аяктады\n${err.split('\n').slice(-8).join('\n')}`)));
  });
}

/**
 * FFmpeg'ди иштетет. Чыгуучу файлды ар дайым ашык жазат (-y).
 * onProgress(секунда) берилсе, чыгуучу видеонун даяр болгон убактысы ошого билдирилет.
 */
export function ffmpeg(args, { onProgress, ...opts } = {}) {
  if (!onProgress) return run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-stats', '-y', ...args], { inherit: true, ...opts });
  const onLine = (line) => {
    const m = /^out_time_us=(\d+)$/.exec(line.trim());
    if (m) onProgress(Number(m[1]) / 1e6);
  };
  return run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y', ...args], { ...opts, onLine });
}

/** ffprobe аркылуу медиа маалыматын JSON катары алат. */
export async function probe(file) {
  const out = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  return JSON.parse(out);
}

export async function assertFile(file) {
  try { await access(file); } catch { throw new Error(`Файл табылган жок: ${file}`); }
}
