import { clock, isAudioFile, trackTitle } from './tracks';

describe('tracks', () => {
  it('accepts audio by type or, without a useful type, by extension', () => {
    expect(isAudioFile({ name: 'song.mp3', type: 'audio/mpeg' })).toBe(true);
    expect(isAudioFile({ name: 'song.flac', type: '' })).toBe(true);
    expect(isAudioFile({ name: 'mix.ogg', type: 'video/ogg' })).toBe(true);
    expect(isAudioFile({ name: 'cover.jpg', type: 'image/jpeg' })).toBe(false);
    expect(isAudioFile({ name: 'notes.txt', type: '' })).toBe(false);
  });

  it('names a track after its file', () => {
    expect(trackTitle('Morning_-_Theme.mp3')).toBe('Morning - Theme');
    expect(trackTitle('intro.final.m4a')).toBe('intro.final');
    expect(trackTitle('.mp3')).toBe('.mp3');
  });

  it('shows playback times as players do', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(187.9)).toBe('3:07');
    expect(clock(3765)).toBe('1:02:45');
    expect(clock(Number.NaN)).toBe('0:00');
  });
});
