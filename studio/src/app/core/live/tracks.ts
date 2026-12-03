// Some systems give no MIME type, or a video/* one for audio-only Ogg and WebM files.
const AUDIO_EXTENSION = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|webm)$/i;

/** Whether a picked or dropped file is one the music deck should try to play. */
export function isAudioFile(file: { name: string; type: string }) {
  return file.type.startsWith('audio/') || AUDIO_EXTENSION.test(file.name);
}

/** A track's name from its file name: no extension, underscores as spaces. */
export function trackTitle(fileName: string) {
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/_+/g, ' ')
      .trim() || fileName
  );
}

/** A playback time such as 3:07 or 1:02:45. */
export function clock(seconds: number) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const pad = (n: number) => String(n).padStart(2, '0');
  const [hours, minutes, rest] = [
    Math.floor(total / 3600),
    Math.floor(total / 60) % 60,
    total % 60,
  ];
  return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}
