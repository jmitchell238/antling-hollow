"""
Turns the painted source images (Figma image generator, page "Sprites" of the Antling Hollow file) into the
web-sized files in public/art/paint/.  Usage: python tools/cut-art.py <folder with the source PNGs>
"""
import sys
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'public' / 'art' / 'paint'
out.mkdir(parents=True, exist_ok=True)
CELL = 192


def load(name):
    return Image.open(src / f'{name}.png').convert('RGBA')


def trimmed(im):
    solid = im.getchannel('A').point(lambda a: 255 if a > 40 else 0)
    return im.crop(solid.getbbox())


def fit(im, size):
    """Centre a cut-out in a square cell."""
    im = trimmed(im)
    scale = (size - 4) / max(im.size)
    im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    cell = Image.new('RGBA', (size, size))
    cell.paste(im, ((size - im.width) // 2, (size - im.height) // 2))
    return cell


def grid(im, cols, rows):
    w, h = im.width / cols, im.height / rows
    for r in range(rows):
        for c in range(cols):
            yield im.crop((round(c * w), round(r * h), round((c + 1) * w), round((r + 1) * h)))


# 16 buttons-and-badges icons, then the 6 things of later lands: four to a row, in the order of src/render/paint.ts.
cells = [fit(c, CELL) for c in grid(load('icons'), 4, 4)] + [fit(c, CELL) for c in grid(load('items'), 3, 2)]
sheet = Image.new('RGBA', (CELL * 4, CELL * ((len(cells) + 3) // 4)))
for i, c in enumerate(cells):
    sheet.paste(c, ((i % 4) * CELL, (i // 4) * CELL))
sheet.save(out / 'icons.webp', quality=92, method=6)

logo = trimmed(load('logo'))
logo.resize((900, round(900 * logo.height / logo.width)), Image.LANCZOS).save(out / 'logo.webp', quality=90, method=6)
load('title').convert('RGB').save(out / 'title.webp', quality=80, method=6)
# Only the low part of each backdrop is ever on screen, above the ground line.
for name in ['meadow', 'creek', 'autumn', 'desert', 'fungus', 'snow', 'night']:
    im = load(name).convert('RGB')
    im.crop((0, round(im.height * 0.38), im.width, im.height)).save(out / f'sky-{name}.webp', quality=82, method=6)
load('soil').convert('L').resize((512, 512), Image.LANCZOS).save(out / 'soil.webp', quality=75, method=6)
for f in sorted(out.iterdir()):
    print(f.name, f.stat().st_size // 1024, 'KB')
