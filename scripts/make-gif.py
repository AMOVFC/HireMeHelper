"""Joins the frames from `npm run screenshots` into docs/images/demo.gif. Needs Pillow."""

from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
seconds = [4, 8, 8]
frames = [
    Image.open(root / f"test-results/demo/{n}.png")
    .convert("RGB")
    .resize((960, 600), Image.LANCZOS)
    .quantize(128, dither=Image.Dither.NONE)
    for n in range(1, len(seconds) + 1)
]
out = root / "docs/images/demo.gif"
frames[0].save(
    out, save_all=True, append_images=frames[1:], duration=[s * 1000 for s in seconds], loop=0
)
print(out, out.stat().st_size // 1024, "KB")
