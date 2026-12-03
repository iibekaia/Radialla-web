import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { StudioApi } from '../studio-api.service';
import { Mixer } from './mixer';

export type LiveState = 'idle' | 'starting' | 'live' | 'error';

const MESSAGES: Record<string, string> = {
  unsupported: 'ეს ბრაუზერი ეთერს ვერ უზრუნველყოფს. სცადე Chrome, Edge, Firefox ან Safari.',
  denied: 'მიკროფონზე წვდომა არ მოგეცი. ნება დართე ბრაუზერის მისამართის ზოლიდან და სცადე ხელახლა.',
  noMicrophone: 'მიკროფონი ვერ მოიძებნა. შეაერთე და სცადე ხელახლა.',
  liveUnavailable: 'ეთერის სერვისი სერვერზე ჯერ არ არის ჩართული.',
  radioNotFound: 'რადიო ვერ მოიძებნა.',
  signInRequired: 'სესია დასრულდა. შედი ხელახლა.',
  slow: 'ინტერნეტი ზედმეტად ნელია ეთერისთვის.',
  ended: 'ეთერი დასრულდა.',
  4401: 'ეთერის ბილეთი არასწორია ან ვადაგასულია. სცადე ხელახლა.',
  4408: 'ხმა აღარ მოდიოდა, ამიტომ ეთერი დასრულდა.',
  4409: 'ეს რადიო უკვე ეთერშია, შესაძლოა სხვა ჩანართში.',
  4410: 'ეთერის მაქსიმალური ხანგრძლივობა (4 საათი) ამოიწურა.',
  4429: 'ეთერის თავისუფალი ადგილი ახლა არ არის. სცადე მოგვიანებით.',
  4503: 'სერვერმა ხმის დამუშავება ვერ შეძლო.',
};
const FALLBACK = 'ეთერთან კავშირი გაწყდა. სცადე ხელახლა.';

function reason(error: unknown) {
  if (typeof error === 'string') return error;
  if (error instanceof DOMException)
    return { NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'noMicrophone' }[
      error.name
    ];
  if (error instanceof HttpErrorResponse) return error.error?.error;
  return undefined;
}

/**
 * One broadcast of the mixer's output, the microphone and any music: Studio asks the API for a
 * ticket, then streams to the separate broadcaster service, which turns it into the MP3 stream
 * listeners hear.
 */
@Injectable()
export class LiveBroadcast implements OnDestroy {
  private readonly api = inject(StudioApi);
  private readonly mixer = inject(Mixer);
  private socket?: WebSocket;
  private attempt = 0;
  readonly level = this.mixer.level;
  readonly state = signal<LiveState>('idle');
  readonly error = signal('');
  readonly listeners = signal(0);
  readonly startedAt = signal<number | null>(null);

  async start(radioId: string) {
    if (this.state() === 'starting' || this.state() === 'live') return;
    const attempt = ++this.attempt;
    this.state.set('starting');
    this.error.set('');
    this.listeners.set(0);
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined' ||
        typeof AudioContext === 'undefined'
      )
        throw 'unsupported';
      // The mixer starts here, within the click: browsers allow sound only after the visitor acts.
      await this.mixer.openMicrophone();
      const { ticket, url } = await this.api.liveTicket(radioId);
      if (attempt === this.attempt) this.connect(url, ticket, attempt);
    } catch (error) {
      if (attempt === this.attempt) this.fail(reason(error));
    }
  }

  private connect(url: string, ticket: string, attempt: number) {
    const socket = (this.socket = new WebSocket(url));
    socket.onopen = () => socket.send(JSON.stringify({ ticket }));
    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      const message = JSON.parse(event.data) as { type: string; count?: number };
      if (message.type === 'listeners') this.listeners.set(message.count ?? 0);
      if (message.type !== 'ready') return;
      this.mixer.record((chunk) => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (socket.bufferedAmount > 1_000_000) this.fail('slow');
        else socket.send(chunk);
      });
      this.state.set('live');
      this.startedAt.set(Date.now());
    };
    socket.onclose = (event) => {
      if (attempt === this.attempt) this.fail(event.code === 1000 ? 'ended' : String(event.code));
    };
  }

  stop() {
    this.release();
    this.state.set('idle');
  }

  private fail(why: string | undefined) {
    this.release();
    this.state.set('error');
    this.error.set((why && MESSAGES[why]) || FALLBACK);
  }

  private release() {
    this.attempt++;
    const socket = this.socket;
    this.socket = undefined;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000);
    this.mixer.stopRecording();
    this.mixer.closeMicrophone();
    this.startedAt.set(null);
    this.listeners.set(0);
  }

  ngOnDestroy() {
    this.release();
  }
}
