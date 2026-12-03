import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

/** Copies input to output unchanged, standing in for ffmpeg. */
export function fakeTranscoder() {
  const input = new PassThrough();
  const output = new PassThrough();
  let finish;
  const done = new Promise((resolve) => (finish = resolve));
  input.on('data', (chunk) => output.write(chunk));
  return { input, output, done, stop: () => finish(null), fail: (error) => finish(error) };
}

export class FakeResponse extends EventEmitter {
  chunks = [];
  ended = false;
  destroyed = false;
  writableLength = 0;
  writeHead(status, headers) {
    this.status = status;
    this.headers = headers;
  }
  write(chunk) {
    this.chunks.push(Buffer.from(chunk));
  }
  end() {
    this.ended = true;
    this.emit('close');
  }
  destroy() {
    this.destroyed = true;
    this.emit('close');
  }
  text() {
    return Buffer.concat(this.chunks).toString();
  }
}

export const tick = () => new Promise((resolve) => setImmediate(resolve));
