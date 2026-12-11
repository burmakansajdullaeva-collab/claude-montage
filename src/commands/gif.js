import { ffmpeg, assertFile } from '../ffmpeg.js';
import { parseTime, requireOutput } from '../utils.js';

export const help = 'gif <видео> -o <чыгуу.gif> [-s <башы>] [-d <узактык>] [-w <туурасы>]   GIF жасайт';
export const options = { start: { type: 'string', short: 's' }, duration: { type: 'string', short: 'd' }, width: { type: 'string', short: 'w' } };

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  if (!input) throw new Error('Видео файлын көрсөтүңүз');
  const output = requireOutput(values);
  await assertFile(input);
  const width = Number(values.width ?? 480);
  const args = ['-ss', String(parseTime(values.start ?? '0'))];
  if (values.duration) args.push('-t', String(parseTime(values.duration)));
  const vf = `fps=12,scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`;
  await ffmpeg([...args, '-i', input, '-filter_complex', vf, '-loop', '0', output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
