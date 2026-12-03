import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { startTranscoder } from '../live/transcoder.mjs';

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const available = !spawnSync(ffmpeg, ['-version']).error;

test('a missing ffmpeg is reported instead of crashing', async () => {
  const transcoder = startTranscoder('radialla-missing-ffmpeg');
  const error = await transcoder.done;
  assert.equal(error.code, 'ENOENT');
});

test(
  'browser Opus/WebM becomes MP3 frames',
  { skip: !available && 'ffmpeg is not installed' },
  async () => {
    // One second of tone, encoded the way Chrome's MediaRecorder sends microphone audio.
    const source = spawn(ffmpeg, [
      ...['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=duration=1'],
      ...['-c:a', 'libopus', '-f', 'webm', 'pipe:1'],
    ]);
    const transcoder = startTranscoder();
    source.stdout.pipe(transcoder.input);
    const chunks = [];
    transcoder.output.on('data', (chunk) => chunks.push(chunk));
    assert.equal(await transcoder.done, null);
    const mp3 = Buffer.concat(chunks);
    assert.ok(mp3.length > 4000, `only ${mp3.length} bytes`);
    // An MPEG audio frame starts with 11 set sync bits.
    assert.equal(mp3[0], 0xff);
    assert.equal(mp3[1] & 0xe0, 0xe0);
  },
);
