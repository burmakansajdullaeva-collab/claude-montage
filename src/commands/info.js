import { probe, assertFile } from '../ffmpeg.js';

export const help = 'info <файл>                       Видео жөнүндө маалымат көрсөтөт';
export const options = {};

export async function run({ positionals }) {
  const [file] = positionals;
  if (!file) throw new Error('Файлды көрсөтүңүз: montage info <файл>');
  await assertFile(file);
  const { format, streams } = await probe(file);
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');
  console.log(`Файл:       ${file}`);
  console.log(`Узактыгы:   ${Number(format.duration).toFixed(2)} сек`);
  console.log(`Өлчөмү:     ${(format.size / 1048576).toFixed(2)} МБ`);
  if (v) console.log(`Видео:      ${v.codec_name} ${v.width}x${v.height} @ ${v.r_frame_rate}`);
  if (a) console.log(`Аудио:      ${a.codec_name} ${a.sample_rate} Гц, ${a.channels} канал`);
}
