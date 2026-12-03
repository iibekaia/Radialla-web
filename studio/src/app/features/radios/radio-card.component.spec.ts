import { TestBed } from '@angular/core/testing';
import { Radio } from '@radialla/contracts';
import { RadioCardComponent } from './radio-card.component';

const radio = {
  id: 'radialla-one',
  name: 'Anime FM',
  genre: 'Jazz',
  city: 'Tbilisi',
  countryCode: 'GE',
  description: 'Independent music and stories from Tbilisi.',
  imageUrl: '',
} as Radio;

function render(imageUrl: string) {
  const fixture = TestBed.createComponent(RadioCardComponent);
  fixture.componentRef.setInput('radio', { ...radio, imageUrl });
  fixture.detectChanges();
  return fixture;
}

describe('radio card', () => {
  it('shows the first letter of the name when the radio has no logo', () => {
    const fixture = render('');
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('.radio-art').textContent).toContain('A');
  });
  it('shows the logo and returns to the letter if the image cannot load', () => {
    const fixture = render('https://cdn.example/logo.png');
    const image = fixture.nativeElement.querySelector('.radio-art img') as HTMLImageElement;
    expect(image.src).toBe('https://cdn.example/logo.png');
    expect(image.alt).toBe('');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('.radio-art').textContent).toContain('A');
    fixture.componentRef.setInput('radio', { ...radio, imageUrl: 'https://cdn.example/new.png' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img').src).toBe('https://cdn.example/new.png');
  });
});
