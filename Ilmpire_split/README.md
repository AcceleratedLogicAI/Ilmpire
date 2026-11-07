# Ilmpire split (read-only copy of the single-file build)

`Ilmpire_V31_Home_Arena.html` (1.42 MB) was cut into **59 ordered part files** here.
The original file was **not modified** — this folder is a parallel copy.

## How it works

- Files are numbered `001_…` through `059_…`. Concatenating them in that exact order
  reproduces the original byte for byte (verified: sha256 `080c48fb…c9a736`).
- `.js` parts are `<script>` blocks, `.css` parts are `<style>` blocks, `.html` parts
  are markup / whitespace between them.
- Large blocks were chunked into `partNNofMM` files (~55–110 KB each):
  - `threejs-library` (8 parts) — the vendored Three.js bundle
  - `model.js` (7 parts) — the world/model layer
- `NNNN_gutter.html` files are the 1–3 byte newlines between blocks; they are needed
  so the rebuild stays byte-exact.
- `MANIFEST.txt` lists every part with its original line range and size.

## Rebuilding / verifying

```powershell
python Ilmpire_split/_rebuild.py
```

Re-running the splitter (regenerates this folder from the original):

```powershell
python _split_ilmpire.py
```

## Note

There is no `index.html` in this repo; the single-file entry point is
`Ilmpire_V31_Home_Arena.html`, which is what was split.