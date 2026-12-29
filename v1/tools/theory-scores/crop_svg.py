#!/usr/bin/env python3
"""Crop MuseScore SVG exports to their content and publish them to the web app.

Usage: python3 crop_svg.py
Requires rsvg-convert and Pillow. Run generate.py first.
"""
import glob
import os
import re
import subprocess

from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
DST = os.path.abspath(os.path.join(HERE, '..', '..', 'apps', 'web', 'public', 'theory'))


def main():
    os.makedirs(DST, exist_ok=True)
    for svg in sorted(glob.glob(os.path.join(HERE, '*-1.svg'))):
        name = os.path.basename(svg).removesuffix('-1.svg')
        png = os.path.join(HERE, f'{name}-2x.png')
        source = open(svg, encoding='utf-8').read()
        page_width = float(re.search(r'viewBox="0 0 ([\d.]+) [\d.]+"', source).group(1))
        render_width = round(page_width * 2)
        subprocess.run(['rsvg-convert', '-w', str(render_width), svg, '-o', png], check=True)
        image = Image.open(png).convert('RGB')
        bbox = ImageChops.difference(image, Image.new('RGB', image.size, (255, 255, 255))).getbbox()
        if not bbox:
            raise SystemExit(f'empty render: {name}')
        scale = image.width / page_width
        x0, y0, x1, y1 = (value / scale for value in bbox)
        pad = 12
        x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
        x1, y1 = x1 + pad, y1 + pad
        width, height = x1 - x0, y1 - y0
        source = re.sub(
            r'<svg[^>]*>',
            f'<svg width="{width:.1f}px" height="{height:.1f}px" '
            f'viewBox="{x0:.1f} {y0:.1f} {width:.1f} {height:.1f}" '
            'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
            'version="1.2" baseProfile="tiny">',
            source,
            count=1,
        )
        with open(os.path.join(DST, f'{name}.svg'), 'w', encoding='utf-8') as handle:
            handle.write(source)
        print(name, f'{width:.0f}x{height:.0f}')


if __name__ == '__main__':
    main()
