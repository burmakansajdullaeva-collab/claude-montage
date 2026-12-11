import { parseArgs } from 'node:util';
import * as info from './commands/info.js';
import * as trim from './commands/trim.js';
import * as concat from './commands/concat.js';
import * as audio from './commands/audio.js';
import * as speed from './commands/speed.js';
import * as resize from './commands/resize.js';
import * as extractAudio from './commands/extract-audio.js';
import * as gif from './commands/gif.js';
import * as text from './commands/text.js';
import * as fade from './commands/fade.js';
import * as serve from './commands/serve.js';

export const commands = { info, trim, concat, audio, speed, resize, 'extract-audio': extractAudio, gif, text, fade, serve };

export function usage() {
  return `montage — FFmpeg негизиндеги видео монтаждоо куралы

Колдонуу: montage <буйрук> [параметрлер]

Буйруктар:
${Object.values(commands).map((c) => '  ' + c.help).join('\n')}

Жалпы: -o, --output <файл>   чыгуучу файл;  --help   жардам`;
}

export async function main(argv) {
  const [name, ...rest] = argv;
  if (!name || name === '--help' || name === 'help') return console.log(usage());
  const cmd = commands[name];
  if (!cmd) throw new Error(`Белгисиз буйрук: "${name}"\n\n${usage()}`);
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: { output: { type: 'string', short: 'o' }, help: { type: 'boolean' }, ...cmd.options },
  });
  if (values.help) return console.log('  ' + cmd.help);
  await cmd.run({ positionals, values });
}
