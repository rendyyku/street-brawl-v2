"""Shared #FF00FF chroma-key helper."""
import numpy as np
from PIL import Image


def remove_magenta(im: Image.Image) -> Image.Image:
    arr = np.array(im.convert('RGBA'), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    magenta_score = np.minimum(r, b) - g

    is_bg = (r > 150) & (b > 150) & (g < 120) & (magenta_score > 75)
    soft_bg = (r > 120) & (b > 120) & (g < 140) & (magenta_score > 35) & (~is_bg)

    out = arr.copy()
    out[is_bg, 3] = 0
    despill = np.clip((magenta_score - 35) / 55.0, 0.0, 1.0)
    out[soft_bg, 3] = np.clip(arr[soft_bg, 3] * (1.0 - despill[soft_bg]), 0, 255)
    out[soft_bg, 0] = np.minimum(out[soft_bg, 0], g[soft_bg] + 20)
    out[soft_bg, 2] = np.minimum(out[soft_bg, 2], g[soft_bg] + 20)
    return Image.fromarray(out.astype(np.uint8), 'RGBA')
