import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const bin = new URL('../bin/montage.js', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'montage-test-'));
const src = join(dir, 'src.mp4');
const m = (...a) => execFileSync('node', [bin, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

after(() => rmSync(dir, { recursive: true, force: true }));

before(() => {
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=320x240:rate=15',
    '-f', 'lavfi', '-i', 'sine=duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', src]);
});

test('info', () => assert.match(m('info', src), /320x240/));
test('trim', () => { const o = join(dir, 't.mp4'); m('trim', src, '-s', '1', '-d', '1', '-o', o); assert.match(m('info', o), /Узактыгы:\s+1\./); });
test('concat', () => { const o = join(dir, 'c.mp4'); m('concat', src, src, '-o', o); assert.match(m('info', o), /Узактыгы:\s+6\./); });
test('speed', () => { const o = join(dir, 's.mp4'); m('speed', src, '-f', '2', '-o', o); assert.match(m('info', o), /Узактыгы:\s+1\./); });
test('resize', () => { const o = join(dir, 'r.mp4'); m('resize', src, '-w', '160', '-o', o); assert.match(m('info', o), /160x120/); });
test('extract-audio', () => { const o = join(dir, 'a.mp3'); m('extract-audio', src, '-o', o); assert.ok(existsSync(o)); });
test('audio', () => { const o = join(dir, 'av.mp4'); const a = join(dir, 'a.mp3'); m('extract-audio', src, '-o', a); m('audio', src, '-a', a, '-o', o, '--mix'); assert.ok(existsSync(o)); });
test('gif', () => { const o = join(dir, 'g.gif'); m('gif', src, '-d', '1', '-w', '160', '-o', o); assert.ok(existsSync(o)); });
test('белгисиз буйрук', () => assert.throws(() => m('foo')));

test('text (кыргызча тамгалар жана атайын символдор)', () => {
  const o = join(dir, 'tx.mp4');
  m('text', src, '-t', "Салам, Кыргызстан! it's: 100%", '--pos', 'center', '-s', '0', '-e', '2', '-o', o);
  assert.match(m('info', o), /320x240/);
});
test('text: туура эмес pos', () => assert.throws(() => m('text', src, '-t', 'x', '--pos', 'zzz', '-o', join(dir, 'x.mp4'))));

import { buildFadeFilters } from '../src/commands/fade.js';

test('fade: фильтр түзүү', () => {
  const f = buildFadeFilters({ duration: 10, fadeIn: 1, fadeOut: 2 });
  assert.equal(f.vf, 'fade=t=in:st=0:d=1:color=black,fade=t=out:st=8:d=2:color=black');
  assert.equal(f.af, 'afade=t=in:st=0:d=1,afade=t=out:st=8:d=2');
  assert.equal(buildFadeFilters({ duration: 10, fadeIn: 1, hasAudio: false }).af, null);
  assert.throws(() => buildFadeFilters({ duration: 3, fadeIn: 2, fadeOut: 2 }), /ашпашы/);
  assert.throws(() => buildFadeFilters({ duration: 3 }), /көрсөтүңүз/);
  assert.throws(() => buildFadeFilters({ duration: 3, fadeIn: 1, color: 'red' }), /color/);
});

test('fade: чыныгы эффект (биринчи кадр кара, орто кадр жарык)', () => {
  const o = join(dir, 'f.mp4');
  m('fade', src, '--fade-in', '1', '--fade-out', '1', '-o', o);
  assert.match(m('info', o), /Узактыгы:\s+3\./);
  const lum = (t) => Number(execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', o, '-frames:v', '1',
    '-vf', 'scale=1:1,format=gray', '-f', 'rawvideo', '-'], { encoding: 'buffer' })[0]);
  assert.ok(lum(0) < 15, `старт кадры караңгы болушу керек (${lum(0)})`);
  assert.ok(lum(1.5) > lum(0) + 40, 'ортодо кадр жарык болушу керек');
});
test('fade: ката учурлары', () => {
  assert.throws(() => m('fade', src, '-o', join(dir, 'x.mp4')));
  assert.throws(() => m('fade', src, '--fade-in', '9', '-o', join(dir, 'x.mp4')));
});
