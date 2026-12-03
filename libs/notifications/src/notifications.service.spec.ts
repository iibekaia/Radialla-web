import { TestBed } from '@angular/core/testing';
import { NOTIFICATION_LIMIT, Notifications, notificationDuration } from './notifications.service';

describe('Notifications', () => {
  let notifications: Notifications;
  const messages = () => notifications.items().map((item) => item.message);
  beforeEach(() => {
    vi.useFakeTimers();
    notifications = TestBed.inject(Notifications);
  });
  afterEach(() => vi.useRealTimers());

  it('gives longer messages and errors more reading time, within limits', () => {
    expect(notificationDuration('success', 'Saved')).toBe(4_000);
    expect(notificationDuration('error', 'Failed')).toBe(7_000);
    expect(notificationDuration('success', 'x'.repeat(75))).toBe(6_000);
    expect(notificationDuration('info', 'x'.repeat(1_000))).toBe(12_000);
  });

  it('disappears after its reading time, or stays when the duration is 0', () => {
    notifications.success('Saved');
    notifications.info('Pinned', { duration: 0 });
    vi.advanceTimersByTime(3_999);
    expect(messages()).toEqual(['Saved', 'Pinned']);
    vi.advanceTimersByTime(1);
    expect(messages()).toEqual(['Pinned']);
    vi.advanceTimersByTime(60_000);
    expect(messages()).toEqual(['Pinned']);
  });

  it('restarts a repeated message instead of showing a copy', () => {
    const id = notifications.error('Offline');
    vi.advanceTimersByTime(5_000);
    expect(notifications.error('Offline')).toBe(id);
    vi.advanceTimersByTime(5_000);
    expect(messages()).toEqual(['Offline']);
    vi.advanceTimersByTime(2_000);
    expect(messages()).toEqual([]);
  });

  it('keeps only the newest notifications on screen', () => {
    for (let index = 1; index <= NOTIFICATION_LIMIT + 2; index++) notifications.info(`n${index}`);
    expect(messages()).toEqual(['n3', 'n4', 'n5', 'n6']);
  });

  it('holds countdowns while paused and continues with the time that was left', () => {
    notifications.success('Saved');
    vi.advanceTimersByTime(3_000);
    notifications.pause();
    vi.advanceTimersByTime(30_000);
    expect(messages()).toEqual(['Saved']);
    notifications.resume();
    vi.advanceTimersByTime(999);
    expect(messages()).toEqual(['Saved']);
    vi.advanceTimersByTime(1);
    expect(messages()).toEqual([]);
  });

  it('closes one notification or all of them', () => {
    const first = notifications.success('One');
    notifications.success('Two');
    notifications.dismiss(first);
    expect(messages()).toEqual(['Two']);
    notifications.clear();
    expect(messages()).toEqual([]);
  });
});
