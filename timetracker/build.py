#!/usr/bin/env python3
"""Bundle TimeTracker modular Web Components into a zero-CDN self-contained index.html."""

import base64
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'

MODULE_ORDER = [
    'icons.js',
    'utils.js',
    'store.js',
    'components/time-toast.js',
    'components/time-header.js',
    'components/time-kpis.js',
    'components/time-log-form.js',
    'components/time-config.js',
    'components/time-chart.js',
    'components/time-entries.js',
    'components/time-modals.js',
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
    icon_b64 = base64.b64encode((ROOT / 'timetracker_icon.png').read_bytes()).decode('ascii')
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
  <title>Work Hours Tracker — On-Device PWA</title>
  <meta name="theme-color" content="#4f46e5" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" type="image/png" sizes="512x512" href="{icon_uri}" />
  <link rel="apple-touch-icon" sizes="512x512" href="{icon_uri}" />
  <style>
{css}
  </style>
</head>
<body>
  <time-toast></time-toast>
  <time-header></time-header>

  <main class="tt-main">
    <time-kpis></time-kpis>

    <section class="workspace-grid">
      <div class="col-log"><time-log-form></time-log-form></div>
      <div class="col-config"><time-config></time-config></div>
      <div class="col-chart"><time-chart></time-chart></div>
      <div class="col-entries"><time-entries></time-entries></div>
    </section>
  </main>

  <time-edit-modal></time-edit-modal>
  <time-confirm-modal></time-confirm-modal>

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
