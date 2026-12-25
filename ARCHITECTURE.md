# How the homepage works

## Page and content

[Astro](https://astro.build/) renders [index.astro](src/pages/index.astro) at build time and inlines the [stylesheet](src/styles/global.css). Native `details` elements open the service examples.

[content.ts](src/data/content.ts) supplies the service copy and the organisation's contact details. [Layout.astro](src/layouts/Layout.astro) embeds the organisation and its 3 services as JSON-LD in the page head.

[404.astro](src/pages/404.astro) becomes `dist/404.html`. Cloudflare Pages serves it with a 404 status for every unknown address. Without that file, Pages answers with the homepage and a 200 status.

Shared links show [share.jpg](public/images/share.jpg), a 1200 × 630 crop of the hero with the signal at rest. Export it again if the hero images change.

## Contact

The header and service links lead to the [contact form](src/components/Footer.astro). Each service suggests a subject. [The browser script](src/scripts/contact.ts) keeps the draft on failure. Without JavaScript, the browser submits the form and receives an HTML response.

[The Pages function](functions/api/submit-form.ts) checks the request origin and size, then passes it to [a private Worker](contact-worker/index.js) through the `CONTACT` service binding. The Worker limits submissions to 5 per minute per IP, validates the fields and sends to the verified address in `CONTACT_INBOX`. It sets the visitor's address as `Reply-To`. The form reports success only after the email service returns a message ID.

The Worker has no public URL. Both preview and production use the same mailbox. Run `npm test` with Node 24 or later to exercise delivery and error handling with a simulated mailbox. The static Astro dev server does not run Pages Functions.

## Signal

[Hero.astro](src/components/Hero.astro) uses a 2172 × 724 SVG coordinate system. The background stays still. A clip path isolates the concrete ring and a second copy of its right half hides the strands that pass behind it. Keep the 2 images aligned if you replace them.

[signal.ts](src/scripts/signal.ts) moves the ring and redraws 38 curves per frame. When the pointer or a finger rests inside the opening, the curves converge on the diagonal. Moving away before they meet restores the waves. A click, tap or keyboard activation of the button also toggles the animation.

The frame loop stops once the Ø forms, when the scene leaves the viewport or when the tab is hidden. With reduced motion, the loop waits for an explicit request to start. Without JavaScript, the SVG shows the finished Ø and the button stays hidden.

## Deployment

[Cloudflare Pages](https://pages.cloudflare.com/) builds [the repository](https://github.com/loiic-v/unbrol.com) with `npm run build` and serves `dist/`. The `main` branch publishes to [unbrol.com](https://unbrol.com/). Branch previews set `noindex` and omit analytics.

Deploy changes to [the mail Worker](contact-worker/wrangler.toml) separately with `npx wrangler deploy --config contact-worker/wrangler.toml` in the personal account. It uses [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) on `notify.unbrol.com`. Keep the destination in the Worker secret. After a binding change, run `npx wrangler types --env-interface ContactEnv --include-main-module=false` in `contact-worker/`.

To reproduce a branch preview locally, run

```sh
CF_PAGES=1 CF_PAGES_BRANCH=preview npm run build
npm run preview
```
