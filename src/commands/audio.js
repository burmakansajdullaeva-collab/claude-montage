import { ffmpeg, assertFile } from '../ffmpeg.js';
import { requireOutput } from '../utils.js';

export const help = 'audio <видео> -a <аудио> -o <чыгуу> [--mix]   Музыка кошот (демейки: алмаштырат, --mix: аралаштырат)';
export const options = { audio: { type: 'string', short: 'a' }, mix: { type: 'boolean' } };

export async function run({ positionals, values }) {
  const [input] = positionals;
  if (!input || !values.audio) throw new Error('Видео жана аудио файлын көрсөтүңүз (-a)');
  const output = requireOutput(values);
  await assertFile(input); await assertFile(values.audio);
  const args = ['-i', input, '-i', values.audio];
  if (values.mix) {
    args.push('-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first[a]', '-map', '0:v', '-map', '[a]');
  } else {
    args.push('-map', '0:v', '-map', '1:a');
  }
  await ffmpeg([...args, '-c:v', 'copy', '-c:a', 'aac', '-shortest', output]);
  console.log(`Даяр: ${output}`);
}
