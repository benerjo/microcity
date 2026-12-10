"""Build the sprite atlas from the pixel art below (stdlib only, no image library).

    python tools/make_sprites.py

Writes assets/sprites/atlas.png and assets/sprites/atlas.json. Edit the drawings here,
then run the script again. Each drawing is a list of equal-length rows; each character
is a palette key ('.' = transparent). Vehicles face east (front on the right), rows go
from the car's left side (top) to its right side (bottom); 1 pixel ~ 0.25 m.
"""
import json
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "sprites")

COMMON = {
    ".": None,
    "k": "#151515",  # tires, trim
    "g": "#2a3a4a",  # glass
    "w": "#f6f2c8",  # headlights
    "r": "#8a1a12",  # taillights (off; brake lights are drawn on top in game)
}

SEDAN = [
    "...kk.........kk...",
    ".ddddddddddddddddd.",
    "rbbbbgglllllgggbbbw",
    "dbbbbgglllllgggbbbd",
    "dbbbbgglllllgggbbbd",
    "rbbbbgglllllgggbbbw",
    ".ddddddddddddddddd.",
    "...kk.........kk...",
]

COMPACT = [
    "...kk.......kk...",
    ".ddddddddddddddd.",
    "rbbbggllllgggbbbw",
    "dbbbggllllgggbbbd",
    "dbbbggllllgggbbbd",
    "rbbbggllllgggbbbw",
    ".ddddddddddddddd.",
    "...kk.......kk...",
]

SPORTS = [
    "...kk........kk...",
    ".dddddddddddddddd.",
    "rbbbbbgglllgggbbbw",
    "dbbbbbgglllgggSSSd",
    "dbbbbbgglllgggSSSd",
    "rbbbbbgglllgggbbbw",
    ".dddddddddddddddd.",
    "...kk........kk...",
]

VAN = [
    "...kk...........kk...",
    ".ddddddddddddddddddd.",
    "rlllllllllllllgggbbbw",
    "dlllllllllllllgggbbbd",
    "dllllllddllllllgggbbd",
    "dlllllllllllllgggbbbd",
    "rlllllllllllllgggbbbw",
    ".ddddddddddddddddddd.",
    "...kk...........kk...",
]

TAXI = [
    "...kk.........kk...",
    ".ddddddddddddddddd.",
    "rbbbbgglllllgggbbbw",
    "dbbbbggllSllgggbbbd",
    "dbbbbggllSllgggbbbd",
    "rbbbbgglllllgggbbbw",
    ".ddddddddddddddddd.",
    "...kk.........kk...",
]

POLICE = [
    "...kk.........kk...",
    ".ddddddddddddddddd.",
    "rbbbbgglRRllgggbbbw",
    "dbbbbgglRRllgggkkbd",
    "dbbbbgglBBllgggkkbd",
    "rbbbbgglBBllgggbbbw",
    ".ddddddddddddddddd.",
    "...kk.........kk...",
]

TREE = [
    "....dddd....",
    "..ddmmmmdd..",
    ".dmmmlllmmd.",
    ".dmmllllmmd.",
    "dmmmllllmmmd",
    "dmmmmllmmmmd",
    "dmmmmmmmmmmd",
    "dmmmmmmmmmdd",
    ".dmmmmmmmmd.",
    ".ddmmmmmmdd.",
    "..ddmmmmdd..",
    "....dddd....",
]

TREE_ROUND = [
    "...dddddd...",
    ".ddmmmmmmdd.",
    ".dmmlllmmmd.",
    "dmmllllmmmmd",
    "dmmlllmmmmmd",
    "dmmmmmmmlmmd",
    "dmmmmmmllmmd",
    "dmmmmmmmmmmd",
    "dmmmmmmmmmmd",
    ".dmmmmmmmmd.",
    ".ddmmmmmmdd.",
    "...dddddd...",
]

# name: (drawing, palette)
SPRITES = {
    "car.compact": (COMPACT, {"b": "#d23b2f", "d": "#8f2219", "l": "#e0594c"}),
    "car.sedan": (SEDAN, {"b": "#3b6fb6", "d": "#244878", "l": "#5288cf"}),
    "car.sports": (SPORTS, {"b": "#f0a020", "d": "#a86a10", "l": "#f8c050", "S": "#f4f4f4"}),
    "car.van": (VAN, {"b": "#d8d8d0", "d": "#8a8a84", "l": "#ececE6"}),
    "car.taxi": (TAXI, {"b": "#f2c21b", "d": "#a8840e", "l": "#f7d550", "S": "#ffffff"}),
    "car.police": (POLICE, {"b": "#f2f2f2", "d": "#2a2a2a", "l": "#ffffff", "R": "#e02020", "B": "#2050e0"}),
    "tree.0": (TREE, {"d": "#2e5a2a", "m": "#3f7a36", "l": "#5a9a48"}),
    "tree.1": (TREE_ROUND, {"d": "#244a26", "m": "#356a32", "l": "#4c8a40"}),
}

# Color variants of the common cars (rivals, traffic): name -> (body, dark, light).
VARIANTS = {
    "red": ("#d23b2f", "#8f2219", "#e0594c"),
    "blue": ("#3b6fb6", "#244878", "#5288cf"),
    "green": ("#3a9a4a", "#22632e", "#56b866"),
    "purple": ("#7d4bb0", "#502d76", "#9a68cc"),
    "black": ("#2c2e33", "#16171a", "#454850"),
    "white": ("#e4e4de", "#9a9a94", "#f4f4ee"),
    "grey": ("#8a8e94", "#5a5d62", "#a6aab0"),
}
for _base, _drawing in (("compact", COMPACT), ("sedan", SEDAN)):
    for _name, (_b, _d, _l) in VARIANTS.items():
        SPRITES[f"car.{_base}.{_name}"] = (_drawing, {"b": _b, "d": _d, "l": _l})

PAD = 1  # transparent pixels around each sprite


def rgba(hex_color):
    v = int(hex_color[1:], 16)
    return (v >> 16, (v >> 8) & 255, v & 255, 255)


def png(width, height, pixels):
    """pixels: list of rows of (r, g, b, a) tuples."""
    raw = b"".join(b"\x00" + bytes(c for px in row for c in px) for row in pixels)
    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b""))


def main():
    frames = {}
    x = PAD
    height = max(len(d) for d, _ in SPRITES.values()) + 2 * PAD
    placed = []
    for name, (drawing, colors) in SPRITES.items():
        w = len(drawing[0])
        assert all(len(row) == w for row in drawing), f"{name}: rows of different lengths"
        palette = {**COMMON, **colors}
        for row in drawing:
            for ch in row:
                assert ch in palette, f"{name}: unknown palette key {ch!r}"
        frames[name] = {"x": x, "y": PAD, "w": w, "h": len(drawing)}
        placed.append((x, drawing, palette))
        x += w + PAD
    width = x
    pixels = [[(0, 0, 0, 0)] * width for _ in range(height)]
    for x0, drawing, palette in placed:
        for j, row in enumerate(drawing):
            for i, ch in enumerate(row):
                color = palette[ch]
                if color:
                    pixels[PAD + j][x0 + i] = rgba(color)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "atlas.png"), "wb") as f:
        f.write(png(width, height, pixels))
    with open(os.path.join(OUT, "atlas.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"image": "atlas.png", "frames": frames}, f, indent=1)
        f.write("\n")
    print(f"atlas.png {width}x{height}, {len(frames)} sprites")


if __name__ == "__main__":
    main()
