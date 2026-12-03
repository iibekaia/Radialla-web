import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { FFMPEG_ARGS, startTranscoder } from '../live/transcoder.mjs';

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const available = !spawnSync(ffmpeg, ['-version']).error;

test('listeners get stereo 128 kbps MP3, enough for music', () => {
  const option = (name) => FFMPEG_ARGS[FFMPEG_ARGS.indexOf(name) + 1];
  assert.equal(option('-ac'), '2');
  assert.equal(option('-b:a'), '128k');
  assert.equal(option('-c:a'), 'libmp3lame');
});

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
    // MPEG-1 Layer III header: bitrate index 9 is 128 kbps; channel mode 3 would be mono.
    assert.equal(mp3[2] >> 4, 9);
    assert.notEqual(mp3[3] >> 6, 3);
  },
);
