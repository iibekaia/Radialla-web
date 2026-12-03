import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Radio } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { DeleteRadioDialogComponent } from './delete-radio-dialog.component';

const radio = { id: 'radialla-one', name: 'Voice FM' } as Radio;

function setup(removed: boolean) {
  const store = { busy: signal(false), remove: vi.fn().mockResolvedValue(removed) };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(DeleteRadioDialogComponent);
  const deleted = vi.fn();
  fixture.componentInstance.deleted.subscribe(deleted);
  fixture.detectChanges();
  const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
  const buttons = () => Array.from(dialog.querySelectorAll('button'));
  return { fixture, store, deleted, dialog, buttons };
}

// jsdom has no modal dialogs.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});
afterEach(() => {
  const dialog = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  delete dialog.showModal;
  delete dialog.close;
});

describe('delete radio dialog', () => {
  it('names the radio and deletes it only once confirmed', async () => {
    const { fixture, store, deleted, dialog, buttons } = setup(true);
    fixture.componentInstance.open(radio);
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('„Voice FM“');
    buttons()[1].click();
    await fixture.whenStable();
    expect(store.remove).toHaveBeenCalledWith('radialla-one');
    expect(deleted).toHaveBeenCalledWith(radio);
    expect(dialog.open).toBe(false);
  });

  it('closes without deleting when cancelled', () => {
    const { fixture, store, deleted, dialog, buttons } = setup(true);
    fixture.componentInstance.open(radio);
    fixture.detectChanges();
    buttons()[0].click();
    expect(dialog.open).toBe(false);
    expect(store.remove).not.toHaveBeenCalled();
    expect(deleted).not.toHaveBeenCalled();
  });

  it('does not report a deletion that failed', async () => {
    const { fixture, deleted, dialog, buttons } = setup(false);
    fixture.componentInstance.open(radio);
    fixture.detectChanges();
    buttons()[1].click();
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
    expect(deleted).not.toHaveBeenCalled();
  });
});
