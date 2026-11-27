"""Generate public/og.png (1200x630). Re-run if branding changes: python3 scripts/make-og.py"""
from PIL import Image, ImageDraw, ImageFont
import os
W, H = 1200, 630
img = Image.new('RGB', (W, H), (11, 13, 16))
d = ImageDraw.Draw(img)
def font(names, size):
    for n in names:
        for base in ['/usr/share/fonts/truetype/dejavu/', '/usr/share/fonts/truetype/liberation/', '/usr/share/fonts/truetype/', '/usr/share/fonts/']:
            p = os.path.join(base, n)
            if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()
bold = font(['DejaVuSans-Bold.ttf', 'LiberationSans-Bold.ttf'], 74)
reg = font(['DejaVuSans.ttf', 'LiberationSans-Regular.ttf'], 30)
mono = font(['DejaVuSansMono.ttf', 'LiberationMono-Regular.ttf'], 24)
# grid
for x in range(0, W, 40): d.line([(x, 0), (x, H)], fill=(20, 23, 28))
for y in range(0, H, 40): d.line([(0, y), (W, y)], fill=(20, 23, 28))
# logo
d.rounded_rectangle([70, 70, 130, 130], 14, fill=(246, 245, 241))
d.arc([82, 88, 118, 124], 180, 360, fill=(11, 13, 16), width=5)
d.line([(100, 106), (112, 92)], fill=(255, 176, 32), width=6)
d.text((150, 78), 'Runmeter', font=font(['DejaVuSans-Bold.ttf'], 40), fill=(246, 245, 241))
d.text((70, 200), 'What your automations', font=bold, fill=(246, 245, 241))
d.text((70, 285), 'actually cost.', font=bold, fill=(125, 149, 255))
d.text((70, 400), 'Zapier tasks · Make credits · n8n executions · AI agents', font=reg, fill=(201, 205, 212))
bars = [('Zapier', 0.92, (255, 79, 0)), ('Make', 0.55, (140, 60, 230)), ('n8n', 0.38, (234, 75, 113))]
y = 470
for name, w, c in bars:
    d.text((70, y - 2), name, font=mono, fill=(139, 146, 156))
    d.rounded_rectangle([190, y, 190 + int(560 * w), y + 22], 5, fill=c)
    y += 38
d.text((800, 560), 'Prices verified 27 Nov 2026', font=mono, fill=(139, 146, 156))
img.save('public/og.png', optimize=True)
print('ok')
