import { TestBed } from '@angular/core/testing';
import { Mixer, recorderType } from './mixer';
import { DUCKED_GAIN, volumeGain } from './mixing';

/** Just enough of Web Audio to follow the desk's wiring and gains. */
class FakeNode {
  connected: FakeNode[] = [];
  /** The RMS amplitude an analyser reads. */
  rms = 0;
  fftSize = 2048;
  readonly stream = { id: 'mix' };
  readonly gain = { value: 1, setTargetAtTime: (value: number) => (this.gain.value = value) };
  readonly threshold = { value: 0 };
  readonly knee = { value: 0 };
  readonly ratio = { value: 0 };
  readonly attack = { value: 0 };
  readonly release = { value: 0 };
  connect(node: FakeNode) {
    this.connected.push(node);
    return node;
  }
  disconnect() {
    this.connected = [];
  }
  getFloatTimeDomainData(samples: Float32Array) {
    samples.fill(this.rms);
  }
}

class FakeContext {
  static latest: FakeContext;
  currentTime = 0;
  readonly destination = new FakeNode();
  micSource?: FakeNode;
  musicSource?: FakeNode;
  output?: FakeNode;
  readonly resume = vi.fn().mockResolvedValue(undefined);
  readonly close = vi.fn().mockResolvedValue(undefined);
  constructor() {
    FakeContext.latest = this;
  }
  createGain = () => new FakeNode();
  createAnalyser = () => new FakeNode();
  createDynamicsCompressor = () => new FakeNode();
  createMediaStreamDestination = () => (this.output = new FakeNode());
  createMediaStreamSource = () => (this.micSource = new FakeNode());
  createMediaElementSource = () => (this.musicSource = new FakeNode());
}

class FakeRecorder {
  static latest: FakeRecorder;
  static isTypeSupported = (type: string) => type === 'audio/ogg;codecs=opus';
  state = 'inactive';
  ondataavailable?: (event: { data: Blob }) => void;
  constructor(
    readonly stream: unknown,
    readonly options: MediaRecorderOptions,
  ) {
    FakeRecorder.latest = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
  }
}

const track = { stop: vi.fn() };
beforeEach(() => {
  vi.useFakeTimers();
  track.stop.mockClear();
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('navigator', {
    ...navigator,
    mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) },
  });
});
afterEach(() => {
  TestBed.resetTestingModule();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('mixer', () => {
  it('mixes voice and music, and lowers the music while the host speaks', async () => {
    TestBed.configureTestingModule({ providers: [Mixer] });
    const mixer = TestBed.inject(Mixer);
    mixer.attachMusic(document.createElement('audio'));
    await mixer.openMicrophone();
    const context = FakeContext.latest;
    const [micMeter, micGain] = context.micSource!.connected;
    const musicGain = context.musicSource!.connected[0];
    const duck = musicGain.connected[0];
    expect(musicGain.gain.value).toBe(volumeGain(70));
    expect(micGain.gain.value).toBe(1);
    // The owner hears the music, but not their own voice.
    const [bus, monitor] = duck.connected;
    expect(monitor.connected).toEqual([context.destination]);
    expect(micGain.connected).toEqual([bus]);

    micMeter.rms = 0.1;
    vi.advanceTimersByTime(50);
    expect(mixer.micLevel()).toBeGreaterThan(0.5);
    expect(mixer.ducked()).toBe(true);
    expect(duck.gain.value).toBe(DUCKED_GAIN);
    micMeter.rms = 0;
    context.currentTime = 0.4;
    vi.advanceTimersByTime(50);
    expect(mixer.ducked()).toBe(true);
    context.currentTime = 1;
    vi.advanceTimersByTime(50);
    expect(mixer.ducked()).toBe(false);
    expect(duck.gain.value).toBe(1);

    mixer.toggleMic();
    expect(micGain.gain.value).toBe(0);
    micMeter.rms = 0.1;
    vi.advanceTimersByTime(50);
    expect(mixer.ducked()).toBe(false);
    mixer.setMusicVolume(50);
    expect(musicGain.gain.value).toBe(0.25);
  });

  it('mutes the music for the owner only, leaving the broadcast as it is', () => {
    TestBed.configureTestingModule({ providers: [Mixer] });
    const mixer = TestBed.inject(Mixer);
    mixer.attachMusic(document.createElement('audio'));
    const context = FakeContext.latest;
    const musicGain = context.musicSource!.connected[0];
    const [bus, monitor] = musicGain.connected[0].connected;
    expect(monitor.gain.value).toBe(1);
    mixer.toggleMonitor();
    expect(mixer.monitorOn()).toBe(false);
    expect(monitor.gain.value).toBe(0);
    // The broadcast is taken before the monitor, so it carries the music unchanged.
    expect(bus.connected).toContain(context.output);
    expect(musicGain.gain.value).toBe(volumeGain(70));
    mixer.toggleMonitor();
    expect(monitor.gain.value).toBe(1);
  });

  it('records the mix in stereo-friendly 128 kbps chunks and releases everything', async () => {
    TestBed.configureTestingModule({ providers: [Mixer] });
    const mixer = TestBed.inject(Mixer);
    await mixer.openMicrophone();
    const chunks: Blob[] = [];
    mixer.record((chunk) => chunks.push(chunk));
    const recorder = FakeRecorder.latest;
    expect(recorder.stream).toBe(FakeContext.latest.output!.stream);
    expect(recorder.options).toEqual({
      mimeType: 'audio/ogg;codecs=opus',
      audioBitsPerSecond: 128_000,
    });
    expect(recorder.state).toBe('recording');
    recorder.ondataavailable?.({ data: new Blob([]) });
    recorder.ondataavailable?.({ data: new Blob(['ogg']) });
    expect(chunks).toHaveLength(1);
    TestBed.resetTestingModule();
    expect(recorder.state).toBe('inactive');
    expect(track.stop).toHaveBeenCalled();
    expect(FakeContext.latest.close).toHaveBeenCalled();
  });
});

describe('recorder type', () => {
  it('prefers Opus and falls back to Safari MP4', () => {
    expect(recorderType(() => true)).toBe('audio/webm;codecs=opus');
    expect(recorderType((type) => type === 'audio/mp4')).toBe('audio/mp4');
    expect(recorderType(() => false)).toBe('');
  });
});
