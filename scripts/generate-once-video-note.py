"""Crop the repository's original silent test video into a square video-note fixture."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('--ffmpeg', required=True)
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
folder = root / 'entry/src/main/resources/rawfile/media-demo'
output = folder / 'once-video-note.mp4'
subprocess.run([args.ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(folder / 'video.mp4'),
                '-vf', 'crop=270:270', '-an', '-c:v', 'libx264', '-profile:v', 'baseline', '-pix_fmt', 'yuv420p',
                '-crf', '23', '-movflags', '+faststart', str(output)], check=True)
# Decode the generated fixture locally. This is FFmpeg evidence, not HarmonyOS AVPlayer evidence.
subprocess.run([args.ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-i', str(output), '-f', 'null', '-'], check=True)
data = output.read_bytes()
record = {'rawfile': 'media-demo/once-video-note.mp4', 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
          'width': 270, 'height': 270, 'duration': 8, 'audio': False, 'originalSynthetic': True, 'harmonyPlayerValidated': False}
(root / 'dist/once-video-note-fixture.json').write_text(json.dumps(record, indent=2) + '\n', encoding='utf-8')
print(json.dumps(record, indent=2))
