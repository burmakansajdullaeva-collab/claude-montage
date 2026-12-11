import http from 'node:http';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { extname, join, basename } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { probe, abortError } from './ffmpeg.js';
import * as trim from './commands/trim.js';
import * as concat from './commands/concat.js';
import * as text from './commands/text.js';
import * as audio from './commands/audio.js';
import * as fade from './commands/fade.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg']);
const MIME = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.webm': 'video/webm',
  '.avi': 'video/x-msvideo', '.m4v': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.aac': 'audio/aac', '.ogg': 'audio/ogg' };
const MAX_UPLOAD = 4 * 1024 ** 3;
const MAX_JSON = 1024 * 1024;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_JSON) throw new HttpError(413, 'Өтүнүч өтө чоң');
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); }
  catch { throw new HttpError(400, 'JSON туура эмес'); }
}

/** workDir ичинде файлдарды сактаган HTTP сервер түзөт. */
export async function createMontageServer({ workDir }) {
  await mkdir(workDir, { recursive: true });
  const metaPath = join(workDir, 'meta.json');
  let files = {};
  try { files = JSON.parse(await readFile(metaPath, 'utf8')); } catch { /* жаңы жумуш папкасы */ }
  const save = () => writeFile(metaPath, JSON.stringify(files));
  const pathOf = (f) => join(workDir, f.stored);

  async function describe(id, name, stored, origin) {
    const full = join(workDir, stored);
    const { format, streams } = await probe(full);
    const v = streams.find((s) => s.codec_type === 'video');
    const meta = {
      id, name, stored, origin,
      kind: v ? 'video' : 'audio',
      duration: Number(format.duration) || 0,
      width: v?.width, height: v?.height,
      hasAudio: streams.some((s) => s.codec_type === 'audio'),
      size: (await stat(full)).size,
      createdAt: Date.now(),
    };
    files[id] = meta; await save();
    return meta;
  }

  const getFile = (id) => {
    const f = files[id];
    if (!f) throw new HttpError(404, `Файл табылган жок: ${id}`);
    return f;
  };

  // Бир эле убакта бир гана FFmpeg иши иштесин
  let queue = Promise.resolve();
  const enqueue = (fn, signal) => {
    const p = queue.then(() => { if (signal?.aborted) throw abortError(); return fn(); });
    queue = p.catch(() => {});
    return p;
  };

  const str = (v) => (v === undefined || v === null || v === '' ? undefined : String(v));
  const dur = (f) => f.duration || 0;

  // run: FFmpeg иши; total: чыгуучу видеонун күтүлгөн узактыгы (прогресс үчүн)
  const OPS = {
    trim: { min: 1,
      total: ([f], p) => {
        const start = Number(p.start) || 0;
        const t = p.duration ? Number(p.duration) : (p.end ? Number(p.end) - start : dur(f) - start);
        return t > 0 ? t : dur(f);
      },
      run: (ins, p, out, onProgress, signal) => trim.run({ positionals: [ins[0]], onProgress, signal, values: { output: out, start: str(p.start), end: str(p.end), duration: str(p.duration) } }) },
    concat: { min: 2,
      total: (fs) => fs.reduce((a, f) => a + dur(f), 0),
      run: (ins, p, out, onProgress, signal) => concat.run({ positionals: ins, onProgress, signal, values: { output: out } }) },
    text: { min: 1,
      total: ([f]) => dur(f),
      run: (ins, p, out, onProgress, signal) => text.run({ positionals: [ins[0]], onProgress, signal, values: { output: out, text: p.text, pos: p.pos, size: str(p.size), color: p.color, start: str(p.start), end: str(p.end) } }) },
    audio: { min: 2,
      total: ([f, a]) => Math.min(dur(f), dur(a)) || dur(f),
      run: (ins, p, out, onProgress, signal) => audio.run({ positionals: [ins[0]], onProgress, signal, values: { output: out, audio: ins[1], mix: !!p.mix } }) },
    fade: { min: 1,
      total: ([f]) => dur(f),
      run: (ins, p, out, onProgress, signal) => fade.run({ positionals: [ins[0]], onProgress, signal, values: { output: out, 'fade-in': str(p.fadeIn), 'fade-out': str(p.fadeOut), color: p.color } }) },
  };

  // Жумуштар: { id, op, status: running|done|error, progress: 0..1, file?, error? }
  const jobs = new Map();

  /** Жумушту текшерип, иштетүүнү баштайт. Текшерүү каталары дароо ыргытылат. */
  function startJob(body) {
    const op = OPS[body.op];
    if (!op) throw new HttpError(400, `Белгисиз операция: ${body.op}`);
    const ids = Array.isArray(body.inputs) ? body.inputs : [];
    if (ids.length < op.min) throw new HttpError(400, `"${body.op}" үчүн жок дегенде ${op.min} файл керек`);
    const metas = ids.map(getFile);
    const inputs = metas.map(pathOf);
    const params = body.params ?? {};
    const total = op.total(metas, params) || 1;
    const id = randomBytes(8).toString('hex');
    const stored = `${id}.mp4`;
    const job = { id, op: body.op, status: 'running', progress: 0, controller: new AbortController() };
    jobs.set(id, job);
    if (jobs.size > 200) jobs.delete(jobs.keys().next().value);
    const { signal } = job.controller;
    job.done = (async () => {
      try {
        // Кезекте турган жумуш токтотулса, алдындагы жумуш бүтүшүн күтпөстөн дароо токтойт
        const cancelledInQueue = new Promise((_, reject) =>
          signal.addEventListener('abort', () => { if (!job.started) reject(abortError()); }, { once: true }));
        await Promise.race([enqueue(() => {
          job.started = true;
          return op.run(inputs, params, join(workDir, stored), (sec) => {
            job.progress = Math.max(job.progress, Math.min(0.99, sec / total));
          }, signal);
        }, signal), cancelledInQueue]);
        if (signal.aborted) throw abortError(); // FFmpeg аяктап калган, бирок токтотуу буйругу кечирээк келген
        const base = metas[0].name.replace(/\.[^.]+$/, '');
        job.file = await describe(id, `${base}_${body.op}.mp4`, stored, body.op);
        job.progress = 1; job.status = 'done';
      } catch (e) {
        await rm(join(workDir, stored), { force: true }); // жарым-жартылай файлды өчүрөбүз
        if (e.name === 'AbortError' || signal.aborted) { job.status = 'cancelled'; job.error = 'Жумуш токтотулду'; }
        else { job.status = 'error'; job.error = e.message; }
      }
    })();
    return job;
  }
  const publicJob = ({ id, op, status, progress, file, error }) => ({ id, op, status, progress, file, error });

  async function runJob(body) {
    const job = startJob(body);
    if (body.async) return { status: 202, body: publicJob(job) };
    await job.done;
    if (job.status === 'cancelled') throw new HttpError(409, job.error);
    if (job.status === 'error') throw new HttpError(422, job.error);
    return { status: 201, body: job.file };
  }

  async function upload(req, url) {
    const name = basename(url.searchParams.get('name') || 'video.mp4');
    const ext = extname(name).toLowerCase();
    if (!VIDEO_EXT.has(ext) && !AUDIO_EXT.has(ext)) throw new HttpError(415, `Колдоого алынбаган формат: ${ext || '(жок)'}`);
    const id = randomBytes(8).toString('hex');
    const stored = id + ext;
    let size = 0;
    const limit = new Transform({ transform(chunk, _e, cb) {
      size += chunk.length;
      cb(size > MAX_UPLOAD ? new HttpError(413, 'Файл өтө чоң') : null, chunk);
    } });
    try {
      await pipeline(req, limit, createWriteStream(join(workDir, stored)));
      return await describe(id, name, stored, 'upload');
    } catch (e) {
      await rm(join(workDir, stored), { force: true });
      if (e instanceof HttpError) throw e;
      throw new HttpError(422, 'Файл окулган жок же видео/аудио эмес');
    }
  }

  async function serveFile(req, res, f, { download } = {}) {
    const full = pathOf(f);
    const { size } = await stat(full);
    const headers = { 'Content-Type': MIME[extname(f.stored)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    if (download) headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : size - 1;
      end = Math.min(end, size - 1);
      if (start > end || start < 0) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      return createReadStream(full, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': size });
    createReadStream(full).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      let m;
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(await readFile(PUBLIC + 'index.html'));
      }
      if (req.method === 'GET' && p === '/api/files') return json(res, 200, Object.values(files).sort((a, b) => a.createdAt - b.createdAt));
      if (req.method === 'POST' && p === '/api/upload') return json(res, 201, await upload(req, url));
      if (req.method === 'POST' && p === '/api/jobs') { const r = await runJob(await readJson(req)); return json(res, r.status, r.body); }
      if ((m = /^\/api\/jobs\/([0-9a-f]{16})\/cancel$/.exec(p)) && req.method === 'POST') {
        const job = jobs.get(m[1]);
        if (!job) throw new HttpError(404, 'Жумуш табылган жок');
        if (job.status !== 'running') throw new HttpError(409, `Жумуш буга чейин аяктаган (${job.status})`);
        job.controller.abort();
        await job.done; // процесс чындап токтоп, файл тазаланганча күтөбүз
        return json(res, 200, publicJob(job));
      }
      if ((m = /^\/api\/jobs\/([0-9a-f]{16})$/.exec(p)) && req.method === 'GET') {
        const job = jobs.get(m[1]);
        if (!job) throw new HttpError(404, 'Жумуш табылган жок');
        return json(res, 200, publicJob(job));
      }
      if ((m = /^\/files\/([0-9a-f]{16})$/.exec(p)) && req.method === 'GET') return serveFile(req, res, getFile(m[1]));
      if ((m = /^\/download\/([0-9a-f]{16})$/.exec(p)) && req.method === 'GET') return serveFile(req, res, getFile(m[1]), { download: true });
      if ((m = /^\/api\/files\/([0-9a-f]{16})$/.exec(p)) && req.method === 'DELETE') {
        const f = getFile(m[1]); delete files[m[1]];
        await rm(pathOf(f), { force: true }); await save();
        return json(res, 200, { ok: true });
      }
      throw new HttpError(404, 'Табылган жок');
    } catch (e) {
      if (res.headersSent) return res.destroy();
      json(res, e.status || 500, { error: e.message });
    }
  });
  /** Бардык иштеп жаткан жана кезектеги жумуштарды токтотот (сервер өчкөндө чакырылат). */
  server.cancelAll = async () => {
    const running = [...jobs.values()].filter((j) => j.status === 'running');
    running.forEach((j) => j.controller.abort());
    await Promise.all(running.map((j) => j.done));
    return running.length;
  };
  server.on('close', () => { server.cancelAll(); });
  return server;
}
