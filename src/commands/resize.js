import { ffmpeg, assertFile } from '../ffmpeg.js';
import { requireOutput } from '../utils.js';

export const help = 'resize <файл> -w <туурасы> [-h <бийиктик>] -o <чыгуу>   Өлчөмүн өзгөртөт';
export const options = { width: { type: 'string', short: 'w' }, height: { type: 'string', short: 'h' } };

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  if (!input || !values.width) throw new Error('Файл жана туурасы (-w) керек');
  const output = requireOutput(values);
  await assertFile(input);
  const w = Number(values.width), h = values.height ? Number(values.height) : -2; // -2: катышты сактайт, жуп сан
  if (!(w > 0)) throw new Error('Туурасы оң сан болушу керек');
  await ffmpeg(['-i', input, '-vf', `scale=${w}:${h}`, '-c:a', 'copy', output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
