import { Injectable, signal } from '@angular/core';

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

/** Microphone capture, a level meter for the owner, and compressed chunks for the broadcast. */
@Injectable()
export class Microphone {
  private stream?: MediaStream;
  private recorder?: MediaRecorder;
  private context?: AudioContext;
  private frame = 0;
  readonly level = signal(0);

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.meter(this.stream);
  }

  private meter(stream: MediaStream) {
    if (typeof AudioContext === 'undefined') return;
    const context = (this.context = new AudioContext());
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const measure = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      this.level.set(Math.min(1, Math.sqrt(sum / samples.length) * 4));
      this.frame = requestAnimationFrame(measure);
    };
    measure();
  }

  /** Quarter-second chunks keep the delay low; the first one carries the container header. */
  record(onChunk: (chunk: Blob) => void) {
    if (!this.stream) throw Error('Microphone is not open');
    const mimeType = recorderType((type) => MediaRecorder.isTypeSupported(type));
    this.recorder = new MediaRecorder(this.stream, {
      ...(mimeType && { mimeType }),
      audioBitsPerSecond: 64000,
    });
    this.recorder.ondataavailable = (event) => {
      if (event.data.size) onChunk(event.data);
    };
    this.recorder.start(250);
  }

  close() {
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    this.recorder = undefined;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = undefined;
    cancelAnimationFrame(this.frame);
    void this.context?.close();
    this.context = undefined;
    this.level.set(0);
  }
}
