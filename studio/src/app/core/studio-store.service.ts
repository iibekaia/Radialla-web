import { Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Radio, RadioDraft, User } from '@radialla/contracts';
import { Notifications } from '@radialla/notifications';
import { StudioApi } from './studio-api.service';

const messages: Record<string, string> = {
  credentials: 'შეიყვანე სწორი ელფოსტა და პაროლი — 12–128 სიმბოლო.',
  emailTaken: 'ამ ელფოსტით ანგარიში უკვე არსებობს. სცადე შესვლა.',
  invalidLogin: 'ელფოსტა ან პაროლი არასწორია.',
  signInRequired: 'სესია დასრულდა. თავიდან შედი ანგარიშში.',
  radioLimit: 'ამ ეტაპზე შეგიძლია შექმნა მაქსიმუმ 5 რადიო.',
  radioNotFound: 'რადიო აღარ არსებობს ან მისი რედაქტირების უფლება არ გაქვს.',
  invalidRadio: 'შეამოწმე რადიოს მონაცემები და კოორდინატები.',
  maintenance: 'Studio დროებით დახურულია: მიმდინარეობს სამუშაოები.',
  busy: 'ძალიან ბევრი მცდელობაა. ცოტა ხანში სცადე.',
  name: 'სერვერი ძველი ვერსიით მუშაობს. საჭიროა API-ის გადატვირთვა.',
  unavailable: 'სერვერზე შეცდომაა. ცოტა ხანში სცადე ხელახლა.',
  origin: 'ამ მისამართიდან შესვლა სერვერზე დაშვებული არ არის.',
  method: 'სერვერის ეს ვერსია რედაქტირებას ჯერ არ უჭერს მხარს. საჭიროა API-ის განახლება.',
};

/** Feature facade: API effects and state are independent of components/form presentation. */
@Injectable({ providedIn: 'root' })
export class StudioStore {
  private readonly api = inject(StudioApi);
  private readonly notifications = inject(Notifications);
  readonly listenerBaseUrl = this.api.listenerBaseUrl;
  private readonly userState = signal<User | null>(null);
  private readonly radioState = signal<Radio[]>([]);
  readonly user = this.userState.asReadonly();
  readonly radios = this.radioState.asReadonly();
  readonly ready = signal(false);
  readonly busy = signal(false);

  private loading?: Promise<void>;

  /** Loads the session once; route guards and the shell share the same request. */
  initialize() {
    return (this.loading ??= this.load());
  }
  private async load() {
    try {
      await this.api.configure();
      this.userState.set((await this.api.session()).user);
      await this.refresh();
    } catch (error) {
      if (!(error instanceof HttpErrorResponse && error.status === 401)) this.fail(error);
    } finally {
      this.ready.set(true);
    }
  }
  private async refresh() {
    this.radioState.set((await this.api.radios()).radios);
  }
  private fail(error: unknown) {
    const code = error instanceof HttpErrorResponse ? error.error?.error : '';
    if (error instanceof HttpErrorResponse && error.status === 401 && code === 'signInRequired') {
      this.userState.set(null);
      this.radioState.set([]);
    }
    this.notifications.error(
      messages[code] || 'სერვერთან დაკავშირება ვერ მოხერხდა. სცადე ხელახლა.',
    );
  }
  private async act(action: () => Promise<void>) {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      await action();
      return true;
    } catch (error) {
      this.fail(error);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  authenticate(mode: 'register' | 'login', data: { email: string; password: string }) {
    return this.act(async () => {
      this.userState.set((await this.api.authenticate(mode, data)).user);
      await this.refresh();
    });
  }
  logout() {
    return this.act(async () => {
      await this.api.logout();
      this.userState.set(null);
      this.radioState.set([]);
    });
  }
  create(data: RadioDraft) {
    return this.act(async () => {
      const { radio } = await this.api.create(data);
      this.radioState.update((items) => [radio, ...items]);
      this.notifications.success(
        radio.status === 'broadcasting'
          ? 'რადიო შეიქმნა. Radialla-ზე უკვე ჩანს და მოსმენაც ჩართულია.'
          : 'რადიო შეიქმნა და უკვე ჩანს Radialla-ზე. მოსმენისთვის დაამატე სტრიმის ბმული.',
      );
    });
  }
  remove(id: string) {
    return this.act(async () => {
      await this.api.remove(id);
      this.radioState.update((items) => items.filter((item) => item.id !== id));
      this.notifications.success('რადიო წაიშალა Studio-დან და საჯარო კატალოგიდან.');
    });
  }
  update(id: string, data: RadioDraft) {
    return this.act(async () => {
      const { radio } = await this.api.update(id, data);
      this.radioState.update((items) => items.map((item) => (item.id === id ? radio : item)));
      this.notifications.success('რადიოს მონაცემები განახლდა.');
    });
  }
  setVisibility(id: string, hidden: boolean) {
    return this.act(async () => {
      const { radio } = await this.api.setVisibility(id, hidden);
      this.radioState.update((items) => items.map((item) => (item.id === id ? radio : item)));
      this.notifications.success(
        radio.hidden ? 'რადიო მსმენელებისთვის დამალულია.' : 'რადიო ისევ ჩანს რუკასა და სიებში.',
      );
    });
  }
}
