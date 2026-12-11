# claude-montage

FFmpeg негизиндеги видео монтаждоочу CLI куралы (Node.js, тышкы көз карандылыксыз).

## Талаптар
Node.js ≥ 18 жана FFmpeg. Текшерүү/орнотуу: `bash scripts/setup.sh`

## Веб интерфейс
```bash
node bin/montage.js serve            # http://127.0.0.1:3000
node bin/montage.js serve --port 8080 --dir mywork
```
Браузерде: видеону жүктөө (сүйрөп таштоо) → кесүү → бириктирүү → текст кошуу → fade → үн кошуу → **MP4 жүктөп алуу**.
Жүктөө жана иштетүү учурунда прогресс-бар (пайыз менен) жана **✕ Токтотуу** баскычы көрүнөт: иштеп жаткан FFmpeg токтотулат, жарым-жартылай файл өчүрүлөт, китепкана өзгөрбөйт. Ctrl+C менен серверди токтотсоңуз, иштеп жаткан жумуштар да токтотулат. Ар операция жаңы клип катары китепканага кошулат, баштапкы файл сакталат. Сервер `127.0.0.1`'де гана угат; файлдар `workspace/` папкасында турат.

## CLI колдонуу
```bash
node bin/montage.js info video.mp4
node bin/montage.js trim video.mp4 -s 0:10 -d 5 -o clip.mp4
node bin/montage.js concat a.mp4 b.mp4 -o all.mp4
node bin/montage.js audio video.mp4 -a music.mp3 -o out.mp4 [--mix]
node bin/montage.js speed video.mp4 -f 2 -o fast.mp4
node bin/montage.js resize video.mp4 -w 720 -o small.mp4
node bin/montage.js extract-audio video.mp4 -o sound.mp3
node bin/montage.js gif video.mp4 -s 3 -d 2 -o anim.gif
node bin/montage.js fade video.mp4 --fade-in 1 --fade-out 2 --color black -o faded.mp4
node bin/montage.js text video.mp4 -t "Салам!" --pos center --size 56 -s 1 -e 4 -o titled.mp4
```

## Түзүм
- `bin/montage.js` — кирүү чекити
- `src/cli.js` — буйруктарды таратуу
- `src/commands/` — ар буйрук өзүнчө модуль
- `src/server.js`, `public/index.html` — веб интерфейс (REST API + бир беттик UI). Узак иштер үчүн `POST /api/jobs` ичинде `"async": true` берип, `GET /api/jobs/:id` менен прогрессти (0..1) окуңуз, `POST /api/jobs/:id/cancel` менен жумушту токтотуңуз (`status: "cancelled"`)
- `src/ffmpeg.js`, `src/utils.js` — FFmpeg чакыруу жана жардамчылар
- `test/` — тесттер (`npm test`)
