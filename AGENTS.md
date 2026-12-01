# radialla-web development conventions

- Keep Angular presentation, data access, local storage and playback in separate focused files.
- Group core services, pure rules and persistence adapters by domain; keep components in features or shared/ui.
- Keep shared independent of core/features, and core independent of presentation. Runtime web/server code must not import each other.
- Colocate frontend Node tests with their domain and Angular specs with their component. Put client/server contract tests in tests/integration.
- Preserve backend-independent demo/catalog fallback and local favorites.
- Run `npm run build` and `npm test` after changes.
- Keep this project independent of the radialla iOS project.
