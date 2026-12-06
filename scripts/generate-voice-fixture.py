"""Transcode an existing original quiet test tone to an Ogg/Opus voice fixture."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('--ffmpeg', required=True)
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
source = root / 'entry/src/main/resources/rawfile/media-demo/music-103.m4a'
target = root / 'entry/src/main/resources/rawfile/media-demo/voice-201.ogg'
subprocess.run([args.ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source),
    '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', '-vbr', 'on',
    '-ac', '1', '-ar', '48000', str(target)], check=True)
catalog = root / 'entry/src/main/ets/core/DemoVoice.ts'
text = catalog.read_text(encoding='utf-8')
text, count = re.subn(r"(fileName: 'voice-201\.ogg', size: )\d+", lambda m: m[1] + str(target.stat().st_size), text)
if count != 1:
    raise RuntimeError('Expected exactly one Ogg fixture catalog entry')
catalog.write_text(text, encoding='utf-8')
manifest = dict(source=str(source.relative_to(root)).replace('\\','/'), sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
    file=str(target.relative_to(root)).replace('\\','/'), bytes=target.stat().st_size, sha256=hashlib.sha256(target.read_bytes()).hexdigest(),
    codec='Opus', container='Ogg', durationSeconds=45, originalSyntheticTone=True, humanSpeech=False,
    scope='Host fixture generation only; HarmonyOS native compatibility requires separate version-bound runtime evidence.')
(root / 'dist/voice-opus-fixture-0.66.0.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
print(json.dumps(manifest, indent=2))
