# The brol drawer – 3 directions

A playable study for the page where a visitor gives a site's address, sees what weighs it down and removes it by hand. It is not part of the Astro site and nothing here is deployed.

```sh
node design/drawer/build.mjs      # writes design/drawer/dist/tiroir-a-brol.html
npm test                          # tests/drawer.test.mjs covers the data and the sums
```

The built page needs no server. Open it in a browser and switch direction in the header, or with `#lest`, `#songes` or `#courant` in the address.

## The directions

| | Stage | Gesture | File |
| --- | --- | --- | --- |
| 1 – Drop the ballast | The homepage's concrete Ø over Brussels, pulled down by concrete blocks on volt threads | Pull a block until its thread snaps | `ballast.js` |
| 2 – This is not a site | The site's name in Archivo Black, squashed under photographed objects | Take an object off the pile | `word.js` |
| 3 – The current | Volt streamlines on graphite, bending around stones | Lift a stone out of the current | `stream.js` |

`shell.js` and `shell.css` hold what the 3 share. Each thing is a real `<button>` that a direction positions every frame, so the pointer, the keyboard and a screen reader act on the same element. `shared.mjs` holds the wording and the sums, and the tests import it.

## What is real and what is not

- `sites.json` holds 3 real pages measured with Lighthouse 13.9.1 on 25 December 2026, median of 3 mobile loads. The sites stay unnamed.
- The "after" weight is a subtraction of the removed files. Nobody rebuilt those pages.
- The seconds in direction 3 are the download alone at 1.6 Mbit/s, the speed Lighthouse gives its phone.
- The address field measures nothing yet. It reads the address, refuses what a public scan must never fetch, then shows the electronics shop and says so.

## Images

Everything is rendered or photographed, nothing is drawn.

- `ring.webp`, `roofs.webp` and `sky.webp` are cut from the homepage's 2 photographs in `public/images/`.
- Objects and stones are [Poly Haven](https://polyhaven.com/) photogrammetry scans, and the blocks are plain shapes with Poly Haven concrete textures. All are CC0. `fetch.mjs` lists every asset by its Poly Haven ID.
- `assets/prompts.json` holds the ImageGen prompts that should replace these stand-ins, written like the homepage's.

To rebuild the sprites, with Blender's `bpy` module installed in a Python 3.11 virtual environment outside the repo:

```sh
node design/drawer/fetch.mjs ~/scans
for set in objects stones blocks; do SCANS=~/scans python design/drawer/render.py $set ~/scans/out; done
node design/drawer/assets.mjs ~/scans/out
```

## Rules the page follows

- Volt `#e2ff00` is only a signal, always with black text.
- With reduced motion the page draws still frames and only moves after an action.
- A drag is never the only way: a click, a tap on the label's button or Enter removes a thing.
- Pointer capture, `touch-action: none` on the things only, and a loop that stops when the page is hidden follow the Modern Web Guidance guides `drag`, `natural-interactions` and `efficient-background-processing`.
