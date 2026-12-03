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
  it('offers going live, view, edit and delete as named icon actions', () => {
    const fixture = render('');
    const actions = [...fixture.nativeElement.querySelectorAll('.card-action')] as HTMLElement[];
    expect(actions.map((action) => action.getAttribute('aria-label'))).toEqual([
      'Anime FM — ეთერში გასვლა',
      'Anime FM — ნახვა Radialla-ზე',
      'Anime FM — რედაქტირება',
      'Anime FM — წაშლა',
    ]);
    expect(actions.map((action) => action.title)).toEqual([
      'ეთერში გასვლა',
      'ნახვა Radialla-ზე',
      'რედაქტირება',
      'წაშლა',
    ]);
    expect(actions.every((action) => action.textContent?.trim() === '')).toBe(true);
    expect((actions[1] as HTMLAnchorElement).href).toContain('station=radialla-one');
    const goLive = vi.fn();
    const edit = vi.fn();
    const remove = vi.fn();
    fixture.componentInstance.goLive.subscribe(goLive);
    fixture.componentInstance.edit.subscribe(edit);
    fixture.componentInstance.remove.subscribe(remove);
    actions[0].click();
    actions[2].click();
    actions[3].click();
    expect(goLive).toHaveBeenCalledWith(expect.objectContaining({ id: 'radialla-one' }));
    expect(edit).toHaveBeenCalledWith(expect.objectContaining({ id: 'radialla-one' }));
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ id: 'radialla-one' }));
  });
  it('shows whether the radio has a connected stream', () => {
    const fixture = render('');
    const art = () => fixture.nativeElement.querySelector('.radio-art').textContent;
    expect(art()).toContain('ეთერის გარეშე');
    fixture.componentRef.setInput('radio', {
      ...radio,
      streamUrl: 'https://stream.example.com/live',
      status: 'broadcasting',
    });
    fixture.detectChanges();
    expect(art()).toContain('სტრიმი დაკავშირებულია');
    expect(art()).not.toContain('ეთერის გარეშე');
  });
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
