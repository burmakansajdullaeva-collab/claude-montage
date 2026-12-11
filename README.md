# claude-montage

FFmpeg негизиндеги видео монтаждоочу CLI куралы (Node.js, тышкы көз карандылыксыз).

## Талаптар
Node.js ≥ 18 жана FFmpeg. Текшерүү/орнотуу: `bash scripts/setup.sh`

## Колдонуу
```bash
node bin/montage.js info video.mp4
node bin/montage.js trim video.mp4 -s 0:10 -d 5 -o clip.mp4
node bin/montage.js concat a.mp4 b.mp4 -o all.mp4
node bin/montage.js audio video.mp4 -a music.mp3 -o out.mp4 [--mix]
node bin/montage.js speed video.mp4 -f 2 -o fast.mp4
node bin/montage.js resize video.mp4 -w 720 -o small.mp4
node bin/montage.js extract-audio video.mp4 -o sound.mp3
node bin/montage.js gif video.mp4 -s 3 -d 2 -o anim.gif
```

## Түзүм
- `bin/montage.js` — кирүү чекити
- `src/cli.js` — буйруктарды таратуу
- `src/commands/` — ар буйрук өзүнчө модуль
- `src/ffmpeg.js`, `src/utils.js` — FFmpeg чакыруу жана жардамчылар
- `test/` — тесттер (`npm test`)
