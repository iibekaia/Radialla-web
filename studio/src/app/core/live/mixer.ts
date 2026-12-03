import { Injectable, OnDestroy, signal } from '@angular/core';
import { DUCKED_GAIN, ducking, meterLevel, volumeGain } from './mixing';

// Opus first (Chrome, Edge, Firefox); Safari records AAC in MP4. The broadcaster accepts all.
const RECORDER_TYPES = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/webm',
  'audio/mp4',
];

export function recorderType(supported: (type: string) => boolean) {
  return RECORDER_TYPES.find(supported) ?? '';
}

/** Enough for music as well as speech; the broadcaster re-encodes at the same rate. */
const BITS_PER_SECOND = 128_000;
const METER_EVERY_MS = 50;

interface Desk {
  context: AudioContext;
  micGain: GainNode;
  micMeter: AnalyserNode;
  musicGain: GainNode;
  duck: GainNode;
  /** What the owner hears from this page; muting it leaves the broadcast as it is. */
  monitor: GainNode;
  meter: AnalyserNode;
  output: MediaStreamAudioDestinationNode;
  samples: Float32Array<ArrayBuffer>;
}

function rms(analyser: AnalyserNode, samples: Float32Array<ArrayBuffer>) {
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
}

/**
 * The studio's sound desk: the microphone and the music deck meet on one stereo bus, which
 * the broadcast records. The owner hears the music, as listeners do, but not their own voice,
 * and can mute it on their side only. While the owner speaks, the music is lowered and comes
 * back after a short pause.
 */
@Injectable()
export class Mixer implements OnDestroy {
  private desk?: Desk;
  private microphone?: { stream: MediaStream; source: MediaStreamAudioSourceNode };
  private music?: HTMLMediaElement;
  private recorder?: MediaRecorder;
  private timer?: ReturnType<typeof setInterval>;
  private lastVoiceAt = -Infinity;
  /** What listeners hear, 0–1. */
  readonly level = signal(0);
  readonly micLevel = signal(0);
  readonly micOn = signal(true);
  /** Fader positions, 0–100 %. */
  readonly micVolume = signal(100);
  readonly musicVolume = signal(70);
  readonly ducking = signal(true);
  readonly ducked = signal(false);
  /** Whether the owner hears the music here; listeners hear it either way. */
  readonly monitorOn = signal(true);

  /** Builds the desk on the first click: browsers only let a page make sound after the visitor acts. */
  prepare() {
    if (this.desk) {
      void this.desk.context.resume();
      return this.desk;
    }
    const context = new AudioContext();
    // A limiter keeps a voice over loud music from clipping the broadcast.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    const meter = context.createAnalyser();
    const micMeter = context.createAnalyser();
    meter.fftSize = micMeter.fftSize = 1024;
    const desk: Desk = {
      context,
      micGain: context.createGain(),
      micMeter,
      musicGain: context.createGain(),
      duck: context.createGain(),
      monitor: context.createGain(),
      meter,
      output: context.createMediaStreamDestination(),
      samples: new Float32Array(meter.fftSize),
    };
    desk.micGain.connect(limiter);
    desk.musicGain.connect(desk.duck);
    desk.duck.connect(limiter);
    desk.duck.connect(desk.monitor);
    desk.monitor.connect(context.destination);
    limiter.connect(desk.output);
    limiter.connect(meter);
    this.desk = desk;
    this.applyGains();
    this.timer = setInterval(() => this.measure(), METER_EVERY_MS);
    return desk;
  }

  async openMicrophone() {
    const desk = this.prepare();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.closeMicrophone();
    if (this.desk !== desk) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    const source = desk.context.createMediaStreamSource(stream);
    source.connect(desk.micMeter);
    source.connect(desk.micGain);
    this.microphone = { stream, source };
  }

  closeMicrophone() {
    if (!this.microphone) return;
    this.microphone.source.disconnect();
    for (const track of this.microphone.stream.getTracks()) track.stop();
    this.microphone = undefined;
    this.micLevel.set(0);
  }

  /** Routes the music deck's player through the desk; an element can join only once. */
  attachMusic(element: HTMLMediaElement) {
    const desk = this.prepare();
    if (this.music === element) return;
    desk.context.createMediaElementSource(element).connect(desk.musicGain);
    this.music = element;
  }

  /** Quarter-second chunks keep the delay low; the first one carries the container header. */
  record(onChunk: (chunk: Blob) => void) {
    const desk = this.prepare();
    this.stopRecording();
    const mimeType = recorderType((type) => MediaRecorder.isTypeSupported(type));
    const recorder = (this.recorder = new MediaRecorder(desk.output.stream, {
      ...(mimeType && { mimeType }),
      audioBitsPerSecond: BITS_PER_SECOND,
    }));
    recorder.ondataavailable = (event) => {
      if (event.data.size) onChunk(event.data);
    };
    recorder.start(250);
  }

  stopRecording() {
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    this.recorder = undefined;
  }

  toggleMic() {
    this.micOn.update((on) => !on);
    this.applyGains();
  }

  setMicVolume(percent: number) {
    this.micVolume.set(percent);
    this.applyGains();
  }

  setMusicVolume(percent: number) {
    this.musicVolume.set(percent);
    this.applyGains();
  }

  toggleMonitor() {
    this.monitorOn.update((on) => !on);
    this.applyGains();
  }

  setDucking(on: boolean) {
    this.ducking.set(on);
  }

  private applyGains() {
    const desk = this.desk;
    if (!desk) return;
    const now = desk.context.currentTime;
    const mic = this.micOn() ? volumeGain(this.micVolume()) : 0;
    desk.micGain.gain.setTargetAtTime(mic, now, 0.02);
    desk.musicGain.gain.setTargetAtTime(volumeGain(this.musicVolume()), now, 0.02);
    desk.monitor.gain.setTargetAtTime(this.monitorOn() ? 1 : 0, now, 0.02);
  }

  private measure() {
    const desk = this.desk;
    if (!desk) return;
    this.level.set(meterLevel(rms(desk.meter, desk.samples)));
    const voice = this.microphone ? meterLevel(rms(desk.micMeter, desk.samples)) : 0;
    this.micLevel.set(voice);
    const now = desk.context.currentTime;
    const listening = this.ducking() && this.micOn();
    const state = ducking(listening ? voice : 0, now, this.lastVoiceAt);
    this.lastVoiceAt = state.lastVoiceAt;
    if (state.ducked === this.ducked()) return;
    this.ducked.set(state.ducked);
    // Down quickly enough to clear the first word, back up slowly so it does not pump.
    const [gain, timeConstant] = state.ducked ? [DUCKED_GAIN, 0.06] : [1, 0.4];
    desk.duck.gain.setTargetAtTime(gain, now, timeConstant);
  }

  ngOnDestroy() {
    this.stopRecording();
    this.closeMicrophone();
    clearInterval(this.timer);
    void this.desk?.context.close();
    this.desk = undefined;
    this.music = undefined;
    this.level.set(0);
  }
}
