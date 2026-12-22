"""python dev/sheet.py a b c : puts dev/out/a.jpg, b.jpg ... on one sheet (needs Pillow)."""
import sys; from PIL import Image
f = [Image.open(f"dev/out/{a}.jpg") for a in sys.argv[1:]]; w, h = f[0].size; n = 2 if w > h else 4; o = Image.new("RGB", (w * n, h * -(-len(f) // n)))
for i, m in enumerate(f): o.paste(m, (i % n * w, i // n * h))
o.thumbnail((1640, 1640)); o.save("dev/out/sheet.jpg", quality=88)
