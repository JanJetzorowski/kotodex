# kotodex

Japanese learning PWA (private, non-commercial): free tabs, endless modes, speed runs, a
collectible dex. Offline-first, runs from the iPhone home screen. Plan: see `CLAUDE.md`.

```bash
npm install
npm run dev        # dev server (no service worker)
npm test           # unit tests (matcher, progress, selection)
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ incl. service worker (offline test)
npm run icons      # regenerate PWA icons
```

Deployment: `.github/workflows/deploy.yml` builds with `BASE_PATH=/<repo>/` and publishes to
GitHub Pages on every push to `main` (enable Pages → Source: GitHub Actions).

Licenses: `LICENSES.md`.
