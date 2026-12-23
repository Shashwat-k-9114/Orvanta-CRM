"""Draws public/og/*.png, the pictures shown when a page is shared.
Run after changing the name or headlines: python scripts/og.py (needs playwright with Chromium)."""
import html, json, os, subprocess
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KNIGHT = 'M28 90h48v-7h-4c-1-12-4-20-8-27 7 1 13 4 17 9l6-6c-1-17-12-33-29-38l-3-9-6 8c-8 3-15 9-19 17l-9 14c-2 4 1 8 5 7l6-2 4-5c4 1 9-1 12-4-1 10-6 18-10 26-1 3-2 6-2 10H28z'


def fonts():
    base = os.path.join(ROOT, 'node_modules/@fontsource-variable')
    css = ''
    for family, folder, name in (('Anek', 'anek-latin', 'anek-latin-latin-wght-normal'), ('AnekD', 'anek-devanagari', 'anek-devanagari-devanagari-wght-normal')):
        import base64
        data = base64.b64encode(open(f'{base}/{folder}/files/{name}.woff2', 'rb').read()).decode()
        css += f"@font-face{{font-family:{family};font-weight:100 800;src:url(data:font/woff2;base64,{data})}}"
    return css


def board(cols, rows, size, lit, job, left=0, top=0, small=''):
    """A chessboard with one yellow square holding a job and the knight."""
    out = ''
    for r in range(rows):
        for c in range(cols):
            on = (c, r) == lit
            fill = '#f2ea54' if on else '#000' if (c + r) % 2 else '#fff'
            inner = f"<b style='font-size:{size * .115}px'>{html.escape(job[0])}</b><small style='font-size:{size * .075}px'>{html.escape(job[1])}</small><svg viewBox='0 0 100 100' style='width:{size * .46}px'><path d='{KNIGHT}'/><circle cx='41' cy='38' r='3.4' fill='#f2ea54'/></svg>" if on else ''
            out += f"<div class='sq' style='left:{left + c * size}px;top:{top + r * size}px;width:{size}px;height:{size}px;padding:{size * .08}px;background:{fill}'>{inner}</div>"
    return out


BASE = "*{margin:0;box-sizing:border-box}body{font-family:Anek,AnekD,sans-serif;background:#fff;position:relative;overflow:hidden;color:#000}.sq{position:absolute;line-height:1.12}.sq b{display:block;font-weight:650}.sq small{display:block;margin-top:4px;color:#4a4700}.sq svg{position:absolute;right:5%;bottom:4%}"


def render(jobs):
    """jobs: (path, width, height, html body)."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        css = fonts() + BASE
        for path, w, h, body in jobs:
            page.set_viewport_size({'width': w, 'height': h})
            page.set_content(f"<style>{css}body{{width:{w}px;height:{h}px}}</style>{body}")
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(60)
            page.screenshot(path=path)
        browser.close()


if __name__ == '__main__':
    data = json.loads(subprocess.check_output(['node', 'scripts/og-data.mjs'], cwd=ROOT).decode())
    os.makedirs(f'{ROOT}/public/og', exist_ok=True)
    render([(f"{ROOT}/public/og/{d['file']}.png", 1200, 630,
             board(2, 3, 210, (0, 2) if i % 2 else (1, 1), d['job'], 780)
             + f"<div style='position:absolute;left:64px;top:56px;font-size:34px;font-weight:700'>{d['brand']}</div>"
             + f"<h1 style='position:absolute;left:64px;bottom:128px;width:680px;font-size:{84 if len(d['title']) < 34 else 68}px;line-height:.98;letter-spacing:-.03em;font-weight:700'>{html.escape(d['title'])}</h1>"
             + f"<p style='position:absolute;left:64px;bottom:58px;width:680px;font-size:30px;color:#444'>{html.escape(d['kicker'])}</p>") for i, d in enumerate(data)])
    print(len(data), 'images')
