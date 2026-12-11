import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ffmpeg, assertFile } from '../ffmpeg.js';
import { requireOutput } from '../utils.js';

export const help = 'concat <файл1> <файл2> ... -o <чыгуу>   Видеолорду бириктирет';
export const options = {};

export async function run({ positionals, values }) {
  if (positionals.length < 2) throw new Error('Жок дегенде 2 файл керек');
  const output = requireOutput(values);
  for (const f of positionals) await assertFile(f);
  const dir = await mkdtemp(join(tmpdir(), 'montage-'));
  try {
    const list = join(dir, 'list.txt');
    const body = positionals.map((f) => `file '${resolve(f).replace(/'/g, `'\\''`)}'`).join('\n');
    await writeFile(list, body);
    // Ар башка параметрлүү клиптер үчүн кайра коддойбуз
    await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c:v', 'libx264', '-c:a', 'aac', output]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  console.log(`Даяр: ${output}`);
}
