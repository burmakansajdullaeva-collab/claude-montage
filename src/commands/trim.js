import { ffmpeg, assertFile } from '../ffmpeg.js';
import { parseTime, requireOutput } from '../utils.js';

export const help = 'trim <файл> -s <башы> [-e <аягы> | -d <узактык>] -o <чыгуу>   Видеону кесет';
export const options = { start: { type: 'string', short: 's' }, end: { type: 'string', short: 'e' }, duration: { type: 'string', short: 'd' } };

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  if (!input) throw new Error('Кирүү файлын көрсөтүңүз');
  const output = requireOutput(values);
  await assertFile(input);
  const start = parseTime(values.start ?? '0');
  let duration;
  if (values.duration) duration = parseTime(values.duration);
  else if (values.end) {
    duration = parseTime(values.end) - start;
    if (duration <= 0) throw new Error('Аягы башынан кийин болушу керек');
  }
  // -ss кирүүдөн мурун: тез издөө; кайра коддоо так кесүү үчүн
  const args = ['-ss', String(start), '-i', input];
  if (duration) args.push('-t', String(duration));
  await ffmpeg([...args, '-c:v', 'libx264', '-c:a', 'aac', output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
