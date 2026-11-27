#!/usr/bin/env python3
"""
Write the style-reference images Codex needs into .work/ (gitignored):
  .work/nadia_sheet_ref.png      4x4 sheet on #FF00FF  (style + layout reference for new sheets)
  .work/nadia_ultimate_ref.png   1x6 strip on #FF00FF  (format reference for ultimate strips)
  .work/nadia_cutin_ref.webp     16:9 cut-in           (style reference for cut-ins)
  .work/<id>_sheet_ref.png       optional: an existing fighter's sheet A (for that fighter's sheet B)

Usage:
  python tools/make_refs.py            # the three Nadia references
  python tools/make_refs.py timothy    # also .work/timothy_sheet_ref.png
"""
import os
import shutil
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, '.work')
FIGHTERS = os.path.join(ROOT, 'assets', 'fighters')


def on_magenta(src, dst):
    im = Image.open(src).convert('RGBA')
    bg = Image.new('RGBA', im.size, (255, 0, 255, 255))
    bg.alpha_composite(im)
    bg.convert('RGB').save(dst)
    print('wrote', os.path.relpath(dst, ROOT))


def main():
    os.makedirs(WORK, exist_ok=True)
    on_magenta(os.path.join(FIGHTERS, 'nadia', 'sheetA.webp'), os.path.join(WORK, 'nadia_sheet_ref.png'))
    on_magenta(os.path.join(FIGHTERS, 'nadia', 'ultimate.webp'), os.path.join(WORK, 'nadia_ultimate_ref.png'))
    shutil.copy(os.path.join(FIGHTERS, 'nadia', 'cutin.webp'), os.path.join(WORK, 'nadia_cutin_ref.webp'))
    print('wrote .work/nadia_cutin_ref.webp')
    for fid in sys.argv[1:]:
        on_magenta(os.path.join(FIGHTERS, fid, 'sheetA.webp'), os.path.join(WORK, f'{fid}_sheet_ref.png'))


if __name__ == '__main__':
    main()
