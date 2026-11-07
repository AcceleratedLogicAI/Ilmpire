"""Concatenate the numbered part files (in MANIFEST order) and verify they
reproduce the original Ilmpire_V31_Home_Arena.html byte for byte."""
import hashlib
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), "Ilmpire_V31_Home_Arena.html")

names = []
with open(os.path.join(HERE, "MANIFEST.txt"), encoding="utf-8") as f:
    for line in f:
        if line.startswith("#") or not line.strip():
            continue
        names.append(line.split("\t")[0])

out = b""
for n in names:
    with open(os.path.join(HERE, n), "rb") as f:
        out += f.read()

with open(SRC, "rb") as f:
    original = f.read()

print(f"{len(names)} parts -> {len(out)} bytes")
print("source sha256:", hashlib.sha256(original).hexdigest())
print("rebuilt sha256:", hashlib.sha256(out).hexdigest())
print("IDENTICAL" if out == original else "MISMATCH")