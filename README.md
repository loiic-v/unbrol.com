# UNBRØL

[UNBRØL](https://unbrol.com/) is an independent web studio in Brussels. Its site uses [Astro](https://astro.build/) and ships as static pages.

Hold the pointer or a finger still inside the ring above Brussels. The signal settles into a Ø. Click the scene or use the button to switch between motion and stillness. With reduced motion or JavaScript disabled, the page opens on the Ø.

## Local development

```sh
npm ci
npm run dev
```

Run `npm run build` to generate `dist/` and `npm run preview` to serve it locally.

[The brol drawer](https://unbrol.com/drawer/) weighs what sits on a website and counts the seconds a phone waits for it. [Its notes](docs/drawer.md) explain the method.

Run `npm test` with Node 24 or later. It builds the site first, then opens the drawer in a headless Chromium: set `CHROME_PATH`, or run `npx playwright-core install chromium` once.

See [Architecture](ARCHITECTURE.md) for the animation, page content and branch previews.
