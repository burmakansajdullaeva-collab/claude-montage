import { ffmpeg, assertFile, probe } from '../ffmpeg.js';
import { requireOutput } from '../utils.js';

export const help = 'fade <видео> [--fade-in <сек>] [--fade-out <сек>] [--color black|white] -o <чыгуу>   Басылып чыгуу/өчүү эффектиси (сүрөт жана үн)';
export const options = {
  'fade-in': { type: 'string' },
  'fade-out': { type: 'string' },
  color: { type: 'string' },
};

/** Видео (fade) жана аудио (afade) фильтрлерин түзөт. */
export function buildFadeFilters({ duration, fadeIn = 0, fadeOut = 0, color = 'black', hasAudio = true }) {
  if (!(fadeIn >= 0) || !(fadeOut >= 0)) throw new Error('Fade узактыгы терс болбошу керек');
  if (fadeIn === 0 && fadeOut === 0) throw new Error('--fade-in же --fade-out көрсөтүңүз (0дөн чоң)');
  if (fadeIn + fadeOut > duration) {
    throw new Error(`Fade жалпы узактыгы (${fadeIn + fadeOut} сек) видеодон (${duration.toFixed(1)} сек) ашпашы керек`);
  }
  if (!/^(black|white)$/.test(color)) throw new Error('color: black же white болушу керек');
  const outStart = +(duration - fadeOut).toFixed(3);
  const v = [], a = [];
  if (fadeIn > 0) { v.push(`fade=t=in:st=0:d=${fadeIn}:color=${color}`); a.push(`afade=t=in:st=0:d=${fadeIn}`); }
  if (fadeOut > 0) { v.push(`fade=t=out:st=${outStart}:d=${fadeOut}:color=${color}`); a.push(`afade=t=out:st=${outStart}:d=${fadeOut}`); }
  return { vf: v.join(','), af: hasAudio ? a.join(',') : null };
}

export async function run({ positionals, values, onProgress, signal }) {
  const [input] = positionals;
  if (!input) throw new Error('Видео файлын көрсөтүңүз');
  const output = requireOutput(values);
  await assertFile(input);
  const num = (v, name) => {
    if (v === undefined || v === '') return 0;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`${name} сан болушу керек`);
    return n;
  };
  const { format, streams } = await probe(input);
  if (!streams.some((s) => s.codec_type === 'video')) throw new Error('Видео агымы жок');
  const { vf, af } = buildFadeFilters({
    duration: Number(format.duration),
    fadeIn: num(values['fade-in'], '--fade-in'),
    fadeOut: num(values['fade-out'], '--fade-out'),
    color: values.color,
    hasAudio: streams.some((s) => s.codec_type === 'audio'),
  });
  const args = ['-i', input, '-vf', vf];
  if (af) args.push('-af', af);
  await ffmpeg([...args, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...(af ? ['-c:a', 'aac'] : []), output], { onProgress, signal });
  console.log(`Даяр: ${output}`);
}
