import { TestBed } from '@angular/core/testing';
import { RadioLogoComponent } from './radio-logo.component';

function render(src: string | null) {
  const fixture = TestBed.createComponent(RadioLogoComponent);
  fixture.componentRef.setInput('name', ' Voice FM');
  fixture.componentRef.setInput('src', src);
  fixture.detectChanges();
  return fixture;
}

describe('radio logo', () => {
  it('shows the first letter of the name without a logo', () => {
    const fixture = render(null);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList).toContain('radio-logo');
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent?.trim()).toBe('V');
  });

  it('shows the logo and returns to the letter if the image cannot load', () => {
    const fixture = render('https://cdn.example/logo.png');
    const host = fixture.nativeElement as HTMLElement;
    const image = host.querySelector('img') as HTMLImageElement;
    expect(image.src).toBe('https://cdn.example/logo.png');
    expect(image.alt).toBe('');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent?.trim()).toBe('V');
    fixture.componentRef.setInput('src', 'https://cdn.example/new.png');
    fixture.detectChanges();
    expect(host.querySelector('img')?.src).toBe('https://cdn.example/new.png');
  });
});
