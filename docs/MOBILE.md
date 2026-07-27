# LEAVS mobile & PWA

Mobile-first operator UI + installable Progressive Web App. Native Capacitor / App Store binaries are **Phase B** (not in this repo pass).

## Install (Add to Home Screen)

1. Open the control plane over **HTTPS** (or localhost).
2. Browser → Install / Add to Home Screen (Chrome, Edge, Safari iOS Share → Add to Home Screen).
3. Launch from the icon (`display: standalone`, `start_url: /dashboard`).

Manifest: [`apps/web/public/manifest.webmanifest`](../apps/web/public/manifest.webmanifest)  
Icons: `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`  
Service worker: [`apps/web/public/sw.js`](../apps/web/public/sw.js) — **shell + static assets only**.

### Offline behavior

| Resource | Behavior |
|----------|----------|
| `/_next/static/*`, icons, CSS | Cache-first |
| `/api/*`, `/agent/*` | Never intercepted as offline source of truth |
| HTML navigations | Network-first; plain offline message if disconnected |

There is **no** offline quarantine, audit export, or finding CRUD.

### Notifications

Use tenant **webhook / email** endpoints (Dashboard → Settings). Web Push / APNs are out of scope here.

## Mobile UX checklist

- Viewport + `theme-color` + `viewport-fit=cover`
- Hamburger nav below `sm`; ≥44px primary targets; `touch-manipulation`
- No page-level horizontal scroll; tables may scroll inside `main`
- Safe-area insets on header / bottom padding

## Store listing prep (PWA)

Legal:

- [/privacy](/privacy)
- [/terms](/terms)
- Support: set `SUPPORT_EMAIL` in env (see `.env.example`)

Assets:

- Icons 192 / 512 (and Apple touch 180)
- Placeholder screenshots in [`apps/web/public/store/`](../apps/web/public/store/) — replace before real store submit (4–8 per platform)

### ASO notes (short)

- **Keywords:** WordPress malware, quarantine, security ops, multi-tenant WAF companion, remote antivirus, hash recheck
- **Description blurb:** LEAVS is a multi-tenant WordPress security control plane. Deterministic detection decides; AI explains; humans approve remediation. Outbound-only agents, HMAC auth, append-only audit.
- **Update cadence:** Ship mobile/PWA fixes with product releases; refresh screenshots when UI changes materially.

### Microsoft Store / PWABuilder

Export a package later with [PWABuilder](https://www.pwabuilder.com/) against the production HTTPS URL. Do **not** commit generated MSIX to this monorepo.

### Capacitor (Phase B)

If App Store / Play binaries are required: wrap the same HTTPS origin with Capacitor, keep auth on the server, and do not embed secrets in the native shell. Not scaffolded in this pass.

## Manual testing

1. Chrome DevTools → iPhone / Pixel widths; Mid-tier mobile + Fast 4G.
2. Confirm hamburger nav, quarantine step-up checkboxes, no horizontal page scroll.
3. Application → Service Workers → registered; go offline → shell/icons still resolve; API fails closed.
4. Lighthouse PWA basics on a deployed HTTPS preview (optional).

BrowserStack real-device matrix is optional and not in CI.
