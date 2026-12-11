import { ffmpeg, assertFile } from '../ffmpeg.js';
import { requireOutput } from '../utils.js';

export const help = 'extract-audio <видео> -o <аудио.mp3>   Аудиону бөлүп алат';
export const options = {};

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  if (!input) throw new Error('Видео файлын көрсөтүңүз');
  const output = requireOutput(values);
  await assertFile(input);
  await ffmpeg(['-i', input, '-vn', output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
