import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { studioDatabaseLocation } from './database-location.mjs';

const cwd = resolve('/app');
const railway = { RAILWAY_PROJECT_ID: 'project' };

test('local runs keep the database in ./data without a warning', () => {
  assert.deepEqual(studioDatabaseLocation({}, cwd), {
    path: resolve(cwd, 'data/studio.sqlite'),
    warning: '',
  });
});

test('an attached Railway volume holds the database wherever it is mounted', () => {
  const location = studioDatabaseLocation({ ...railway, RAILWAY_VOLUME_MOUNT_PATH: '/data' }, cwd);
  assert.equal(location.path, resolve('/data/studio.sqlite'));
  assert.equal(location.warning, '');
});

test('Railway without a volume warns that every deploy deletes accounts and radios', () => {
  const location = studioDatabaseLocation(railway, cwd);
  assert.equal(location.path, resolve(cwd, 'data/studio.sqlite'));
  assert.match(location.warning, /not on a Railway volume/);
  assert.match(location.warning, /RAILWAY_RUN_UID=0/);
});

test('an explicit path wins and is checked against the attached volume', () => {
  const onVolume = studioDatabaseLocation(
    { ...railway, RAILWAY_VOLUME_MOUNT_PATH: '/app/data', STUDIO_DB_PATH: 'data/studio.sqlite' },
    cwd,
  );
  assert.equal(onVolume.path, resolve(cwd, 'data/studio.sqlite'));
  assert.equal(onVolume.warning, '');
  const elsewhere = studioDatabaseLocation(
    { ...railway, RAILWAY_VOLUME_MOUNT_PATH: '/app/data', STUDIO_DB_PATH: '/tmp/studio.sqlite' },
    cwd,
  );
  assert.equal(elsewhere.path, resolve('/tmp/studio.sqlite'));
  assert.match(elsewhere.warning, /not on a Railway volume/);
  // A sibling folder that only shares the prefix is not on the volume.
  assert.match(
    studioDatabaseLocation(
      { ...railway, RAILWAY_VOLUME_MOUNT_PATH: '/app/data', STUDIO_DB_PATH: '/app/data2/x.sqlite' },
      cwd,
    ).warning,
    /not on a Railway volume/,
  );
});
