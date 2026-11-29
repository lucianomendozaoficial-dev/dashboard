from PIL import Image, ImageDraw, ImageFont
import os

RED = (37, 99, 235, 255)
DARK = (29, 29, 31, 255)
WHITE = (255, 255, 255, 255)

def font(size):
    for path in [r"C:\Windows\Fonts\seguibl.ttf", r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\segoeuib.ttf"]:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()

def make_icon(size, radius_ratio=0.22, bg=RED, fg=WHITE, text="D", pad_ratio=0.06):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(size * radius_ratio)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=bg)
    f = font(int(size * 0.44))
    bbox = d.textbbox((0, 0), text, font=f)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(((size - w) / 2 - bbox[0], (size - h) / 2 - bbox[1]), text, font=f, fill=fg)
    return img

# Maskable: deja margen de seguridad (zona segura = 80% central)
def make_maskable(size, bg=RED, fg=WHITE, text="D"):
    img = Image.new("RGBA", (size, size), bg)
    d = ImageDraw.Draw(img)
    f = font(int(size * 0.34))
    bbox = d.textbbox((0, 0), text, font=f)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text(((size - w) / 2 - bbox[0], (size - h) / 2 - bbox[1]), text, font=f, fill=fg)
    return img

make_icon(192).save("icon-192.png")
make_icon(512).save("icon-512.png")
make_icon(180).save("apple-touch-icon.png")
make_icon(32).save("favicon-32.png")
make_maskable(512).save("icon-maskable-512.png")
for n in ["icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon-32.png", "icon-maskable-512.png"]:
    print(n, os.path.getsize(n), "bytes")
