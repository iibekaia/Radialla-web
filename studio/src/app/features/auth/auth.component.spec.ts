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

it('opens in the URL mode, reports tab changes and keeps typed values', () => {
  const store = { busy: signal(false), ready: signal(true), authenticate: vi.fn() };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(AuthComponent);
  fixture.componentRef.setInput('initialMode', 'login');
  fixture.detectChanges();
  const component = fixture.componentInstance;
  expect(component.mode()).toBe('login');
  const changed = vi.fn();
  component.modeChanged.subscribe(changed);
  component.form.patchValue({ email: 'me@example.com' });
  (fixture.nativeElement.querySelector('.auth-tab') as HTMLButtonElement).click();
  expect(changed).toHaveBeenCalledWith('register');
  fixture.componentRef.setInput('initialMode', 'register');
  fixture.detectChanges();
  expect(component.mode()).toBe('register');
  expect(component.form.controls.email.value).toBe('me@example.com');
});

it('reports a successful sign-in only once the account is open', async () => {
  const store = {
    busy: signal(false),
    ready: signal(true),
    authenticate: vi.fn().mockResolvedValue(false),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(AuthComponent);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  const authenticated = vi.fn();
  component.authenticated.subscribe(authenticated);
  component.form.patchValue({ email: 'me@example.com', password: 'my-secure-password' });
  await component.submit();
  expect(authenticated).not.toHaveBeenCalled();
  store.authenticate.mockResolvedValue(true);
  await component.submit();
  expect(authenticated).toHaveBeenCalledOnce();
});

it('shows the password with the eye and hides it again before sending', async () => {
  const store = {
    busy: signal(false),
    ready: signal(true),
    authenticate: vi.fn().mockResolvedValue(false),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(AuthComponent);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const field = element.querySelector('#account-password') as HTMLInputElement;
  const eye = element.querySelector('.password-toggle') as HTMLButtonElement;
  expect(field.type).toBe('password');
  expect(eye.getAttribute('aria-label')).toBe('პაროლის ჩვენება');
  expect(eye.getAttribute('aria-controls')).toBe('account-password');
  expect(eye.getAttribute('aria-pressed')).toBe('false');

  eye.click();
  fixture.detectChanges();
  expect(field.type).toBe('text');
  expect(eye.getAttribute('aria-pressed')).toBe('true');
  expect(eye.title).toBe('პაროლის დამალვა');

  // A form that fails its checks keeps the password visible for fixing.
  await fixture.componentInstance.submit();
  fixture.detectChanges();
  expect(field.type).toBe('text');
  fixture.componentInstance.form.patchValue({
    email: 'me@example.com',
    password: 'my-secure-password',
  });
  await fixture.componentInstance.submit();
  fixture.detectChanges();
  expect(field.type).toBe('password');
  expect(eye.getAttribute('aria-pressed')).toBe('false');
});
