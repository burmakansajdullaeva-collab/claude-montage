import { ffmpeg, assertFile, probe } from '../ffmpeg.js';
import { atempoChain, requireOutput } from '../utils.js';

export const help = 'speed <файл> -f <коэффициент> -o <чыгуу>   Ылдамдыкты өзгөртөт (2 = 2x ылдам, 0.5 = жай)';
export const options = { factor: { type: 'string', short: 'f' } };

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  const factor = Number(values.factor);
  if (!input || !(factor > 0)) throw new Error('Файл жана оң коэффициент (-f) көрсөтүңүз');
  const output = requireOutput(values);
  await assertFile(input);
  const hasAudio = (await probe(input)).streams.some((s) => s.codec_type === 'audio');
  const v = `[0:v]setpts=PTS/${factor}[v]`;
  const args = ['-i', input];
  if (hasAudio) args.push('-filter_complex', `${v};[0:a]${atempoChain(factor)}[a]`, '-map', '[v]', '-map', '[a]');
  else args.push('-filter_complex', v, '-map', '[v]');
  await ffmpeg([...args, output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
