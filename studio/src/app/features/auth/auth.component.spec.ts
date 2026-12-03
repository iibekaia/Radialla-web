import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudioStore } from '../../core/studio-store.service';
import { AuthComponent } from './auth.component';

it('requires a name to register but allows an existing account to log in without one', async () => {
  const store = {
    busy: signal(false),
    ready: signal(true),
    authenticate: vi.fn().mockResolvedValue(true),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(AuthComponent);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  component.form.patchValue({ email: 'me@example.com', password: 'my-secure-password' });
  await component.submit();
  expect(store.authenticate).not.toHaveBeenCalled();
  component.mode.set('login');
  fixture.detectChanges();
  await component.submit();
  expect(store.authenticate).toHaveBeenCalledWith(
    'login',
    expect.objectContaining({ email: 'me@example.com' }),
  );
  expect(component.form.controls.password.value).toBe('');
});
