import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { IdlePlaybackService, IDLE_TIMEOUT } from './idle-playback.service';
import { PlaybackService } from './playback.service';
describe('IdlePlaybackService', () => {
  const station = { id: 'one' };
  const player = {
    playing: signal(true),
    loading: signal(false),
    active: signal(station),
    pause: vi.fn(() => player.playing.set(false)),
    play: vi.fn(async () => {}),
  };
  let idle: IdlePlaybackService;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    vi.clearAllMocks();
    player.playing.set(true);
    player.loading.set(false);
    TestBed.configureTestingModule({ providers: [{ provide: PlaybackService, useValue: player }] });
    idle = TestBed.inject(IdlePlaybackService);
    TestBed.tick();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  it('pauses only after 30 minutes and opens the continuation prompt', () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT - 1000);
    expect(player.pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(idle.prompted()).toBe(true);
    vi.advanceTimersByTime(IDLE_TIMEOUT);
    expect(player.pause).toHaveBeenCalledTimes(1);
  });
  it('site activity extends the deadline; returning after suspension checks elapsed wall time first', () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT - 1000);
    window.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(IDLE_TIMEOUT - 1000);
    expect(player.pause).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + IDLE_TIMEOUT);
    window.dispatchEvent(new Event('focus'));
    expect(idle.prompted()).toBe(true);
  });
  it('resume plays the same station; dismissal leaves it paused and prevents immediate expiry', () => {
    vi.advanceTimersByTime(IDLE_TIMEOUT);
    idle.resume();
    expect(player.play).toHaveBeenCalledWith(station);
    expect(idle.prompted()).toBe(false);
    player.playing.set(true);
    TestBed.tick();
    vi.advanceTimersByTime(1000);
    expect(idle.prompted()).toBe(false);
    vi.advanceTimersByTime(IDLE_TIMEOUT);
    idle.dismiss();
    expect(player.playing()).toBe(false);
    expect(idle.prompted()).toBe(false);
  });
  it('does not prompt when already paused and removes listeners on teardown', () => {
    player.playing.set(false);
    vi.advanceTimersByTime(IDLE_TIMEOUT);
    expect(idle.prompted()).toBe(false);
    TestBed.resetTestingModule();
    player.playing.set(true);
    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(IDLE_TIMEOUT);
    expect(player.pause).not.toHaveBeenCalled();
  });
});
