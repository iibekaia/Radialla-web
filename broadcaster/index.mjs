import { DEVELOPMENT_SECRET, validSecret } from '@radialla/live-protocol';
import { createBroadcaster } from './app.mjs';
import { createLiveSessions } from './live/sessions.mjs';
import { createStatusReporter } from './live/status-reporter.mjs';

const production = process.env.NODE_ENV === 'production';
const secret = process.env.LIVE_SECRET || (production ? '' : DEVELOPMENT_SECRET);
if (!validSecret(secret)) {
  console.error('Set LIVE_SECRET (32+ characters), the same value as on the API service.');
  process.exit(1);
}
const origins = (
  process.env.STUDIO_ORIGINS ||
  (production ? 'https://studio.radialla.ge' : 'http://localhost:4201,http://127.0.0.1:4201')
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const apiUrl =
  process.env.API_URL ||
  (production ? 'https://radialla-web-production.up.railway.app' : 'http://127.0.0.1:3000');

const sessions = createLiveSessions();
const server = createBroadcaster({ sessions, secret, origins });
const reporter = createStatusReporter({ sessions, apiUrl, secret });
server.listen(Number(process.env.PORT) || 3100, '0.0.0.0', () => {
  console.log('Radialla broadcaster ready');
  void reporter.send();
});
process.on('SIGTERM', () => {
  // Ending the sessions reports an empty live list before the process exits.
  sessions.stopAll();
  reporter.stop();
  void reporter.send().finally(() => process.exit(0));
});
