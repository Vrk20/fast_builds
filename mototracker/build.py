#!/usr/bin/env python3
"""Bundle MotoTrack modular Web Components into a zero-CDN self-contained index.html."""

import base64
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'

MODULE_ORDER = [
    'sample-data.js',
    'icons.js',
    'exif.js',
    'ocr.js',
    'store.js',
    'components/moto-toast.js',
    'components/moto-header.js',
    'components/moto-stats.js',
    'components/moto-dropzone.js',
    'components/moto-chart.js',
    'components/moto-log.js',
    'components/moto-entry-modal.js',
    'components/moto-sync-modal.js',
    'components/moto-lightbox.js',
    'app.js',
]


def strip_module_syntax(code: str) -> str:
    lines = []
    for line in code.splitlines():
        if re.match(r'^\s*import\b', line):
            continue
        line = re.sub(r'^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)', '', line)
        lines.append(line)
    return '\n'.join(lines)


def build():
    css = (SRC / 'styles.css').read_text(encoding='utf-8')
    icon_b64 = base64.b64encode((ROOT / 'mototrack_icon.png').read_bytes()).decode('ascii')
    icon_uri = f'data:image/png;base64,{icon_b64}'

    js_parts = []
    for rel in MODULE_ORDER:
        raw = (SRC / rel).read_text(encoding='utf-8')
        js_parts.append(f'// --- {rel} ---\n{strip_module_syntax(raw)}')

    bundle_js = '\n\n'.join(js_parts)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>MotoTrack — On-Device Mileage Tracker</title>
  <meta name="theme-color" content="#f59e0b" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" type="image/png" sizes="512x512" href="{icon_uri}" />
  <link rel="apple-touch-icon" sizes="512x512" href="{icon_uri}" />
  <style>
{css}
  </style>
</head>
<body>
  <moto-toast></moto-toast>
  <moto-header></moto-header>

  <main class="mt-main">
    <section class="mt-top-grid">
      <moto-stats></moto-stats>
      <moto-dropzone></moto-dropzone>
    </section>
    <moto-chart></moto-chart>
    <moto-log></moto-log>
  </main>

  <moto-entry-modal></moto-entry-modal>
  <moto-sync-modal></moto-sync-modal>
  <moto-lightbox></moto-lightbox>

  <script>
(() => {{
'use strict';
{bundle_js}
}})();
  </script>
</body>
</html>
"""
    out = ROOT / 'index.html'
    out.write_text(html, encoding='utf-8')
    print(f'Built {out} ({out.stat().st_size:,} bytes)')


if __name__ == '__main__':
    build()
