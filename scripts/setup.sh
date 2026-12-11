#!/usr/bin/env bash
# Чөйрөнү текшерет: Node.js, npm, FFmpeg. FFmpeg жок болсо орнотууга аракет кылат.
set -e
check() { command -v "$1" >/dev/null 2>&1 && echo "✔ $1: $($1 --version 2>&1 | head -1)" || return 1; }
check node || { echo "✘ Node.js жок"; exit 1; }
check npm  || { echo "✘ npm жок"; exit 1; }
if ! check ffmpeg; then
  echo "FFmpeg жок, орнотулууда..."
  if command -v apt-get >/dev/null; then apt-get update -qq && apt-get install -y ffmpeg
  elif command -v brew >/dev/null; then brew install ffmpeg
  else echo "FFmpeg'ди кол менен орнотуңуз: https://ffmpeg.org"; exit 1; fi
fi
check ffprobe
echo "Даяр."
