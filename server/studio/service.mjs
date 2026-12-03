import {
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from 'node:crypto';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import { isIP } from 'node:net';
import {
  RADIO_PREFIX,
  RADIO_LIMIT,
  radioStatus,
  validateRadio,
  validEmail,
  toPublicStation,
} from '@radialla/contracts';
import { isPublicAddress } from '../streaming/public-stream.mjs';

const scrypt = promisify(scryptCallback);
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
export class StudioError extends Error {
  constructor(status, code, fields) {
    super(code);
    this.status = status;
    this.fields = fields;
  }
}
const digest = (token) => createHash('sha256').update(token).digest('hex');
const publicUser = (user) => ({ id: user.id, email: user.email });

function validRadio(data) {
  const result = validateRadio(data);
  if (!result.ok) throw new StudioError(400, 'invalidRadio', result.errors);
  // The shared check covers common private hosts; IP literals get the relay's full public test.
  const host = result.data.streamUrl && new URL(result.data.streamUrl).hostname;
  const address = host?.replace(/^\[|\]$/g, '');
  if (address && isIP(address) && !isPublicAddress(address))
    throw new StudioError(400, 'invalidRadio', { streamUrl: 'private' });
  return result.data;
}

/** liveTicket: issues a broadcaster ticket for a radio, or is absent when live is not set up. */
export function createStudioService(repository, { liveTicket } = {}) {
  const events = new EventEmitter();
  events.setMaxListeners(150);
  let hashing = 0;
  async function hash(password, salt) {
    if (hashing >= 4) throw new StudioError(429, 'busy');
    hashing++;
    try {
      return await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
    } finally {
      hashing--;
    }
  }
  function credentials(data) {
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (
      !validEmail(email) ||
      typeof data.password !== 'string' ||
      data.password.length < 12 ||
      data.password.length > 128
    )
      throw new StudioError(400, 'credentials');
    return email;
  }
  function session(user) {
    const token = randomBytes(32).toString('hex');
    repository.addSession(digest(token), user.id, Date.now() + SESSION_SECONDS * 1000);
    return { token, user: publicUser(user) };
  }
  function requireUser(token) {
    const user = /^[a-f0-9]{64}$/.test(token)
      ? repository.session(digest(token), Date.now())
      : null;
    if (!user) throw new StudioError(401, 'signInRequired');
    return user;
  }
  function ownedRadio(token, id) {
    const owner = requireUser(token).id;
    const radio = repository.owned(owner).find((item) => item.id === id);
    if (!radio) throw new StudioError(404, 'radioNotFound');
    return { owner, radio };
  }
  function saveRadio(owner, radio) {
    if (!repository.updateRadio(owner, radio)) throw new StudioError(404, 'radioNotFound');
    events.emit('change');
    return radio;
  }
  function publicRadio(id) {
    const radio = repository.radio(id);
    return radio && !radio.hidden ? radio : null;
  }
  return {
    async register(data) {
      const email = credentials(data);
      const salt = randomBytes(16).toString('hex');
      const password = `${salt}:${(await hash(data.password, salt)).toString('hex')}`;
      const user = { id: randomUUID(), email, password };
      if (repository.userByEmail(email)) throw new StudioError(409, 'emailTaken');
      repository.addUser(user);
      return session(user);
    },
    async login(data) {
      const email = credentials(data);
      const user = repository.userByEmail(email);
      const [salt, saved] = user?.password.split(':') || ['0'.repeat(32), '0'.repeat(128)];
      const candidate = await hash(data.password, salt);
      if (!user || !timingSafeEqual(candidate, Buffer.from(saved, 'hex')))
        throw new StudioError(401, 'invalidLogin');
      return session(user);
    },
    logout(token) {
      repository.removeSession(digest(token));
    },
    current: (token) => publicUser(requireUser(token)),
    mine: (token) => repository.owned(requireUser(token).id),
    create(token, data) {
      const user = requireUser(token);
      const draft = validRadio(data);
      if (repository.owned(user.id).length >= RADIO_LIMIT || repository.count() >= 10000)
        throw new StudioError(409, 'radioLimit');
      const radio = {
        ...draft,
        id: RADIO_PREFIX + randomUUID(),
        createdAt: new Date().toISOString(),
        status: radioStatus(draft),
      };
      repository.addRadio(user.id, radio);
      events.emit('change');
      return radio;
    },
    update(token, id, data) {
      const { owner, radio } = ownedRadio(token, id);
      const draft = validRadio(data);
      return saveRadio(owner, {
        ...radio,
        ...draft,
        updatedAt: new Date().toISOString(),
        status: radioStatus(draft),
      });
    },
    setVisibility(token, id, hidden) {
      const { owner, radio } = ownedRadio(token, id);
      if (typeof hidden !== 'boolean') throw new StudioError(400, 'invalidVisibility');
      if (Boolean(radio.hidden) === hidden) return radio;
      return saveRadio(owner, { ...radio, hidden, updatedAt: new Date().toISOString() });
    },
    remove(token, id) {
      if (!repository.removeRadio(requireUser(token).id, id))
        throw new StudioError(404, 'radioNotFound');
      events.emit('change');
    },
    liveTicket(token, id) {
      const user = requireUser(token);
      if (!repository.owned(user.id).some((radio) => radio.id === id))
        throw new StudioError(404, 'radioNotFound');
      if (!liveTicket) throw new StudioError(503, 'liveUnavailable');
      return liveTicket(id);
    },
    publicStations: (liveUrl = () => null) =>
      repository
        .radios()
        .filter((radio) => !radio.hidden)
        .map((radio) => toPublicStation(radio, liveUrl(radio.id))),
    publicRadio,
    /** The owner-set stream of a public Studio radio, for the relay and now-playing. */
    streamUrl: (id) => publicRadio(id)?.streamUrl || null,
    subscribe(listener) {
      events.on('change', listener);
      return () => events.off('change', listener);
    },
  };
}
