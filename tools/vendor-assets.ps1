# vendor-assets.ps1 — download the pinned front-end libraries into frontend/assets/vendor.
#
# Why: the SPA used to pull every library from public CDNs, so an offline LAN or
# a filtered network left the UI (icons especially) broken. This script is the
# single, repeatable way to (re)create the local copies.
#
# Usage (from the repository root):
#   powershell -ExecutionPolicy Bypass -File tools\vendor-assets.ps1
#   powershell -ExecutionPolicy Bypass -File tools\vendor-assets.ps1 -Force
#
# Bootstrap Icons and the QR encoder are vendored today. Add entries to $Assets to
# vendor more packs; keep index.html as the only place that references them.

[CmdletBinding()]
param(
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$vendor = Join-Path $root 'frontend\assets\vendor'

# name = folder under frontend/assets/vendor
# base = package URL root (must end with /)
# files = @{ source-relative-path = destination-relative-path }
$Assets = @(
  @{
    name  = 'bootstrap-icons'
    base  = 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.1/font/'
    files = @{
      'bootstrap-icons.min.css'      = 'bootstrap-icons.min.css'
      'fonts/bootstrap-icons.woff2'  = 'fonts/bootstrap-icons.woff2'
      'fonts/bootstrap-icons.woff'   = 'fonts/bootstrap-icons.woff'
    }
  }
  @{
    # qrcode-generator (MIT, no dependencies) renders the QR on tube labels and
    # printed request/report slips. The bundle exposes the global `qrcode`.
    name  = 'qrcode'
    base  = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/'
    files = @{
      'qrcode.min.js' = 'qrcode.min.js'
    }
  }
)

foreach ($asset in $Assets) {
  $dir = Join-Path $vendor $asset.name
  Write-Host "== $($asset.name)" -ForegroundColor Cyan

  foreach ($pair in $asset.files.GetEnumerator()) {
    $url = $asset.base + $pair.Key
    $out = Join-Path $dir ($pair.Value -replace '/', '\')
    $parent = Split-Path -Parent $out
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }

    if ((Test-Path $out) -and -not $Force) {
      Write-Host ("  skip  " + $pair.Value + "  (exists, use -Force to refresh)")
      continue
    }

    Write-Host ("  get   " + $pair.Value)
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing
  }
}

Write-Host ''
Write-Host 'Vendored assets:' -ForegroundColor Green
Get-ChildItem -Recurse $vendor -File |
  Where-Object { $_.Extension -ne '.md' } |
  ForEach-Object { '  ' + $_.FullName.Substring($vendor.Length + 1) + '  ' + $_.Length + ' bytes' }

Write-Host ''
Write-Host 'Now verify in the browser, then bump the ?v= query strings in frontend/index.html.'
