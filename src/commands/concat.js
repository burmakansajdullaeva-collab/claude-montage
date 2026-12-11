import { ffmpeg, assertFile, probe } from '../ffmpeg.js';
import { requireOutput } from '../utils.js';

export const help = 'concat <файл1> <файл2> ... -o <чыгуу>   Видеолорду бириктирет (ар башка өлчөм/үнсүз клиптер да болот)';
export const options = {};

/** Бардык клиптерди биринчисинин өлчөмүнө келтирип, үнсүздөргө тынчтык кошуп бириктирет. */
export function buildConcatFilter(infos) {
  const { w, h } = infos[0];
  const parts = infos.map((c, i) => {
    const v = `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`;
    const a = c.hasAudio
      ? `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}]`
      : `anullsrc=r=44100:cl=stereo,atrim=duration=${c.duration}[a${i}]`;
    return `${v};${a}`;
  });
  const joined = infos.map((_, i) => `[v${i}][a${i}]`).join('');
  return `${parts.join(';')};${joined}concat=n=${infos.length}:v=1:a=1[v][a]`;
}

export async function run({ positionals, values, onProgress, signal }) {
  if (positionals.length < 2) throw new Error('Жок дегенде 2 файл керек');
  const output = requireOutput(values);
  const infos = [];
  for (const f of positionals) {
    await assertFile(f);
    const { format, streams } = await probe(f);
    const v = streams.find((s) => s.codec_type === 'video');
    if (!v) throw new Error(`Видео агымы жок: ${f}`);
    infos.push({ w: v.width % 2 ? v.width - 1 : v.width, h: v.height % 2 ? v.height - 1 : v.height,
      hasAudio: streams.some((s) => s.codec_type === 'audio'), duration: Number(format.duration) });
  }
  const inputs = positionals.flatMap((f) => ['-i', f]);
  await ffmpeg([...inputs, '-filter_complex', buildConcatFilter(infos), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-c:a', 'aac', output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
