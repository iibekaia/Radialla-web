# Radialla platform · Nx monorepo

Angular 21 listener app and creator Studio, a Node.js 22 HTTP API, and shared contracts managed by Nx. Existing iOS source is unchanged.

## Creator Studio

### Studio is closed in production

The public Studio is closed until payments are connected. With `NODE_ENV=production` the server
answers every Studio address with `studio/public/maintenance.html` and does not serve the Studio
app. Each start removes all Studio sessions. Sign-in and registration answer
`503 maintenance`, and every other `/api/studio/*` request answers `401`. Accounts and radios are
kept, and public radios stay on the listener site.

Studio stays open locally with `npm run dev:all`, which uses the local database. `dev:railway`
cannot sign in while Studio is closed, because it uses the production API. To reopen Studio, set
`STUDIO_OPEN=true` on the Railway API service and redeploy it.

### Dedicated Studio domain

The production API serves Studio directly at `https://studio.radialla.ge/`. `STUDIO_ORIGIN` defaults to that origin in production (set it explicitly to the same value in Railway Variables if an older value is present). The application still builds assets under `/studio/`; the server serves that same index at the domain root and keeps `/studio/*` assets and API paths working. `/studio/` on this host redirects to `/`. Runtime Studio configuration sends listener/navigation links to `WEB_ORIGIN` (normally `https://radialla.ge`), while authentication stays on the Studio origin.

The old Railway domain remains available for `/api/*` and station share previews. Its listener page redirects to `radialla.ge`, and its Studio entry redirects to the Studio custom domain. Do not remove the Railway domain while the listener's `apiBaseUrl` still uses it. GitHub Pages publishes `studioBaseUrl: "https://studio.radialla.ge/"` so the Create radio action goes directly to Studio. These routes take effect after this server version is deployed; DNS alone does not select a workspace/application.

A radio's live page includes Edit: the existing profile opens in the same validated form, including coordinates and private contact fields. Saving uses the owner-authorized `PUT /api/studio/radios/:id`, preserving station ID and creation date; it updates the existing profile and broadcasts a public catalog change. Editing is allowed at the five-radio limit and does not create another station. Deploy this API version to Railway before using Edit in `dev:railway` mode; the local UI cannot add routes to an already deployed server.

### Use Railway from local development

Run `npm run dev:railway` to connect the local listener (:4200) and local Studio (:4201/studio/) to the live Railway API. Stop existing frontend dev servers on those two ports first. This mode needs no local API process. **Accounts, radio creation and deletion affect the real public database and radialla.ge.** Local SQLite accounts/profiles are not transferred; sign in or register a Railway account. Normal `dev:all` continues using the isolated local API/database.

Both frontends proxy `/api/**` over verified HTTPS to Railway. The loopback-only dev proxy keeps remote Studio cookies under a separate local name, retains HttpOnly/SameSite attributes, and adapts Secure cookies for local HTTP. It never forwards local-database session cookies or unrelated browser cookies to Railway. Production authentication and HTTPS requirements are unchanged. Railway still needs a writable persistent volume for the database to survive redeploys.

Account registration requires only an email address and password. `npm run dev:all` runs both Angular dev servers and the API in Node watch mode, so backend changes are loaded automatically. To run only the watched API, use `npm run dev -w server`; `npm start` remains the production-style command without watching. If switching from an already running `npm start`, restart that API once to load the latest code.

The existing listener app stays in `web/`; `studio/` is a separate Angular application using Tailwind CSS 4, standalone OnPush components, signals and typed reactive forms. `server/studio/` separates HTTP routes, account/radio use cases and SQLite persistence. `libs/contracts/` contains the shared registration schema, country codes and public projection; applications never import each other's runtime code.

`libs/notifications/` (`@radialla/notifications`, Nx project `notifications`) provides app-wide toast notifications for the Angular apps. Any service or component injects `Notifications` and calls `success`, `error` or `info`. A single `<radialla-notifications />` outlet in the root component shows them in the bottom-left corner. Each one disappears after a reading time based on its length (4–12 s; errors stay at least 7 s), pauses while hovered or focused, and can be closed. The outlet takes `label` and `closeLabel` inputs for the app's language. Apps compile the library from source through a `paths` entry in their `tsconfig.json`. The library has its own Angular/Vitest specs, run by `node scripts/run-nx.mjs run notifications:test` and included in `npm test`.

`npm run build` builds both frontends through Nx. `npm start` serves the listener at `http://localhost:3000/` and Studio at `http://localhost:3000/studio/`. For development use `npm run dev:all` (API :3000, listener :4200, Studio :4201/studio/), or run `npm start`, `npm run dev`, and `npm run dev:studio` in separate terminals. `node scripts/run-nx.mjs show projects` lists the Nx projects; `node scripts/run-nx.mjs graph` opens the dependency graph. The launcher uses in-process plugins on Windows to avoid named-pipe length limits in OneDrive/non-Latin checkout paths. Nx Cloud is not enabled.

Owners can register/sign in and create up to five radio profiles with identity, description, genre, language, country, city, private contact/address, timezone, optional HTTPS website/logo URL, required numeric coordinates and explicit public-location consent. Profiles publish immediately in the public listener catalog/map. An optional stream link connects a broadcast the owner already runs elsewhere: a direct, public HTTP(S) Icecast/Shoutcast stream of continuous audio (MP3/AAC/Ogg). Playlist files (`.m3u`, `.pls`, HLS `.m3u8`), credentials in the URL, and localhost or private-network addresses are rejected; the API applies the relay's full public-address test to IP literals. With a stream, the public profile has `status: "broadcasting"` and its `streamUrl`, and listeners play it like a catalog station: HTTPS directly, HTTP through `/api/stream?station=radialla-<id>`, which resolves the saved URL on the server (never a client-supplied one). Now-playing metadata resolves the same way. The status means a stream is connected, not that it is reachable right now; failed playback uses the normal failover. If the owner changes or removes the stream, listeners already playing switch to the new stream or stop. Without a stream the profile stays `status: "not-broadcasting"` with `streamUrl: null`, and playback is disabled. Studio radios are never merged with catalog entries, even with the same name or stream. Audio uploads and scheduling are deliberately deferred. Only the authenticated owner can permanently delete their profiles, after a confirmation dialog. Public responses omit private contacts and addresses. Studio currently uses Georgian copy; the listener status/action strings cover its existing eight languages.

Public `/api/community-stations` responses are not cached. `/api/community-events` sends bounded server-sent event notifications on create/delete; the web refreshes the catalog on these events, browser reconnection, and returning to a visible tab. A minute refresh is the fallback if events are unavailable. Registered profiles remain separate from cached upstream/demo stations, so country refreshes cannot overwrite them and deletions remove them. Browser-local favorites and backend-independent listening remain available.

### Storage and deployment

Node **22.13+ in the 22.x series** is required for built-in `node:sqlite` without an opt-in flag. `STUDIO_DB_PATH` defaults to `data/studio.sqlite`. The API persists accounts, password hashes, expiring sessions and radio profiles. Passwords use salted asynchronous scrypt; only hashes of session tokens are stored. Sessions use HttpOnly, SameSite=Lax cookies, additionally Secure in production, and expire after seven days. JSON-only writes, origin checks, bounded requests, rate limits and owner checks protect mutation endpoints. Password reset and email verification are not implemented in this first version.

**Mount a persistent volume before hosting real user registrations.** Without one, every deploy replaces the container and deletes all accounts and radio profiles. On Railway, attach a volume to the API service with mount path `/app/data` and set `RAILWAY_RUN_UID=0`: Railway mounts volumes as root, while this image runs as the `node` user. When a volume is attached and `STUDIO_DB_PATH` is unset, the database is stored at `<volume>/studio.sqlite` wherever the volume is mounted. On Railway, the API logs a warning at startup if the database is not on the volume. With plain Docker, mount a volume at `/app/data` that the `node` user can write, or set `STUDIO_DB_PATH` to a writable volume path. Use one API service instance in this MVP: SQLite and in-process catalog notifications are not a shared multi-instance backend. Back up the database using SQLite-aware tooling. The Dockerfile builds and serves both apps.

Serve Studio from the same HTTPS origin as the API at `/studio/`, including when the listener is hosted separately on GitHub Pages. The listener's Studio link follows its configured `apiBaseUrl`. `STUDIO_ORIGIN` optionally allows the local Studio dev origin (`http://localhost:4201` by default); `WEB_ORIGIN` continues to allow the listener origin. Keep `NODE_ENV=production` in hosting to enable Secure cookies. Studio's `public/config.json` normally keeps an empty `apiBaseUrl` to use its own origin; cross-site cookie hosting is intentionally unsupported.

Framework references: [Nx with existing npm workspaces](https://nx.dev/docs/kb/adding-to-monorepo), [Angular typed forms](https://angular.dev/guide/forms/typed-forms), [Tailwind with Angular](https://tailwindcss.com/docs/installation/framework-guides/angular), [Node SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html).

## Local development

From the `radialla-web/` project root, using Node 22.13 or newer in the 22.x series:

```sh
npm ci
npm run dev
```

Open http://localhost:4200. Run `npm start` in a second terminal for automatic song metadata and HTTP station playback; the dev server proxies `/api` to port 3000 (restart the dev server after changing its proxy configuration). This works with the bundled demo catalog even without the API. Favorites and the most recent API catalog use browser localStorage, with an in-memory fallback if storage is blocked. Map viewport and favorite filters run locally. The web explorer docks its regions side by side: a collapsible station panel on the left, the map beside it and the player along the bottom edge. The panel includes a country selector and a local favorites filter. Up to 700px wide, the map sits above the panel and the panel scrolls as a whole; hiding the panel gives the map its space. On touch phones the player leaves out the volume slider, since the phone's own buttons set the volume. The orange accent and logo match the app. Leaflet uses OpenStreetMap for standard maps and Esri imagery/topography for other layers; these differ from native Apple Maps and do not provide 3D terrain. External map tiles require internet, while the station list and favorites continue working if tiles fail. Optional `latitude` and `longitude` fields place catalog stations on the map; entries without coordinates remain in the list. Demo coordinates are illustrative city locations. This is backend-independent behavior, not a fully offline PWA: a first page load still requires hosting and live audio requires internet. The demo fallback has fictional names/frequencies and no playable streams. The web client requests live Radio Browser data by country as the map moves; the iOS project is not involved. Real station UUIDs, coordinates and resolved stream URLs are retained; favorites stay local. Cached real stations remain available during refresh or network failure. The map groups nearby markers, and the list offers further rows in batches of 100. HTTPS streams play directly. HTTP-only stations play through the Node API at `/api/stream?station=<Radio Browser UUID>`, so the browser receives audio over the site’s HTTPS connection. This requires the API to be running; static-only hosting still supports direct HTTPS playback. Browser codec support and upstream availability still apply. The relay supports continuous audio (for example MP3/AAC/Ogg), not HLS or playlist rewriting. It resolves station UUIDs through Radio Browser, and Studio radio IDs (`radialla-<uuid>`) to their owner's saved stream, and validates public destinations on every redirect, without accepting client stream URLs. Listener disconnects cancel the upstream stream; connection timeouts and a 64-listener limit bound resources. Relayed audio uses server bandwidth.

For the complete production-style app:

```sh
npm run build
npm start
```

Open http://localhost:3000. The Node server serves Angular assets plus `/api/health`, `/api/stations` and `/api/map-points`. `npm test` runs the Node API tests and the Angular component tests (Vitest with jsdom, no real browser). The Node tests check the API, CORS, route/method boundaries, catalog normalization/mirror failover, retired audio-session events, ICY block parsing and metadata request safety. `npm run format:check` verifies source formatting; `npm run format` applies it. Unused TypeScript locals and parameters fail the build.

Configuration lives in `web/public/config.json`. `/` uses the same-origin API. Empty `apiBaseUrl` disables API access; an absolute HTTPS API URL allows separate hosting (set server `WEB_ORIGIN` to the exact frontend origin). Optional `shareBaseUrl` names the Node server used for Facebook station previews (for example a `share.radialla.ge` custom domain on Railway); it defaults to `apiBaseUrl`. Store URLs remain reserved configuration fields; no download buttons are currently shown. No Android application is implemented here.

### Git hooks

Run `npm run hooks:install` once per clone. It points git at the versioned `.githooks/` folder and turns on `fetch.prune`, so `git fetch` and `git pull` drop remote-tracking branches that no longer exist on GitHub. The `post-merge` hook runs after every merge or pull into `main` and deletes local branches that `main` already contains. It uses `git branch -d`, which never deletes unmerged work or a branch checked out in a worktree. It keeps branches that never got a commit of their own, such as a branch just created from `main`. Branches merged on GitHub with squash or rebase do not count as merged locally and stay. To delete pull request branches on GitHub after merging, turn on **Settings → General → Automatically delete head branches** in the repository.

`web/public/stations.json` remains a backend-independent demo fallback. Country counts and station details are requested directly from Radio Browser over HTTPS, with a bounded local cache. Radio Browser currently runs a single server, so a failed request is tried once more through `all.api.radio-browser.info`, which resolves to whichever servers it runs (the former `nl1` mirror no longer exists). See https://docs.radio-browser.info/ for the upstream API contract. Browser codec support and stream availability vary. The backend serves the bundled catalog and persistent Studio registrations through separate endpoints. The browser loads the upstream catalog independently of this server; creator profiles are merged separately.

## Railway deployment

The root `railway.json` uses the existing multi-stage Dockerfile and checks
`/api/health` before routing traffic to a deployment. Without a
`RADIALLA_SERVICE` variable, the Dockerfile builds the API image. The server already listens
on `0.0.0.0` and Railway's injected `PORT`. Deploy from the repository root,
not the `server` or `web` workspace directory.

1. In Railway, select **New Project → Deploy from GitHub repo** and choose
   `iibekaia/Radialla-web`, after the deployment configuration is pushed.
2. Keep the Free plan for the trial; do not upgrade to Hobby for this setup.
   Check the plan and remaining credits in the dashboard. Free credits are
   limited and do not guarantee an always-running service for the entire month.
3. Under the service's Networking settings, generate a public domain. Railway
   serves the Angular app and API together over HTTPS, so the bundled
   `apiBaseUrl: "/"` requires no change.
4. If the frontend stays on a separate host, set `WEB_ORIGIN` to its exact
   origin and configure that frontend's `apiBaseUrl` with the Railway HTTPS URL.
5. Verify `https://<generated-domain>/api/health` returns `{"status":"ok"}`,
   then open the root URL and check the catalog and playback.

Device pairing and remote controls are implemented in this web/API source;
deploying an older GitHub revision will not include them. The web automatically shows a QR
invite for an in-app scanner when the devices dialog opens. The iOS
scanner and playback integration still need to be implemented independently;
see [the pairing API contract](docs/device-pairing.md). The iOS project remains
independent. Audio relayed through `/api/stream` consumes hosting bandwidth;
direct HTTPS station streams do not pass through this server.

Railway configuration reference: https://docs.railway.com/config-as-code/reference.
Railway has deprecated config-as-code files. Existing ones keep working until
2027-01-01, and since 2026-08-28 services that never used one cannot adopt one. Before
2027-01-01, set the API's health check path (`/api/health`) and restart policy in
its service settings or Railway's Infrastructure as Code.

## Live broadcasting from Studio

Studio opens on a home page with the owner's radios in numbers and an
**ეთერში გასვლა** button; the sidebar lists every radio. Either opens a radio's
live page (`/radios/:id/live`), which broadcasts the microphone, with music if
they want it. The same page edits or deletes the radio; deleting waits until the
broadcast ends, and moving to another radio closes this one's page. Listeners on
radialla.ge hear it with an "On air now" badge on the station. There is no
recording and no schedule yet.

The music deck beside the stage plays songs from the owner's own computer:
picked or dropped files, played in order, with repeat. Files are never uploaded;
the list lasts as long as the page. In the browser, the microphone and the music
meet on one stereo bus (Web Audio) behind a limiter, and the broadcast records
that bus. The owner hears the music but not their own voice, so headphones keep
the music out of the microphone. The speaker button on the stage mutes the music
on the owner's side only; the broadcast is taken before it and is unchanged. The microphone can be muted, both channels have
faders, and while the owner speaks the music drops by about 12 dB, returning a
moment after they stop (ducking, which can be turned off).

The audio goes through a separate service, `broadcaster/`. It does not share a
database with the API.

1. Studio asks the API for a ticket with `POST /api/studio/radios/:id/live-ticket`.
   Only the owner gets one. The API returns a ticket signed with HMAC-SHA256 and
   valid for 60 seconds, plus the broadcaster's `wss://…/ingest` address.
2. Studio opens that WebSocket and sends the ticket as the first message, never
   in the URL. It then sends 250 ms `MediaRecorder` chunks of the mix at
   128 kbps: Opus in WebM or Ogg, or AAC in MP4 on Safari.
3. The broadcaster pipes the chunks through ffmpeg into stereo 128 kbps MP3. Every
   listener of `GET /live/radialla-<id>` gets the same stream.
4. The broadcaster sends a signed list of live radios to the API's
   `POST /api/live/status` on every change and every 20 seconds. The API adds
   `liveUrl` and `status: "broadcasting"` to the public profile and sends the
   usual catalog event. If no report arrives for 60 seconds, the API treats the
   radio as off air. Old and forged reports are ignored.
5. The listener plays `liveUrl` directly, ahead of any saved `streamUrl`.
   Listeners already playing switch over when a broadcast starts or ends.
   Now-playing returns no song while a radio is live.

`libs/live-protocol` signs tickets and status reports with the shared secret.
It is server-only: the architecture check fails if browser code imports it.

Limits: 3 broadcasts at once, one per radio, 50 listeners per broadcast, and 4
hours per broadcast. A broadcast also ends after 15 seconds without audio or
when the Studio tab closes. Listeners that fall too far behind are dropped.
Listeners hear the audio a few seconds late. Run one broadcaster instance only.

| Service     | Variable          | Value                                                                                      |
| ----------- | ----------------- | ------------------------------------------------------------------------------------------ |
| API         | `LIVE_SECRET`     | Random text, 32 characters or more. The same value on both services.                       |
| API         | `BROADCASTER_URL` | The broadcaster's public HTTPS origin, for example `https://<broadcaster>.up.railway.app`. |
| Broadcaster | `LIVE_SECRET`     | The same value as on the API.                                                              |
| Broadcaster | `STUDIO_ORIGINS`  | Optional. Comma-separated Studio origins; default `https://studio.radialla.ge`.            |
| Broadcaster | `API_URL`         | Optional. Default `https://radialla-web-production.up.railway.app`.                        |
| Broadcaster | `FFMPEG_PATH`     | Optional. The Docker image already installs ffmpeg.                                        |

Without `LIVE_SECRET` and `BROADCASTER_URL`, the API logs a warning. Going live then
answers `503 liveUnavailable`, and everything else works as before. In local
development both services default to a shared development secret, so
`npm run dev:all` (API :3000, broadcaster :3100) works without settings. Local
broadcasting needs `ffmpeg` on the `PATH`.

To deploy the broadcaster on Railway:

1. In the existing project, choose **Create → GitHub Repo** and pick this
   repository again. This adds a second service. Leave its Root Directory empty,
   because the image needs the root lock file.
2. Add the variables `RADIALLA_SERVICE=broadcaster` and `PORT=3100`, plus the
   broadcaster variables above. Both services build the root `Dockerfile`.
   `RADIALLA_SERVICE` picks its final stage: `api` (the default) or
   `broadcaster`, which installs ffmpeg and skips the Angular build. Railway
   ignored `RAILWAY_DOCKERFILE_PATH` for this repository and kept building the
   root `Dockerfile`, so do not use it. The broadcaster answers both `/health`
   and `/api/health`, so the root `railway.json` health check passes if Railway
   applies it to this service too.
3. Deploy, then generate a public domain for port 3100 under **Networking**. It
   needs no volume. The build log should show `apt-get install` for ffmpeg and
   no `npm run build`.
4. On the API service, set `LIVE_SECRET` and `BROADCASTER_URL`, then redeploy it.
5. Check that `https://<broadcaster>/health` returns `{"status":"ok","live":0}`.
   Then go live from Studio and open the radio on radialla.ge.

The broadcaster uses almost no CPU while nobody is live. Each listener receives
128 kbps, about 58 MB per hour of listening.

## Device pairing

Open the devices button beside the language picker: the QR appears automatically.
A compatible Radialla mobile client scans it inside the app and joins through
the API. No manual code entry or generation button is shown. Expired QR invites
refresh automatically while the dialog remains open. Pairing does
not require an account or matching Wi-Fi networks. The web is the audio receiver;
the paired phone controls station selection, playback and map navigation.
Legacy playback claims are harmless no-ops. The native controller must stop its
local audio when entering controller mode, as described in the pairing contract.

The web receives paired-device updates through an authenticated WebSocket at
`/api/pairing/socket`, with heartbeats and automatic reconnect. Hosting proxies
must forward WebSocket Upgrade requests. HTTP commands and the legacy native
`/api/pairing/wait` endpoint remain compatible; the web never polls for updates.
Network loss and OS/browser suspension can delay delivery. Pairing
failure leaves normal radio playback, demo catalog and local favorites usable.
Invites are single-use and expire after five minutes. There are at most four
credentials per group; the server bounds groups, listeners and request rates.
Credentials are stored separately from favorites and scoped to the API base.
Blocked storage supports the current page session only.

The initial Free deployment stores groups in server memory and requires one
service instance. A restart/redeploy or 24 hours without API activity expires
pairing, and clients must pair again. Persistent pairing and multi-instance
deployment require a shared store. **Disconnect this device** revokes its
credential; other tabs using that credential are disconnected as well.

## Unavailable station fallback

When playback reports a terminal `streamError`, the explorer waits three seconds and tries the next playable station in the current filtered/visible list. Existing reconnect attempts run first for an interrupted established stream. A failure chain skips stations already attempted and stops when no alternative remains. Successful playback clears the failure history. Manual play/pause, station selection or map/country browsing cancels the pending switch. Browser autoplay denial, loading and paused states do not trigger fallback. HTTP stations are candidates only when the configured API relay and a valid station UUID are available.

## Favorites

Favorites stay in this browser's localStorage and update live in other open tabs. Clearing site data clears favorites. Newly synced Radio Browser station IDs are resolved against the catalog with bounded requests and an in-memory fallback when storage is unavailable.

## Station sharing

Use the player's Share station button to choose Facebook or X (Twitter), or copy the station link. Facebook and X open their composers in a new tab; publishing remains a separate action there. X receives the station name as post text. Shared links open the sharer's language page (`/ru/?station=…`), so link previews show that language's title and description.

Facebook builds its preview only from the linked page's tags, and the static site gives every station the same generic title. When an API server is configured, the Facebook link therefore points to the server's preview page `/s/<language>/?station=<id>&name=<slug>` (`server/http/share-page.mjs`). It carries the station's verified name (`Hereti FM · Radialla`, from the bundled catalog or a cached Radio Browser UUID lookup, never from the URL), the language page's translated description and the preview image, is marked `noindex`, and sends visitors on to the same station on the site (`WEB_ORIGIN`, or `siteUrl` when given to `createApp`) by script, which crawlers do not run. Unknown stations keep the generic title. Without an API server, Facebook receives the direct link. If clipboard access is blocked, a selectable link appears in the player. Links use `?station=<station ID>` and preserve the hosting path, so they also work on static hosting. Opening a link selects that station, ahead of the last-played station and location-based autoplay; press Play to listen. The app checks the local/demo catalog first and resolves uncached Radio Browser UUIDs directly without the Node API. Unavailable links show a message and leave browsing usable. A manual station or map selection takes priority over an unfinished link lookup.

## Keyboard and media keys

When focus is not in a text field, a list, a map or a button, Space or K plays and pauses, ArrowRight or N selects the next station, ArrowLeft or P the previous one, and M mutes. Next and previous need at least two visible stations. Operating system media keys, lock screen and headset controls show the current station or track and can play, pause, and skip stations; the browser hides skip controls when only one station is visible.

## Floating player

Browsers supporting automatic Document Picture-in-Picture can move the existing player into an always-on-top window when switching tabs during playback. Station selection, metadata, volume and playback stay synchronized. Back to tab focuses the original tab and restores the player; closing the floating window restores the player without stopping audio. Unsupported browsers keep the regular player. There is no manual floating-player launch button.

The player registers the Media Session `enterpictureinpicture` action for automatic opening while playing when switching tabs. The browser controls eligibility and permission; automatic opening cannot be guaranteed on every browser or visit. In desktop Chrome, allow Automatic picture-in-picture in the site's permissions if prompted. Automatic windows close on returning to the tab. HTTPS (or localhost) is required. No camera, microphone or extension is needed.

References: https://developer.chrome.com/blog/automatic-picture-in-picture-media-playback and https://developer.chrome.com/docs/web-platform/document-picture-in-picture.

## Viewport-based live catalog

The browser requests the lightweight Radio Browser `/json/countrycodes` summary instead of paging through the worldwide station catalog. At wide zoom the map shows where stations actually broadcast from (see below); without the API it falls back to live country entry counts at capitals, which are country summaries rather than counts at that exact location. Selecting a country or moving into a closer map area loads that country's live station list, retaining original UUIDs, streams and coordinates. New stations do not require a build, deployment or regenerated files. Even countries with no previous stations are represented geographically and become discoverable after their count changes.

Country-count freshness lasts five minutes; country-detail freshness lasts fifteen minutes. A count change invalidates that country's details earlier, even when its old cache is still fresh. While the page is visible, a minute timer checks whether refreshes are due; returning to the tab also checks. Expiry works within the same open page, not just after a reload. Upstream updates and mirror propagation still affect when a newly submitted station becomes available.

Movement waits 350 ms, requests at most two countries concurrently, and aborts countries no longer needed. Cached countries appear immediately. Failed requests retain existing data and stop until a later refresh/navigation retries. Country responses replace their previous rows, so removed entries do not accumulate. Favorite IDs and the separate last-played station preference remain local and unchanged. The localStorage cache targets 3 MB, prioritizes favorite/last-station metadata and recently used countries, and migrates older array/static-snapshot caches as stale data requiring live revalidation.

### World overview positions

The browser never pages through the worldwide catalog itself: that would be roughly 70 MB of uncompressed Radio Browser JSON in over 200 requests per visit, and most entries have no coordinates anyway. Instead the Node API builds one shared index at `/api/map-points`: it requests only stations with coordinates (`has_geo_info=true`, about 17,000 of roughly 58,000 entries), rounds positions to about 1 km and merges stations in the same place. The result is about 130 KB (about 50 KB gzipped) and carries no station identities, names or streams.

The server warms the index at startup and rebuilds it lazily at most hourly, keeping the last good index when Radio Browser fails and retrying no sooner than five minutes later. Responses are gzipped, cacheable for 15 minutes and support `ETag` revalidation; before the first build completes the route answers `503`. The browser loads the index in the background after startup and refreshes it hourly.

At overview zoom, positions are grouped on a screen grid; selecting a group zooms in, and the closer view loads full country lists as before. Stations without coordinates remain a dashed country summary beside the capital (the live country count minus located stations); selecting it loads that country. Without the API, or until the index arrives, the map keeps the capital-count overview, so static hosting and the demo fallback still work.

Some catalog entries carry coordinates in another part of the world (a station listed under Niger but pinned to Yakutsk). `web/src/app/shared/stations/country-area.mjs` compares every position with its station's country: when it lies more than about 1° outside, the country wins and the station is placed at the capital like one without coordinates, in the overview, the closer view and the lists alike. The check uses the bundled country boxes plus outlying islands (Canaries, Azores, Galápagos…) and overseas territories, so a position just across a border, or inside a neighbour that overlaps the box, is still accepted.

There are no bundled country station files. The small `country-regions.json` contains geographic bounds only, generated from [Natural Earth admin-0 geometry](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson), including multipart countries such as Alaska/Hawaii. Countries absent from that map use the existing bundled country bounds. This geography selects candidate countries without relying on old station positions. Geographic boxes can overfetch nearby countries. Country selection always fetches that country's full live catalog, including missing-coordinate stations placed at capitals. Cached data and the bundled demo remain usable when the API is unavailable.

To regenerate geographic bounds (not radio data): `python3 scripts/generate-country-regions.py /path/to/ne_110m_admin_0_countries.geojson`. To try locally: `npm run build`, then `PORT=4301 npm start` and open http://localhost:4301. Local changes do not publish automatically.

## Analytics consent

Microsoft Clarity (project `zmdtnmucu9`) loads only after a visitor accepts the small banner shown at the bottom of the map; nothing is loaded until a choice is made, and every country sees the same question. The choice is stored in `localStorage` as `radialla.analyticsConsent` (`granted`/`denied`, kept in memory for the visit when storage is blocked) and syncs across tabs. Accepting injects the Clarity tag and sends `clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' })`; declining later in the same page sends `analytics_Storage: 'denied'` plus `clarity('consent', false)` to erase Clarity cookies, and the tag is not loaded on later visits. The "Analytics settings" link at the foot of the station panel reopens the choice. Consent logic lives in `web/src/app/core/privacy/`; the banner in `web/src/app/features/privacy/`. Static Open Graph/Twitter tags in `web/src/index.html` describe the site; per-station link previews are not possible on static hosting.

The public Privacy Policy is an Angular page at `/privacy/` and `/<language>/privacy/`. Its component lives in `web/src/app/features/privacy/` and reads every heading and paragraph through the existing `LocalizationService` from `core/localization/locales/*.json`. The existing language picker updates the policy, title and return link immediately. The station panel's footer and the consent banner open the policy in the displayed app language in a new tab so playback continues. Angular Router loads the policy separately from the explorer, so opening it does not initialize the map, catalog or player. The SEO generator writes Angular entry pages for direct links on static hosting and includes them in the sitemap. Update the locale strings and the component revision date when data practices change.

## Current song information

While playback is active, the bottom player requests `/api/now-playing?station=<Radio Browser UUID>` immediately, then 20 seconds after each response. The API resolves the UUID through Radio Browser (a Studio radio ID through its saved stream) and reads a bounded sample of ICY metadata from the stream. It shares cached lookups for 20 seconds and limits concurrent reads. Stream destinations and redirects must resolve to public IP addresses; client-supplied stream URLs are not accepted. Pausing, playback failure or changing stations clears the displayed track and cancels frontend requests.

The artist/title line appears only when metadata is available. Unsupported streams and failures leave the ordinary playback status. This version reads Icecast/Shoutcast ICY `StreamTitle`, with UTF-8 and Windows-1252 fallback; HLS ID3, Ogg tags, broadcaster-specific APIs and audio recognition are not implemented. Updates may lag the audible song because of station buffering and polling. Standalone frontend hosting still works for catalog/favorites/playback, but requires the Node API for this feature.

## GitHub build → Render hosting

### GitHub Pages frontend

With repository Settings → Pages → Source set to GitHub Actions, successful main-branch builds also publish the Angular frontend to GitHub Pages. The workflow can be started manually from Actions → Radialla platform → Run workflow on `main`. Set the custom domain to `radialla.ge` in Pages settings and enable Enforce HTTPS after DNS validation and certificate issuance.

The Pages artifact sets `apiBaseUrl` to `https://radialla-web-production.up.railway.app`, connecting `radialla.ge` to the Railway Node API for device pairing, HTTP-only station relay and current-song metadata. The Docker image allows `https://radialla.ge` through `WEB_ORIGIN` by default; if Railway has an explicit `WEB_ORIGIN` variable, set it to that same origin because service variables override Docker defaults. Direct HTTPS stations, the catalog and local favorites remain available without the API. The normal build artifact and Docker image retain their same-origin API configuration. This Pages build targets the root of the configured custom domain; Railway's free public domain needs no custom-domain upgrade.

### Full application on Render

`.github/workflows/web.yml` verifies PRs; main-branch pushes also build a Linux Docker image and publish it to `ghcr.io/<lowercase-owner>/radialla-platform` with latest and commit SHA tags. GitHub Actions performs the build; Render runs the image.

1. Push this independent project to its configured `origin` repository (`iibekaia/Radialla-web`).
2. After the first successful workflow, create a Render Web Service using Existing Image and `ghcr.io/<owner>/radialla-platform:latest`. For a private package, configure a Render registry credential with `read:packages` permission. Choose a region close to listeners, for example Frankfurt when offered. Set the health check path to `/api/health`.
3. Save the Render deploy hook as the GitHub Actions secret `RENDER_DEPLOY_HOOK`. Later successful image builds trigger this hook. The hook response starts deployment; it does not certify successful rollout. Check Render deployment status and `/api/health` after rollout.
4. Connect your domain in Render and apply its provided DNS records. HTTPS terminates at Render. `PORT` is supplied by the host. Choose a paid always-on service for a public launch; check current compute/bandwidth pricing before purchase.

For manual Docker checks: `docker build -t radialla-platform .` then `docker run --rm -p 3000:3000 radialla-platform`.

References: https://render.com/docs/deploying-an-image and https://render.com/docs/web-services.

## Verification limits

The production Angular build (with initial-bundle and component-style budgets), Angular component tests (jsdom, not a real browser) and API integration tests (including audio relay bytes, upstream failures and disconnect cleanup) are the local checks. Docker image publication, hosted deployment, store destinations, individual stream availability and broad device QA require separate verification. The iOS build requires full Xcode; Command Line Tools alone cannot compile the existing targets.

## Search engines

`npm run build` runs `web/scripts/generate-seo-pages.mjs` after `ng build`. It writes one indexable page per interface language (`/en/`, `/ka/`, `/ru/`, `/uk/`, `/zh-hans/`, `/ko/`, `/hy/`, `/tr/`) next to the root page, plus the sitemaps. Each page has its own translated title and description (`seoTitle`/`seoDescription` in the locale files), a self-referencing canonical URL, hreflang alternates for every language with English as `x-default`, Open Graph/Twitter tags with a 1200×630 preview image (`web/public/og-image.png`, generated on Windows by `scripts/generate-web-images.ps1` from `radio-logo.png`, which also writes the 5 KB `radio-logo-128.png` the page shows instead of the 600 KB source), schema.org JSON-LD (WebSite, Organization, WebApplication) and a localized loading screen inside `<app-root>`, which Angular replaces when it starts. The page's text (description, `seoAbout`, stations, language links) is in `<section id="page-guide">` next to `<app-root>`, so starting the app does not remove it: `web/src/app/features/stations/page-guide.component.ts` shows it at the end of the station list while the page still shows what it was built about. Search engines index the page as it is after the app has started, so text that is only in `<noscript>` does not count; that fallback has just the main heading and the country list, which the app shows itself. The root `/` repeats the Georgian page, names `/ka/` as its canonical address and keeps automatic language detection; its canonical address does not follow the detected language, because search engines visit mostly from the US. For returning visitors, a small inline script switches the root loading text to the saved language, or else to the language the root page last showed (`radialla.displayedLanguage`), before Angular starts. A language page opens the app in its language ahead of saved or automatic choices; choosing another language there updates the URL. Edit SEO tags through the locale files and the generator, not `index.html`.

The generator also writes a country page for every language and every country that Radio Browser lists stations for: `/<language>/radio/<country slug>/`, for example `/ka/radio/georgia/` or `/tr/radio/armenia/` (slugs come from the English country name, `web/src/app/core/routing/country-page.mjs`). Its title and description name the country in the page's language (`seoCountryTitle`/`seoCountryDescription`; a language's own country has `seoLocalCountryTitle`, for example "ქართული რადიო ონლაინ" for `/ka/radio/georgia/`), its hreflang alternates are the same country in the other languages with English as `x-default`, and its JSON-LD is a CollectionPage inside a BreadcrumbList. The build asks Radio Browser for its country counts once; if that fails locally, or `SEO_OFFLINE` is set, it writes a page for every country. Without JavaScript, every home page lists its language's country pages by name. The app opens a country page on its country. On a language page, choosing a country moves the address to that country's page and clearing it moves back; the root page keeps its address. The title and description follow the chosen country (`web/src/app/core/routing/page-route.service.ts`). See `docs/seo-plan.md` for the comparison with Radio Garden and the next phases.

Each country's 100 most-played working stations on Radio Browser also get a station page, in English and in the country's own interface language when it has one (Georgia: `en` and `ka`): `/<language>/radio/<country slug>/<station slug>-<first 8 ID digits>/`, for example `/ka/radio/georgia/რადიო-ფორტუნა-radio-fortuna-b806f342/` (`web/scripts/seo-stations.mjs`). Its title and description name the station and country (`seoStationTitle`/`seoStationDescription`), its JSON-LD is an ItemPage about a RadioBroadcastService (frequency, languages, genres, logo, website) inside a three-level BreadcrumbList, and `<meta name="radialla-station">` carries the full station ID. The page's guide shows the station's facts and links to its country and to the 20 stations after it by name, wrapping round, so every station page is linked from as many others; country pages list all their station pages by name. Sorting by name rather than popularity keeps a page unchanged until its stations change. The app opens a station page on its country and station and keeps the address until another station or language is chosen, which moves it to the country page. The build asks again after 5 and then 20 seconds when Radio Browser stalls on the country counts or on a country's stations, logging each retry (`web/scripts/retry.mjs`). In CI (`CI` set, `SEO_OFFLINE` not), the build fails rather than publishing without country or station pages when Radio Browser still does not answer; locally it warns and writes fewer pages.

The rendered app keeps the same signals for crawlers that run JavaScript. Radio Browser's `robots.txt` turns every crawler away and ours keeps them out of `/api/`, so a crawler never gets a station list from either. The build therefore also writes the site's own copy of the catalog, `catalog/countries.json` (counts) and `catalog/<code>.json` (the stations that have pages), and the app shows it until Radio Browser answers, or instead of demo mode when it does not (`static-catalog.mjs`, `CatalogService`); visitors see a country's list sooner too. The one `<h1>` names the page's topic: "Radialla" with the tagline in the header on a home page, the station list's heading ("Georgia radio stations", `stationsInCountry`) once a country is chosen, and the player's station name on a station page; the others become a paragraph or an `<h2>` (`PageRouteService.topic`). Below the station list, "Radio by country" lists every country with stations as an `<a href>` to its country page in the interface language (`web/src/app/features/stations/country-browser.component.ts`); a plain click chooses the country in place, while a middle, Ctrl or Cmd click opens the page. The country menu above the list shows the same station counts beside the names; its search and the chosen value use the name alone. When the app moves the address or the language, it rewrites the canonical URL, `og:url` and hreflang alternates the way the build writes them for that page (`pageLinks` in `country-page.mjs`, checked against the generator by `web/scripts/seo-pages.test.mjs`). A station page keeps its built links until it is left; the root page keeps its own until a country is chosen, and `404.html` has none.

`sitemap.xml` is a sitemap index of `sitemap-pages.xml` (language and privacy pages; not the root, whose canonical address is `/ka/`), `sitemap-countries.xml` and one `sitemap-stations-<language>.xml` per language (split at the protocol's 50,000 URLs), so Search Console reports each group on its own (`web/scripts/seo-sitemap.mjs`). A page's `lastmod` is the time of the deployment that last changed its tags or text, not of the latest build: the build fingerprints what it writes for each page, reads the deployed `sitemap-state.json` (each page's fingerprint and lastmod) and keeps the earlier date for an unchanged fingerprint, then publishes the new record. Without a deployed record (the first deployment, the site not answering, or `SEO_OFFLINE`) every page counts as changed. The build log counts the new, changed and removed pages.

`web/public/robots.txt` allows every crawler, keeps bots out of `/api/` (relay bandwidth) and points to the sitemap index. The Node server serves `/xx/` from `xx/index.html`, redirects `/xx` to `/xx/` and answers unknown addresses with `404.html` and status 404, like GitHub Pages. The generator writes that `404.html`: English, `noindex`, without canonical URL or structured data, with links to every language page and the English country pages for crawlers. It still starts the app, which opens the country an old station address names and moves the address to a page that exists (`/en/radio/georgia/gone-12345678/` → `/en/radio/georgia/`). After each GitHub Pages deployment, CI submits the pages that are new, changed or removed since the previous deployment (from `sitemap-state.json`) to IndexNow (Bing, Yandex, Naver, Seznam and other participating engines) in batches of 10,000, the protocol's limit, using the public key file in `web/public/`; a failed submission marks that step but does not fail the deployment.

Google does not use IndexNow. Ownership verification is a one-time manual step for the site owner:

1. [Google Search Console](https://search.google.com/search-console): add a Domain property for `radialla.ge` (DNS TXT verification), then submit `https://radialla.ge/sitemap.xml`.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters): import the site from Search Console (Bing also feeds Yahoo, DuckDuckGo and Ecosia).
3. Optional: [Yandex Webmaster](https://webmaster.yandex.com/) for Russian-speaking visitors and [Naver Search Advisor](https://searchadvisor.naver.com/) for Korea, each with the same sitemap.

## Interface languages

The language menu on the map, labelled with the language in use, selects English, Georgian, Russian, Ukrainian, Simplified Chinese, Korean, Armenian or Turkish, matching the iOS language set. Existing app translations were copied into independent web dictionaries, with additional browser-specific strings. No iOS files are required at build time or runtime.

Manual language selection is saved under `radialla.language` and takes priority over automatic detection. Automatic mode looks up the visitor's country through https://api.country.is/ using their network IP, including on static GitHub Pages and in fresh incognito sessions. GE, RU, UA, CN, KR, AM and TR select Georgian, Russian, Ukrainian, Simplified Chinese, Korean, Armenian and Turkish respectively. All other countries, unavailable lookups and the initial pending state use English, regardless of browser language. The lookup runs once per page session when automatic mode is needed, without cookies, a referrer or GPS coordinates, and times out after four seconds. It does not require location permission. VPNs and proxies can change the detected country; this is approximate IP geolocation rather than iOS GPS reverse geocoding. The country lookup is shared with catalog startup; a manually selected language is retained when it completes. Country detection is not saved as a manual preference. Changes update visible status/error messages, map labels, document language/title, counts and country names without restarting playback. Country translations use catalog country codes; station/song names and broadcaster text remain original. If storage is unavailable, the choice works for the current session. Language preference changes from other tabs are observed.

The player remembers the last successfully played station in browser localStorage (`radialla.lastStation`). On the next visit it restores that station immediately and attempts playback after configuration is ready, ahead of location-based station selection. The saved station remains available when catalog refresh fails; refreshed catalog data is preferred when available. Browser autoplay restrictions still apply. Corrupt or blocked storage falls back to the normal station selection.

The station panel includes a localized country selector with 250 countries and territories, bundled for offline availability. Selecting a country filters stations and fits its map bounds; clearing the selection shows all countries in the current map area and resets the map to the world view. Country names and coordinates are derived from [mledoze/countries (ODbL)](https://github.com/mledoze/countries); map bounds are from [sandstrom/country-bounding-boxes (public domain)](https://github.com/sandstrom/country-bounding-boxes), with approximate local bounds for smaller territories absent from that dataset.

## Code structure

- `app.component` composes the header, map, station panel and mini player.
- `station-panel.component` owns the list UI and pagination; `mini-player.component` owns playback presentation, loading and equalizer styles.
- `explorer.service` coordinates catalog filters, selection, map browsing and autoplay. Pure selection/queue rules live in `station-selection.mjs`.
- `station-map.component` owns Leaflet navigation. `station-markers` renders groups and labels, `map-location-controller` manages location permissions and request lifetimes, and `map-layers` holds tile configuration and focus zoom.
- Core domains own their services, pure rules and persistence adapters in separate files. Catalog caching lives with catalog loading; favorites state and persistence live with favorites; playback owns volume and last-station persistence. Moving these files does not change localStorage keys or stored formats.
- `shared/ui` owns reusable presentation, including station-image loading/fallback state. It does not import application services. The language picker belongs to the settings feature; translation and preference services stay in core localization.
- `server/app.mjs` is the composition root for HTTP routes and injected providers. `server/http/static-files.mjs` serves assets and language pages without mixing filesystem handling into API routing.
- Server `public-stream.mjs` validates public network destinations, `station-stream.mjs` resolves catalog IDs, `icy-metadata.mjs` parses stream metadata, and `stream-metadata.mjs` coordinates metadata caching/polling. The audio relay remains in `stream-relay.mjs`. Server `catalog/map-points.mjs` builds the shared world-overview position index; the web decoder lives in `core/catalog/map-points.mjs`.

Run `npm run build`, `npm test`, and `npm run format:check` after refactoring. `npm test` runs architecture checks, all Node tests and Angular component tests. `npm run test:node` runs only Node tests; `npm run test:node -- web/src web/scripts` limits these to the frontend and SEO tooling. Test discovery uses explicit source directories and never traverses agent worktrees, node_modules or build output.

### Folder layout

```text
web/
  src/app/
    app.component.*     Application shell
    core/               Shared application capabilities, grouped by domain
      catalog/          Radio Browser, viewport loading and catalog cache
      favorites/        Favorite state, storage and catalog lookup rules
      localization/     Translation, dictionaries and language preference
      pairing/          Pairing client, protocol, QR payload and credentials
      playback/         Audio, metadata, failover, volume and last station
      privacy/          Analytics consent and Clarity adapter
      sharing/          Station links and native/clipboard sharing
    features/           User-facing views and their controllers
      explorer/         Filters, selection and autoplay facade
      map/              Leaflet, layers, markers and geolocation
      pairing/          Device-pairing dialog
      player/           Mini player, PiP and keyboard controls
      privacy/          Consent banner and settings button
      settings/         Settings controls and language picker
      stations/         Station list, pagination and favorites transfer UI
    shared/             No dependencies on core or features
      data/             Bundled countries and map bounds
      models/           Station model
      stations/         Pure coordinate/viewport/record rules
      ui/               Icons and station images, including image fallback
  scripts/              Build-time SEO generation and its Node tests
  public/               Served assets, demo catalog and crawler files
server/
  app.mjs, index.mjs    Composition root and server entry point
  http/                Static file adapter and language-page redirects
  catalog/             World-overview position index
  streaming/           Public stream access, catalog lookup and audio relay
  metadata/            ICY parsing and metadata provider
  pairing/             Pairing coordinator, HTTP routes and WebSocket adapter
  tests/               Server API and streaming tests
tests/integration/     Client/server contracts (map index and pairing)
scripts/               Data maintenance, architecture check and Node test runner
docs/                  Technical documentation (including the pairing protocol)
```

Frontend Node tests (`*.test.mjs`) live beside the domain they exercise; Angular component tests (`*.spec.ts`) live beside their component. Cross-application contract tests belong in `tests/integration/`, not in either application's unit tests. Server API tests remain in `server/tests/` because they exercise the assembled HTTP server.

### Architecture rules and design patterns

This is a feature-oriented, layered application, not an implementation of every design pattern. Existing `.component`/`.service` filenames are retained consistently. The structure follows the [Angular style guide](https://angular.dev/style-guide), [Angular 21 dependency injection](https://v21.angular.dev/guide/di) and [Node 22 test runner](https://nodejs.org/download/release/latest-v22.x/docs/api/test.html). No framework upgrade is needed for this organization.

| Concern               | Pattern and boundary                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| View composition      | Standalone components render UI and call a feature facade or core service. Feature components may compose other feature components.                                               |
| Explorer coordination | `ExplorerService` is a facade coordinating selection, filters and autoplay; pure selection rules stay in `station-selection.mjs`.                                                 |
| State                 | Angular signals/computed values derive UI state. Favorites and consent expose readonly signals so callers use their persistence-aware commands.                                   |
| Dependencies          | Angular `inject()` supplies shared services. Server factory parameters and browser controller parameters allow test doubles without global monkey-patching.                       |
| External systems      | AudioSession, PairingClient, PiP, Clarity and static-file handlers adapt browser/network/filesystem APIs behind focused interfaces.                                               |
| Persistence           | Domain-owned adapters validate/read/write localStorage and preserve in-memory/demo fallback. Components do not implement storage schemas.                                         |
| Pure rules            | Parsing, deduplication, geometry and scheduling helpers stay framework-independent and run in Node tests. `.d.mts` declarations next to `.mjs` files supply TypeScript contracts. |

`npm run check:architecture` parses runtime imports and exports with the web workspace's TypeScript compiler. It rejects unresolved relative imports, circular imports, UI components in `core`, `shared` imports of `core`/`features`, `core` imports of presentation, and frontend/server runtime imports across application boundaries. It runs inside `npm test`, including CI. Core domains may depend on each other where a use case requires it, but dependencies must remain acyclic. Shared UI can use its own presentation services and shared models/data.

The check enforces module boundaries, not a proof of SOLID compliance, security, performance or every browser lifecycle path. Catalog orchestration and Leaflet rendering remain the largest modules; split them further when a concrete responsibility or test seam warrants it. Avoid adding generic repositories, event buses, barrel exports or a new state framework solely to satisfy a pattern checklist. Deployment, live stream availability and broad device QA still require the checks described under Verification limits.

Country names for all 250 country/territory entries are in `web/src/app/core/localization/country-names/<language>.json`, one file for each of the eight supported languages. The dropdown and station country labels use them instead of relying on browser `Intl.DisplayNames` locale support. Regenerate from Node ICU/CLDR with `node scripts/generate-country-names.mjs`.

Only English text and country names are in the main bundle; each other language's locale file and country names are lazy chunks of about 8 KB transferred (`web/src/app/core/localization/language-data.ts`). The app waits for the chosen language before its first render, behind the page's prebuilt loading screen, and on a language switch keeps showing the previous language until the new one has loaded (`LocalizationService.textLanguage`), so the interface never mixes in English. A language that fails to load shows English. The initial bundle budget in `web/angular.json` (720 kB warning, 820 kB error) keeps the main bundle from growing back.

Country selection is a temporary map filter: a manual pan or zoom removes the country restriction without resetting the viewport. Countries with no loaded stations show a localized empty state and an All countries action. While the catalog is still loading, the panel indicates that loading is ongoing instead of reporting a country as unavailable.

Stations without usable coordinates are placed approximately at their country's capital (or administrative seat for territories), while their original catalog coordinates remain untouched. Capital names appear in marker tooltips; shared markers open a station picker. The four uninhabited areas without a capital retain an approximate area placement.

Capital/admin-seat coordinates are bundled from [GeoNames cities15000 (CC BY 4.0)](https://download.geonames.org/export/dump/) with [REST Countries](https://github.com/restcountries/restcountries/blob/master/src/main/resources/countriesV3.1.json) coordinates for IO and TK. To refresh, run `python3 scripts/generate-country-capitals.py /path/to/cities15000.zip /path/to/countriesV3.1.json`. Country focus bounds include the capital so approximate markers remain visible. No external geocoding service is needed at runtime.

## Discovery, inactivity pause and radio passport

The station action bar opens dialogs for favorites and the radio passport. Discovery runs directly from its button, showing a local spinner while searching. Catalog loading, favorite lookups and device pairing also keep their loading indicators local. Playback connection keeps its spinner on the play button. The main station list remains in place. Discovery selects a country uniformly, then a playable station, or stays within the selected country. The chosen station plays and the map zooms to its location. The last 20 discoveries are avoided while alternatives exist; up to three countries are tried per request. Country catalog failures use cached stations. Normal playback failover handles unavailable streams. Manual playback or browsing cancels a pending discovery.

Playback pauses automatically after 30 minutes without pointer, keyboard, wheel or touch activity on the site. Only then a dialog offers Continue listening or Discover to play a random station; dismissing leaves playback paused. Returning from browser suspension checks the wall-clock deadline. There is no timer button or duration setting.

The radio passport dialog shows country badges, initially gray and alphabetically sorted in the selected language. Successful playback unlocks a country's badge and increments its count when switching stations (resume/reconnect of the same station does not increment). Heard countries lead by descending count, with alphabetical ties; unheard countries remain alphabetical. Counts stay in this browser, with in-memory fallback when storage is blocked. Existing favorites remain independently available in their dialog. First-time country listens also queue an six-second badge notification with a quiet two-note cue (silent when muted), no close button, and automatic dismissal. Passport and notifications use locally bundled illustrated Twemoji SVG flags (CC BY 4.0), with attribution in the passport and web/public/flags. Refresh assets with node scripts/sync-passport-flags.mjs.

A page reload focuses and zooms to the last playable station. Playback resumes only if that station was playing in this tab before reload (sessionStorage), subject to browser autoplay permission; paused sessions stay paused. Clicking any passport flag closes the dialog and navigates to that country using the normal country-selection behavior.
