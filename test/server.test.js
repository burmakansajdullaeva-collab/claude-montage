import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createMontageServer } from '../src/server.js';

const dir = mkdtempSync(join(tmpdir(), 'montage-srv-'));
let server, base;
const clip = join(dir, 'clip.mp4');
const music = join(dir, 'music.mp3');

before(async () => {
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=320x240:rate=15',
    '-f', 'lavfi', '-i', 'sine=duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', clip]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=6', music]);
  server = await createMontageServer({ workDir: join(dir, 'ws') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

const upload = async (path, name) => {
  const r = await fetch(`${base}/api/upload?name=${encodeURIComponent(name)}`, { method: 'POST', body: readFileSync(path) });
  return { status: r.status, body: await r.json() };
};
const job = async (op, inputs, params = {}) => {
  const r = await fetch(`${base}/api/jobs`, { method: 'POST', body: JSON.stringify({ op, inputs, params }) });
  return { status: r.status, body: await r.json() };
};

let a, b, song;

test('жүктөө: видео', async () => {
  const r = await upload(clip, 'Менин видео.mp4');
  assert.equal(r.status, 201);
  assert.equal(r.body.kind, 'video'); assert.equal(r.body.width, 320); assert.ok(r.body.hasAudio);
  a = r.body.id;
});
test('жүктөө: аудио жана экинчи видео', async () => {
  song = (await upload(music, 'music.mp3')).body;
  assert.equal(song.kind, 'audio');
  b = (await upload(clip, 'second.mp4')).body.id;
});
test('жүктөө: колдоого алынбаган формат / бузулган файл', async () => {
  const r1 = await fetch(`${base}/api/upload?name=a.exe`, { method: 'POST', body: 'x' });
  assert.equal(r1.status, 415);
  const r2 = await fetch(`${base}/api/upload?name=bad.mp4`, { method: 'POST', body: 'бул видео эмес' });
  assert.equal(r2.status, 422);
  const list = await (await fetch(`${base}/api/files`)).json();
  assert.equal(list.length, 3, 'бузулган файл тизмеге кирбеши керек');
});
test('кесүү', async () => {
  const r = await job('trim', [a], { start: '1', end: '3' });
  assert.equal(r.status, 201);
  assert.ok(Math.abs(r.body.duration - 2) < 0.3, `узактык ${r.body.duration}`);
});
test('бириктирүү', async () => {
  const r = await job('concat', [a, b]);
  assert.equal(r.status, 201);
  assert.ok(Math.abs(r.body.duration - 8) < 0.4);
});
test('текст кошуу', async () => {
  const r = await job('text', [a], { text: 'Салам, дүйнө!', pos: 'top', size: 30, start: 0, end: 2 });
  assert.equal(r.status, 201); assert.equal(r.body.width, 320);
});
test('үн кошуу (алмаштыруу жана аралаштыруу)', async () => {
  const r1 = await job('audio', [a, song.id]);
  assert.equal(r1.status, 201); assert.ok(r1.body.hasAudio);
  assert.ok(Math.abs(r1.body.duration - 4) < 0.4, 'видеонун узактыгынан ашпашы керек');
  const r2 = await job('audio', [a, song.id], { mix: true });
  assert.equal(r2.status, 201);
});
test('жумуш чынжыры: кес → текст → MP4 жүктөп алуу', async () => {
  const t = (await job('trim', [a], { start: 0, duration: 2 })).body;
  const x = (await job('text', [t.id], { text: 'Финал' })).body;
  const r = await fetch(`${base}/download/${x.id}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /attachment/);
  assert.equal(r.headers.get('content-type'), 'video/mp4');
  const out = join(dir, 'final.mp4');
  (await import('node:fs')).writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  assert.match(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=format_name', out], { encoding: 'utf8' }), /mp4/);
});
test('Range сурамы (видео ойнотуу үчүн)', async () => {
  const r = await fetch(`${base}/files/${a}`, { headers: { Range: 'bytes=0-99' } });
  assert.equal(r.status, 206); assert.equal((await r.arrayBuffer()).byteLength, 100);
});
test('каталар', async () => {
  assert.equal((await job('trim', ['0000000000000000'])).status, 404);
  assert.equal((await job('жок', [a])).status, 400);
  assert.equal((await job('concat', [a])).status, 400);
  assert.equal((await job('trim', [a], { start: 3, end: 1 })).status, 422);
  assert.equal((await job('text', [a], { text: 'x', pos: 'zzz' })).status, 422);
  assert.equal((await fetch(`${base}/files/../../etc/passwd`)).status, 404);
});
test('өчүрүү', async () => {
  const id = (await upload(clip, 'del.mp4')).body.id;
  assert.equal((await fetch(`${base}/api/files/${id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await fetch(`${base}/files/${id}`)).status, 404);
});

test('бириктирүү: ар башка өлчөм жана үнсүз клип', async () => {
  const odd = join(dir, 'odd.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=200x360:rate=25',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', odd]);
  const silent = (await upload(odd, 'silent.mp4')).body;
  assert.equal(silent.hasAudio, false);
  const r = await job('concat', [a, silent.id]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.width, 320); assert.equal(r.body.height, 240);
  assert.ok(r.body.hasAudio);
  assert.ok(Math.abs(r.body.duration - 6) < 0.4);
});
test('үн: үнсүз видеого --mix', async () => {
  const silent = (await (await fetch(`${base}/api/files`)).json()).find((f) => f.name === 'silent.mp4');
  const r = await job('audio', [silent.id, song.id], { mix: true });
  assert.equal(r.status, 201, JSON.stringify(r.body)); assert.ok(r.body.hasAudio);
});

test('fade (сервер аркылуу)', async () => {
  const r = await job('fade', [a], { fadeIn: 1, fadeOut: 1 });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.ok(Math.abs(r.body.duration - 4) < 0.3);
  assert.equal((await job('fade', [a], { fadeIn: 3, fadeOut: 3 })).status, 422);
  assert.equal((await job('fade', [a], {})).status, 422);
});

test('async жумуш: прогресс 0 → 1 жана натыйжа', async () => {
  // узагыраак клип: прогресс бир нече жолу өзгөрсүн
  const long = join(dir, 'long.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=20:size=640x360:rate=25',
    '-f', 'lavfi', '-i', 'sine=duration=20', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', long]);
  const id = (await upload(long, 'long.mp4')).body.id;
  const r = await fetch(`${base}/api/jobs`, { method: 'POST', body: JSON.stringify({ op: 'text', inputs: [id], params: { text: 'Прогресс' }, async: true }) });
  assert.equal(r.status, 202);
  const j = await r.json();
  assert.equal(j.status, 'running');
  const seen = [];
  let cur;
  for (let i = 0; i < 300; i++) {
    cur = await (await fetch(`${base}/api/jobs/${j.id}`)).json();
    seen.push(cur.progress);
    if (cur.status !== 'running') break;
    await new Promise((res) => setTimeout(res, 100));
  }
  assert.equal(cur.status, 'done', JSON.stringify(cur));
  assert.equal(cur.progress, 1);
  assert.ok(cur.file.id && cur.file.duration > 19);
  assert.ok(seen.every((v, i) => i === 0 || v >= seen[i - 1]), 'прогресс кемибеши керек');
  assert.ok(seen.every((v) => v >= 0 && v <= 1));
  console.log('# прогресс үлгүлөрү:', seen.length, seen.slice(0, 6).map((v) => v.toFixed(2)).join(' '));
});

test('async жумуш: ката жана белгисиз ID', async () => {
  const r = await fetch(`${base}/api/jobs`, { method: 'POST', body: JSON.stringify({ op: 'fade', inputs: [a], params: {}, async: true }) });
  const j = await r.json();
  let cur;
  for (let i = 0; i < 100; i++) { cur = await (await fetch(`${base}/api/jobs/${j.id}`)).json(); if (cur.status !== 'running') break; await new Promise((res) => setTimeout(res, 50)); }
  assert.equal(cur.status, 'error'); assert.match(cur.error, /fade-in/);
  assert.equal((await fetch(`${base}/api/jobs/0000000000000000`)).status, 404);
  const files = await (await fetch(`${base}/api/files`)).json();
  assert.ok(!files.some((f) => f.id === j.id), 'ийгиликсиз жумуштун файлы калбашы керек');
});
