# Pictures of the brol drawer

[The drawer page](../../src/pages/drawer.astro) shows 15 objects, 1 per kind of brol. Each is a 3D scan from [Poly Haven](https://polyhaven.com/), rendered in Blender and cut out. [CREDITS.md](CREDITS.md) lists the scans, their authors and the licence.

## Rebuild the pictures

```sh
node design/drawer/fetch.mjs <scans>                          # downloads the 15 scans
SCANS=<scans> python design/drawer/render.py <renders>         # needs bpy, writes 1 PNG per scan
node design/drawer/assets.mjs <renders>                        # writes the pictures the page loads
```

[assets.mjs](assets.mjs) trims each picture, resizes it to 440 px, turns it grey, adds grain and writes an AVIF and a WebP to `public/images/drawer/`. It also writes the sizes to [sprites.json](../../src/drawer/sprites.json), which the page uses for its layout. Run `npm test` afterwards: it checks that every kind has its 2 files and that the page stays under its weight budget.

## Replace a scan with a generated picture

[prompts.json](prompts.json) holds 1 prompt per kind and says how much each kind gains from a new picture.

1. Generate the picture with the kind's `prompt`.
2. Cut the white background to transparency and save it as `<kind>.png`, for example `frame.png`.
3. Put the new files in the folder that holds the Blender renders and run `node design/drawer/assets.mjs <folder>`.

A `<kind>.png` wins over the scan of the same kind. A kind without a new file keeps its scan. The file names the page loads stay the same, so no code changes.

5 kinds gain the most, because their scan looks like a 3D model at this size: `frame`, `hexkey`, `tin`, `key` and `rosette`. 5 are fine and would be richer as photographs: `battery`, `letter`, `die`, `cards` and `phone`. 5 already read as photographs and can stay: `tape`, `flyers`, `pigeon`, `strip` and `camera`.

When a picture is replaced, remove its row from CREDITS.md and record the tool and the date there.
