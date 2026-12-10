"""Draws public/og/*.png. Run after changing the brand name or headlines: python scripts/og.py (needs Pillow)."""
import json, os, subprocess, textwrap
from PIL import Image, ImageDraw, ImageFont

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = json.loads(subprocess.check_output(['node', 'scripts/og-data.mjs'], cwd=root).decode('utf-8'))
os.makedirs(os.path.join(root, 'public', 'og'), exist_ok=True)

def font(size):
    for name in ('segoeuib.ttf', 'arialbd.ttf', 'DejaVuSans-Bold.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    raise SystemExit('No bold font found')

for item in data:
    image = Image.new('RGB', (1200, 630), '#ffffff')
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, 1200, 10), fill='#0b7a5f')
    draw.rounded_rectangle((900, 120, 1120, 510), radius=24, fill='#e8f4f0')
    for i in range(4):
        draw.rounded_rectangle((930, 160 + i * 84, 1090, 222 + i * 84), radius=10, fill='#ffffff', outline='#e4e7ec', width=2)
        draw.rectangle((942, 172 + i * 84, 948, 210 + i * 84), fill='#d92d20' if i == 0 else '#0b7a5f')
    draw.text((80, 70), item['brand'], font=font(40), fill='#0f1b2d')
    draw.text((80, 190), item['kicker'].upper(), font=font(28), fill='#0b7a5f')
    y = 250
    for line in textwrap.wrap(item['title'], 22)[:3]:
        draw.text((80, y), line, font=font(60), fill='#0f1b2d')
        y += 90
    draw.text((80, 550), 'Free for 2 users', font=font(30), fill='#475467')
    image.save(os.path.join(root, 'public', 'og', item['file'] + '.png'), optimize=True)
print(len(data), 'images')
