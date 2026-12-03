import { spawn } from 'node:child_process';

// Browser recordings (WebM/Ogg Opus, Safari MP4 AAC) in; stereo 128 kbps MP3 out, which carries
// music as well as speech, every browser plays, and a listener can join at any frame.
export const FFMPEG_ARGS = [
  ['-hide_banner', '-loglevel', 'error'],
  ['-fflags', '+nobuffer', '-probesize', '32768', '-analyzeduration', '500000'],
  ['-i', 'pipe:0', '-vn', '-ac', '2', '-ar', '44100'],
  ['-c:a', 'libmp3lame', '-b:a', '128k', '-id3v2_version', '0', '-write_xing', '0'],
  ['-flush_packets', '1', '-f', 'mp3', 'pipe:1'],
].flat();

/** `done` resolves with null after a normal stop, or with the error (ENOENT: no ffmpeg). */
export function startTranscoder(command = process.env.FFMPEG_PATH || 'ffmpeg') {
  const child = spawn(command, FFMPEG_ARGS, { stdio: ['pipe', 'pipe', 'ignore'] });
  child.stdin.on('error', () => {});
  const done = new Promise((resolve) => {
    child.once('error', resolve);
    child.once('close', (code, signal) =>
      resolve(code === 0 || signal ? null : new Error(`ffmpeg exited with ${code}`)),
    );
  });
  return { input: child.stdin, output: child.stdout, done, stop: () => child.kill('SIGKILL') };
}
