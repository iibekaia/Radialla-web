import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Notifications } from '@radialla/notifications';
import { StudioApi } from './studio-api.service';
import { StudioStore } from './studio-store.service';

const radio = { id: 'radialla-one', name: 'Anime FM' };
const failure = (status: number, code: string) =>
  new HttpErrorResponse({ status, error: { error: code } });

function setup() {
  const api = {
    listenerBaseUrl: signal('/'),
    configure: vi.fn().mockResolvedValue(undefined),
    session: vi.fn().mockResolvedValue({ user: { id: 'u1', email: 'me@example.com' } }),
    radios: vi.fn().mockResolvedValue({ radios: [radio] }),
    update: vi.fn().mockResolvedValue({ radio: { ...radio, name: 'Anime FM 2' } }),
    remove: vi.fn().mockResolvedValue({}),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioApi, useValue: api }] });
  const store = TestBed.inject(StudioStore);
  const notifications = TestBed.inject(Notifications);
  const shown = () => notifications.items().map(({ kind, message }) => ({ kind, message }));
  return { api, store, shown };
}

describe('StudioStore notifications', () => {
  it('reports a saved radio as a success notification', async () => {
    const { store, shown } = setup();
    await store.initialize();
    expect(await store.update(radio.id, {} as never)).toBe(true);
    expect(store.radios()[0].name).toBe('Anime FM 2');
    // A hidden radio's changes do not reach the public map, so the message does not promise it.
    expect(shown()).toEqual([{ kind: 'success', message: 'რადიოს მონაცემები განახლდა.' }]);
  });

  it('reports a failed action as an error notification in Georgian', async () => {
    const { api, store, shown } = setup();
    await store.initialize();
    api.remove.mockRejectedValue(failure(404, 'radioNotFound'));
    expect(await store.remove(radio.id)).toBe(false);
    expect(store.radios()).toHaveLength(1);
    expect(shown()).toEqual([
      { kind: 'error', message: 'რადიო აღარ არსებობს ან მისი რედაქტირების უფლება არ გაქვს.' },
    ]);
  });

  it('signs out when the session has ended and says why', async () => {
    const { api, store, shown } = setup();
    await store.initialize();
    api.update.mockRejectedValue(failure(401, 'signInRequired'));
    await store.update(radio.id, {} as never);
    expect(store.user()).toBeNull();
    expect(store.radios()).toEqual([]);
    expect(shown()[0]).toEqual({
      kind: 'error',
      message: 'სესია დასრულდა. თავიდან შედი ანგარიშში.',
    });
  });

  it('opens quietly for a visitor without a session', async () => {
    const { api, store, shown } = setup();
    api.session.mockRejectedValue(failure(401, 'signInRequired'));
    await store.initialize();
    expect(store.ready()).toBe(true);
    expect(shown()).toEqual([]);
  });
});
