import { TestBed } from '@angular/core/testing';
import { NotificationsComponent } from './notifications.component';
import { Notifications } from './notifications.service';

function setup() {
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(NotificationsComponent);
  fixture.componentRef.setInput('label', 'შეტყობინებები');
  fixture.componentRef.setInput('closeLabel', 'დახურვა');
  fixture.detectChanges();
  const notifications = TestBed.inject(Notifications);
  const render = () => {
    fixture.detectChanges();
    return [...fixture.nativeElement.querySelectorAll('li')] as HTMLLIElement[];
  };
  return { fixture, notifications, render };
}

describe('NotificationsComponent', () => {
  afterEach(() => vi.useRealTimers());

  it('announces notifications politely and errors as alerts, in the given language', () => {
    const { fixture, notifications, render } = setup();
    notifications.success('რადიო შეიქმნა');
    notifications.error('სერვერზე შეცდომაა');
    const [success, error] = render();
    const list = fixture.nativeElement.querySelector('ol') as HTMLOListElement;
    expect(list.getAttribute('aria-live')).toBe('polite');
    expect(list.getAttribute('aria-label')).toBe('შეტყობინებები');
    expect(success.textContent).toContain('რადიო შეიქმნა');
    expect(success.className).toContain('success');
    expect(success.getAttribute('role')).toBeNull();
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.querySelector('button')?.getAttribute('aria-label')).toBe('დახურვა');
  });

  it('closes a notification from its button and keeps the others counting down', () => {
    const { notifications, render } = setup();
    notifications.success('One');
    notifications.success('Two');
    const [first] = render();
    first.dispatchEvent(new Event('pointerenter'));
    first.querySelector('button')!.click();
    expect(render().map((item) => item.textContent?.trim())).toEqual(['Two']);
    vi.advanceTimersByTime(4_000);
    expect(render()).toHaveLength(0);
  });

  it('waits while the pointer is on a notification', () => {
    const { notifications, render } = setup();
    notifications.info('Hold on');
    const [item] = render();
    item.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(20_000);
    expect(render()).toHaveLength(1);
    item.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(4_000);
    expect(render()).toHaveLength(0);
  });
});
