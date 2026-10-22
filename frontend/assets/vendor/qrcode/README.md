# qrcode-generator (vendored)

Local copy of **qrcode-generator v1.4.4** (MIT, zero dependencies). It draws the
QR codes on laboratory request slips, result reports and tube labels.

## Why

`frontend/index.html` used to load `qrcode@1.5.4/build/qrcode.min.js` from
jsDelivr. **That path does not exist** (404 on both jsDelivr and unpkg), so
`window.QRCode` was never defined and `UI.qrUrl()` silently fell back to
`https://api.qrserver.com/...`. Every printed QC/deep-link code therefore left
the building as a remote image: broken on an offline LAN, and the scan payload
was sent to a third party while printing.

## Contents

| File | Purpose |
| --- | --- |
| `qrcode.min.js` | Browser bundle (upstream file, unmodified) |

The bundle is a classic script that defines the global **`qrcode`**:

```js
const qr = qrcode(0, 'M'); // 0 = pick the smallest version, M = error correction
qr.addData('https://clinic.test/frontend/#/laboratory/scan/...');
qr.make();
qr.createDataURL(4, 8);    // data:image/gif;base64,...  (4px cells, 8 cell margin)
```

`UI.qrUrl()` in `frontend/assets/js/core/components.js` prefers this encoder and
keeps the old `QRCode.toDataURL` and remote-image paths only as fallbacks.

## Usage

`frontend/index.html` loads it as:

```html
<script id="qrLib" src="assets/vendor/qrcode/qrcode.min.js?v=1.4.4"
        onerror="this.onerror=null;this.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';"></script>
```

i.e. **local first, CDN only as a fallback** if the local file is missing.

## Updating

Run from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File tools\vendor-assets.ps1 -Force
```

Then bump both the `?v=` query string and the version in this file.

Upstream source: <https://github.com/kazuhikoarase/qrcode-generator> (MIT licensed).
