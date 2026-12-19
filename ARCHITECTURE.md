# How the homepage works

## Page and content

[Astro](https://astro.build/) renders [index.astro](src/pages/index.astro) at build time and inlines the [stylesheet](src/styles/global.css). The Human and Machine radio buttons switch views through CSS. Native `details` elements open the service examples.

[content.ts](src/data/content.ts) supplies the service copy and the organisation's contact details. The Machine view prints the same JSON-LD that [Layout.astro](src/layouts/Layout.astro) adds to the page head.

Contact links open an email draft. The homepage no longer calls [the form endpoint](functions/api/submit-form.ts), which echoes submissions without delivering them.

## Signal

[Hero.astro](src/components/Hero.astro) uses a 2172 × 724 SVG coordinate system. The background stays still. A clip path isolates the concrete ring and a second copy of its right half hides the strands that pass behind it. Keep the 2 images aligned if you replace them.

[signal.ts](src/scripts/signal.ts) moves the ring and redraws 38 curves per frame. When the pointer or a finger rests inside the opening, the curves converge on the diagonal. Moving away before they meet restores the waves. A click, tap or keyboard activation of the button also toggles the animation.

The frame loop stops once the Ø forms, when the scene leaves the viewport or when the tab is hidden. With reduced motion, the loop waits for an explicit request to start. Without JavaScript, the SVG shows the finished Ø and the button stays hidden.

## Deployment

[Cloudflare Pages](https://pages.cloudflare.com/) builds [the repository](https://github.com/loiic-v/unbrol.com) with `npm run build` and serves `dist/`. The `main` branch publishes to [unbrol.com](https://unbrol.com/). Branch previews set `noindex` and omit analytics.

To reproduce a branch preview locally, run

```sh
CF_PAGES=1 CF_PAGES_BRANCH=preview npm run build
npm run preview
```
