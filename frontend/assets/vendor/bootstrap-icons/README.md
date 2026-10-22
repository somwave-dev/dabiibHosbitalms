# bootstrap-icons (vendored)

Local copy of **Bootstrap Icons v1.13.1** so icons render even when public CDNs
are unreachable (offline LAN, filtered corporate network, CDN outage).

## Why

`frontend/index.html` used to load the icon stylesheet *only* from
`cdn.jsdelivr.net`. If that request failed, every `<i class="bi bi-*">` element
silently collapsed (no stylesheet) or rendered as tofu boxes (stylesheet OK but
webfont missing). Keeping the pack on our own origin removes that single point
of failure.

## Contents

| File | Purpose |
| --- | --- |
| `bootstrap-icons.min.css` | Icon definitions (upstream file, unmodified) |
| `fonts/bootstrap-icons.woff2` | Primary webfont (modern browsers) |
| `fonts/bootstrap-icons.woff` | Legacy fallback webfont |

The upstream CSS references its fonts with **relative** URLs
(`url("fonts/bootstrap-icons.woff2?<hash>")`), which resolve against the
stylesheet's own location. The `fonts/` subfolder therefore must keep its name.

## Usage

`frontend/index.html` is the single entry point and loads it as:

```html
<link id="biCss" rel="stylesheet"
      href="assets/vendor/bootstrap-icons/bootstrap-icons.min.css?v=1.13.1"
      onerror="this.onerror=null;this.href='https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.1/font/bootstrap-icons.min.css';">
```

i.e. **local first, CDN only as a fallback** if the local file itself is
missing. Nothing else in the app should add another icon `<link>`.

## Updating

Run from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File tools\vendor-assets.ps1
```

Then bump both the `?v=` query string and the version in this file.

Upstream source: <https://github.com/twbs/icons> (MIT licensed).
