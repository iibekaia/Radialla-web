import { TestBed } from '@angular/core/testing';
import { IconComponent } from './icon.component';

function render(name?: string) {
  const fixture = TestBed.createComponent(IconComponent);
  if (name !== undefined) fixture.componentRef.setInput('name', name);
  fixture.detectChanges();
  const path = (fixture.nativeElement as HTMLElement).querySelector('path');
  return { fixture, d: path?.getAttribute('d') ?? null };
}

describe('IconComponent', () => {
  it('renders the path of the requested icon', () => {
    const icon = TestBed.createComponent(IconComponent).componentInstance;
    expect(render('play').d).toBe(icon.paths['play']);
    expect(render('close').d).toBe(icon.paths['close']);
    expect(render('play').d).not.toBe(render('close').d);
  });

  it('renders a decorative, stroke-based svg', () => {
    const { fixture } = render('globe');
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
  });

  it('falls back to the radio icon for unknown names and by default', () => {
    const icon = TestBed.createComponent(IconComponent).componentInstance;
    expect(render('does-not-exist').d).toBe(icon.paths['radio']);
    expect(render().d).toBe(icon.paths['radio']);
  });

  it('updates the path when the name changes', () => {
    const { fixture } = render('plus');
    fixture.componentRef.setInput('name', 'minus');
    fixture.detectChanges();
    const d = (fixture.nativeElement as HTMLElement).querySelector('path')?.getAttribute('d');
    expect(d).toBe(fixture.componentInstance.paths['minus']);
  });
});
