import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudioApi } from '../studio-api.service';
import { LiveBroadcast } from './live-broadcast.service';
import { Microphone, recorderType } from './microphone';

class FakeSocket {
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static latest: FakeSocket | undefined;
  readyState = 0;
  bufferedAmount = 0;
  sent: unknown[] = [];
  closedWith?: number;
  onopen?: () => void;
  onmessage?: (event: { data: unknown }) => void;
  onclose?: (event: { code: number }) => void;
  constructor(readonly url: string) {
    FakeSocket.latest = this;
  }
  send(data: unknown) {
    this.sent.push(data);
  }
  close(code: number) {
    this.readyState = 3;
    this.closedWith = code;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

const radio = 'radialla-01234567-89ab-cdef-0123-456789abcdef';
function setup() {
  let deliver: (chunk: Blob) => void = () => {};
  const microphone = {
    level: signal(0),
    open: vi.fn().mockResolvedValue(undefined),
    record: vi.fn((onChunk: (chunk: Blob) => void) => (deliver = onChunk)),
    close: vi.fn(),
  };
  const api = {
    liveTicket: vi.fn().mockResolvedValue({ ticket: 'signed', url: 'wss://live.example/ingest' }),
  };
  TestBed.configureTestingModule({
    providers: [
      LiveBroadcast,
      { provide: Microphone, useValue: microphone },
      { provide: StudioApi, useValue: api },
    ],
  });
  return { live: TestBed.inject(LiveBroadcast), microphone, api, chunk: (b: Blob) => deliver(b) };
}
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  FakeSocket.latest = undefined;
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('MediaRecorder', class {});
  vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn() } });
});
afterEach(() => vi.unstubAllGlobals());

describe('live broadcast', () => {
  it('goes live with a ticket, streams microphone chunks and stops cleanly', async () => {
    const { live, microphone, api, chunk } = setup();
    void live.start(radio);
    expect(live.state()).toBe('starting');
    await settle();
    expect(api.liveTicket).toHaveBeenCalledWith(radio);
    const socket = FakeSocket.latest!;
    expect(socket.url).toBe('wss://live.example/ingest');
    socket.open();
    expect(socket.sent).toEqual([JSON.stringify({ ticket: 'signed' })]);
    socket.receive({ type: 'ready' });
    expect(live.state()).toBe('live');
    expect(live.startedAt()).not.toBeNull();
    const audio = new Blob(['opus']);
    chunk(audio);
    expect(socket.sent.at(-1)).toBe(audio);
    socket.receive({ type: 'listeners', count: 3 });
    expect(live.listeners()).toBe(3);
    live.stop();
    expect(socket.closedWith).toBe(1000);
    expect(microphone.close).toHaveBeenCalled();
    expect(live.state()).toBe('idle');
    expect(live.listeners()).toBe(0);
  });

  it('explains why going live failed', async () => {
    const { live, microphone, api } = setup();
    microphone.open.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
    await live.start(radio);
    expect(live.state()).toBe('error');
    expect(live.error()).toContain('მიკროფონზე წვდომა');
    api.liveTicket.mockRejectedValueOnce(
      new HttpErrorResponse({ status: 503, error: { error: 'liveUnavailable' } }),
    );
    await live.start(radio);
    expect(live.error()).toContain('ჯერ არ არის ჩართული');
    await live.start(radio);
    FakeSocket.latest!.drop(4409);
    expect(live.error()).toContain('უკვე ეთერშია');
    expect(microphone.close).toHaveBeenCalledTimes(3);
  });

  it('needs a browser that can record audio', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    const { live, microphone } = setup();
    await live.start(radio);
    expect(live.error()).toContain('ბრაუზერი');
    expect(microphone.open).not.toHaveBeenCalled();
  });

  it('a broadcast stopped while connecting never opens the socket', async () => {
    const { live } = setup();
    const starting = live.start(radio);
    live.stop();
    await starting;
    expect(FakeSocket.latest).toBeUndefined();
    expect(live.state()).toBe('idle');
  });
});

describe('recorder type', () => {
  it('prefers Opus and falls back to Safari MP4', () => {
    expect(recorderType(() => true)).toBe('audio/webm;codecs=opus');
    expect(recorderType((type) => type === 'audio/mp4')).toBe('audio/mp4');
    expect(recorderType(() => false)).toBe('');
  });
});
