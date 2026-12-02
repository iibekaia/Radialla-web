import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PairingService } from '../../core/pairing/pairing.service';
import { PairingComponent } from './pairing.component';

const toDataURL = vi.hoisted(() => vi.fn());
// The production bundle exposes the CommonJS qrcode package only as its default export.
vi.mock('qrcode', () => ({ default: { toDataURL } }));

function fakePairing() {
  return {
    available: signal(true),
    paired: signal(false),
    connected: signal(true),
    members: signal(0),
    code: signal(''),
    busy: signal(false),
    error: signal(''),
    qrPayload: signal(''),
    act: vi.fn(() => Promise.resolve()),
  };
}

function setup(pairing = fakePairing()) {
  TestBed.configureTestingModule({ providers: [{ provide: PairingService, useValue: pairing }] });
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  });
  const fixture = TestBed.createComponent(PairingComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, pairing, component: fixture.componentInstance };
}

describe('PairingComponent', () => {
  beforeEach(() => {
    toDataURL.mockReset();
    toDataURL.mockResolvedValue('data:image/png;base64,QR');
  });

  it('renders the devices button immediately without loading the QR library', () => {
    const { el } = setup();
    expect(el.querySelector('button.device-button')).not.toBeNull();
    expect(toDataURL).not.toHaveBeenCalled();
  });

  it('requests an invite when the dialog opens', async () => {
    const { fixture, el, pairing } = setup();
    (el.querySelector('button.device-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(pairing.act).toHaveBeenCalledWith('create');
  });

  it('generates and shows the QR lazily once a payload exists', async () => {
    const { fixture, el, pairing, component } = setup();
    component.open();
    pairing.qrPayload.set('radialla://pair?code=ABC');
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.qrImage()).toBe('data:image/png;base64,QR'));
    fixture.detectChanges();
    expect(toDataURL).toHaveBeenCalledWith(
      'radialla://pair?code=ABC',
      expect.objectContaining({ width: 280 }),
    );
    expect(el.querySelector('img.qr')?.getAttribute('src')).toBe('data:image/png;base64,QR');
  });

  it('reports an error when the QR cannot be generated', async () => {
    toDataURL.mockRejectedValue(new Error('boom'));
    const { fixture, pairing, component } = setup();
    component.open();
    pairing.qrPayload.set('payload');
    fixture.detectChanges();
    await vi.waitFor(() => expect(pairing.error()).toBe('pairError'));
    expect(component.qrImage()).toBe('');
  });

  it('refreshes an expired invite with a new code for a paired device', async () => {
    const pairing = fakePairing();
    pairing.paired.set(true);
    const { fixture, component } = setup(pairing);
    component.open();
    pairing.error.set('pairCodeExpired');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(pairing.act).toHaveBeenCalledWith('code');
  });

  it('shows the connected state and disconnects', async () => {
    const pairing = fakePairing();
    pairing.members.set(2);
    const { fixture, el, component } = setup(pairing);
    component.open();
    fixture.detectChanges();
    expect(el.querySelector('.connected-content')).not.toBeNull();
    expect(el.querySelector('img.qr')).toBeNull();
    expect(pairing.act).not.toHaveBeenCalled();
    (el.querySelector('button.disconnect') as HTMLButtonElement).click();
    expect(pairing.act).toHaveBeenCalledWith('leave');
    expect(component.opened()).toBe(false);
  });

  it('explains when no server is available and does not request an invite', async () => {
    const pairing = fakePairing();
    pairing.available.set(false);
    const { fixture, el, component } = setup(pairing);
    component.open();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(el.querySelector('.notice')).not.toBeNull();
    expect(pairing.act).not.toHaveBeenCalled();
  });
});
