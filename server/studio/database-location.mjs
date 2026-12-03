import { isAbsolute, join, relative, resolve } from 'node:path';

const inside = (directory, file) => {
  const path = relative(directory, file);
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
};

/**
 * Chooses the Studio SQLite file. STUDIO_DB_PATH wins; otherwise a volume attached on Railway is
 * used wherever it is mounted, and other runs keep ./data/studio.sqlite. On Railway a file outside
 * the volume is replaced with every deploy, so that case returns a warning for the logs.
 */
export function studioDatabaseLocation(env = process.env, cwd = process.cwd()) {
  const volume = env.RAILWAY_VOLUME_MOUNT_PATH ? resolve(cwd, env.RAILWAY_VOLUME_MOUNT_PATH) : null;
  const path = resolve(
    cwd,
    env.STUDIO_DB_PATH || (volume ? join(volume, 'studio.sqlite') : 'data/studio.sqlite'),
  );
  const onRailway = Boolean(env.RAILWAY_PROJECT_ID || env.RAILWAY_ENVIRONMENT_ID);
  const warning =
    onRailway && !(volume && inside(volume, path))
      ? `Studio database ${path} is not on a Railway volume: accounts and radios are deleted by ` +
        'every deploy. Attach a volume to this service (mount path /app/data) and set RAILWAY_RUN_UID=0.'
      : '';
  return { path, warning };
}
