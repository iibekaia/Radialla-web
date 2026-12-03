import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudioStore } from '../../core/studio-store.service';
import { LiveBroadcast, LiveState } from '../../core/live/live-broadcast.service';
import { LivePageComponent } from './live-page.component';

const radio = { id: 'radialla-one', name: 'Voice FM' };

function setup(id = radio.id) {
  const live = {
    state: signal<LiveState>('idle'),
    error: signal(''),
    listeners: signal(0),
    startedAt: signal<number | null>(null),
    level: signal(0),
    start: vi.fn(),
    stop: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      {
        provide: StudioStore,
        useValue: { radios: signal([radio]), listenerBaseUrl: signal('https://radialla.test/') },
      },
    ],
  });
  TestBed.overrideComponent(LivePageComponent, {
    set: { providers: [{ provide: LiveBroadcast, useValue: live }] },
  });
  const fixture = TestBed.createComponent(LivePageComponent);
  fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  const text = () => fixture.nativeElement.textContent as string;
  return { fixture, live, text };
}

describe('live page', () => {
  it('starts and ends the broadcast from one microphone button', () => {
    const { fixture, live, text } = setup();
    expect(text()).toContain('Voice FM');
    expect(text()).toContain('მზად ხარ ეთერისთვის?');
    const button = fixture.nativeElement.querySelector('.live-button') as HTMLButtonElement;
    button.click();
    expect(live.start).toHaveBeenCalledWith('radialla-one');
    live.state.set('live');
    live.startedAt.set(Date.now());
    live.listeners.set(2);
    fixture.detectChanges();
    expect(text()).toContain('ეთერში · 00:00');
    expect(text()).toContain('მსმენელი: 2');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    const link = fixture.nativeElement.querySelector('a[target="_blank"]') as HTMLAnchorElement;
    expect(link.href).toBe('https://radialla.test/?station=radialla-one');
    button.click();
    expect(live.stop).toHaveBeenCalled();
  });

  it('shows why the broadcast stopped', () => {
    const { fixture, live } = setup();
    live.state.set('error');
    live.error.set('ეთერი დასრულდა.');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'ეთერი დასრულდა.',
    );
  });

  it('asks before the tab closes only while on air', () => {
    const { fixture, live } = setup();
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    live.state.set('live');
    fixture.detectChanges();
    expect(leave()).toBe(true);
  });

  it('explains a radio that is missing or someone else’s', () => {
    const { text } = setup('radialla-other');
    expect(text()).toContain('რადიო ვერ მოიძებნა');
  });
});
