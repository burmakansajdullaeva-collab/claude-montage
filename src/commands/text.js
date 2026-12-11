import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ffmpeg, assertFile } from '../ffmpeg.js';
import { parseTime, requireOutput, findFont, escapeFilterValue } from '../utils.js';

export const help = 'text <видео> -t "<текст>" -o <чыгуу> [--pos top|center|bottom] [--size 48] [--color white] [-s <башы>] [-e <аягы>] [--font <ttf>]   Текст кошот';
export const options = {
  text: { type: 'string', short: 't' },
  pos: { type: 'string' },
  size: { type: 'string' },
  color: { type: 'string' },
  start: { type: 'string', short: 's' },
  end: { type: 'string', short: 'e' },
  font: { type: 'string' },
};

const Y = { top: 'h*0.08', center: '(h-text_h)/2', bottom: 'h-text_h-h*0.08' };

/** drawtext фильтрин түзөт (текст файлдан окулат, ошондуктан экранирлөө көйгөйү жок). */
export function buildFilter({ textFile, fontFile, pos = 'bottom', size = 48, color = 'white', start, end }) {
  if (!(pos in Y)) throw new Error(`pos: top, center же bottom болушу керек`);
  if (!(Number(size) > 0)) throw new Error('size оң сан болушу керек');
  if (!/^[a-zA-Z0-9#@.]+$/.test(color)) throw new Error('Туура эмес түс');
  let f = `drawtext=fontfile='${escapeFilterValue(fontFile)}':textfile='${escapeFilterValue(textFile)}'` +
    `:fontsize=${Number(size)}:fontcolor=${color}:borderw=3:bordercolor=black:x=(w-text_w)/2:y=${Y[pos]}`;
  if (start !== undefined || end !== undefined) {
    const s = start ?? 0;
    f += end !== undefined ? `:enable='between(t,${s},${end})'` : `:enable='gte(t,${s})'`;
  }
  return f;
}

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  if (!input || !values.text) throw new Error('Видео жана текст (-t) керек');
  const output = requireOutput(values);
  await assertFile(input);
  const start = values.start !== undefined ? parseTime(values.start) : undefined;
  const end = values.end !== undefined ? parseTime(values.end) : undefined;
  if (start !== undefined && end !== undefined && end <= start) throw new Error('Аягы башынан кийин болушу керек');
  const dir = await mkdtemp(join(tmpdir(), 'montage-'));
  try {
    const textFile = join(dir, 'text.txt');
    await writeFile(textFile, values.text);
    const vf = buildFilter({ textFile, fontFile: findFont(values.font), pos: values.pos, size: values.size, color: values.color, start, end });
    await ffmpeg(['-i', input, '-vf', vf, '-c:v', 'libx264', '-c:a', 'copy', output], { onProgress, signal });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  console.log(`Даяр: ${output}`);
}
