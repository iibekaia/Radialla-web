import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudioStore } from '../../core/studio-store.service';
import { AuthComponent } from './auth.component';

it.each(['register', 'login'] as const)(
  'authenticates with only email and password in %s mode',
  async (mode) => {
    const store = {
      busy: signal(false),
      ready: signal(true),
      authenticate: vi.fn().mockResolvedValue(true),
    };
    TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
    const fixture = TestBed.createComponent(AuthComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.mode.set(mode);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[autocomplete="name"]')).toBeNull();
    component.form.patchValue({ email: 'me@example.com', password: 'my-secure-password' });
    await component.submit();
    expect(store.authenticate).toHaveBeenCalledWith(mode, {
      email: 'me@example.com',
      password: 'my-secure-password',
    });
    expect(component.form.controls.password.value).toBe('');
  },
);
