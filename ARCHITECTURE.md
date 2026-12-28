# How the site works

## Page and content

[Astro](https://astro.build/) renders [index.astro](src/pages/index.astro) at build time and inlines the [stylesheet](src/styles/global.css). Native `details` elements open the service examples.

[content.ts](src/data/content.ts) supplies the service copy and the organisation's contact details. [Layout.astro](src/layouts/Layout.astro) embeds the organisation and its 3 services as JSON-LD in the page head.

[404.astro](src/pages/404.astro) becomes `dist/404.html`. Cloudflare Pages serves it with a 404 status for every unknown address. Without that file, Pages answers with the homepage and a 200 status.

Shared links show [share.jpg](public/images/share.jpg), a 1200 × 630 crop of the hero with the signal at rest. Export it again if the hero images change.

## The brol drawer

[drawer.astro](src/pages/drawer.astro) is the page at `/drawer/`. It piles 15 kinds of brol on a site's name and counts the seconds a phone waits for them. [stage.ts](src/drawer/stage.ts) runs the pile, [sums.ts](src/drawer/sums.ts) holds the captions and the arithmetic, and [weigh.ts](src/drawer/weigh.ts) sorts a Lighthouse report into the 15 kinds.

The 3 sites offered on the page were measured ahead and stored without their names in [sites.json](src/drawer/sites.json). A visitor's own address goes from the browser to [Microlink](https://microlink.io/), which runs Lighthouse and answers the browser. No server of ours takes part. A live weighing leaves with the site anything it cannot be sure of, such as files from the site's host.

The page has a 200 kB budget for a first visit. `npm test` builds the site and fails above it. The same run opens the page in a headless Chromium with the scale mocked. [Layout.astro](src/layouts/Layout.astro) takes the page's own path, title and description, and skips the hero image preloads when `scenery` is false.

[The drawer notes](docs/drawer.md) cover the method, the measurement services I compared, what leaves the browser and the failure lines. [design/drawer/](design/drawer/README.md) holds the picture pipeline and the credits.

## Contact

The header and service links lead to the [contact form](src/components/Footer.astro). Each service suggests a subject. [The browser script](src/scripts/contact.ts) keeps the draft on failure. Without JavaScript, the form asks the visitor to write to hello@unbrol.com.

[The Pages function](functions/api/submit-form.ts) checks the request origin and size, then passes it to [a private Worker](contact-worker/index.js) through the `CONTACT` service binding. The Worker limits submissions to 5 per minute per IP, validates the fields, checks the [Turnstile](https://developers.cloudflare.com/turnstile/) token and sends to the verified address in `CONTACT_INBOX`. It sets the visitor's address as `Reply-To`. The form reports success only after the email service returns a message ID.

[turnstile.ts](src/scripts/turnstile.ts) downloads Cloudflare's script when the form first gets focus and runs the check when the visitor sends. The widget appears only if Cloudflare asks for an action. [The Worker's check](contact-worker/turnstile.js) sends nothing for a missing, invalid, expired or used token, for a token from a host outside `TURNSTILE_HOSTNAMES`, or while Turnstile is unreachable. The page then keeps the text and gives hello@unbrol.com. The secret is the Worker secret `TURNSTILE_SECRET`. The widget "unbrol.com contact" covers unbrol.com and the previews on unbrol-com.pages.dev.

[context.js](contact-worker/context.js) ends each email with the country, the network, the page, the external referrer and the time spent on the form. The Pages function takes the first 3 from the request and passes them in `X-Contact-Context`, because the Worker only sees the service call. The other 2 come from the browser. The email never contains the IP address, which serves only as the rate limit key. The network type comes from 2 short lists of ASNs. A network outside them is "unknown".

The Worker has no public URL. Both preview and production use the same mailbox. Run `npm test` with Node 24 or later to exercise delivery and error handling with a simulated mailbox. These tests call Turnstile with [its public test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/), so they need a connection. The static Astro dev server does not run Pages Functions.

To try the whole form locally, put `CONTACT_INBOX=recipient@example.org`, `TURNSTILE_SECRET=1x0000000000000000000000000000000AA` and `TURNSTILE_HOSTNAMES=example.com` in `contact-worker/.dev.vars`. Then run these commands in 2 terminals. Emails land in a local file.

```sh
npx wrangler dev --local --config contact-worker/wrangler.toml --port 8791
PUBLIC_TURNSTILE_SITEKEY=1x00000000000000000000AA npm run build && npx wrangler pages dev dist
```

## Privacy page

[privacy.astro](src/pages/privacy.astro) says what the site does with visitors' data. Update it in the same change as anything it describes: the fields and context in the email, the rate limit, Turnstile, the analytics script, a new outside service, or the "Email preview" setting of notify.unbrol.com in Cloudflare Email Sending, which keeps a copy of each email for about 7 days.

## Signal

[Hero.astro](src/components/Hero.astro) uses a 2172 × 724 SVG coordinate system. The background stays still. A clip path isolates the concrete ring and a second copy of its right half hides the strands that pass behind it. Keep the 2 images aligned if you replace them.

[signal.ts](src/scripts/signal.ts) moves the ring and redraws 38 curves per frame. When the pointer or a finger rests inside the opening, the curves converge on the diagonal. Moving away before they meet restores the waves. A click, tap or keyboard activation of the button also toggles the animation.

The frame loop stops once the Ø forms, when the scene leaves the viewport or when the tab is hidden. With reduced motion, the loop waits for an explicit request to start. Without JavaScript, the SVG shows the finished Ø and the button stays hidden.

## Deployment

[Cloudflare Pages](https://pages.cloudflare.com/) builds [the repository](https://github.com/loiic-v/unbrol.com) with `npm run build` and serves `dist/`. The `main` branch publishes to [unbrol.com](https://unbrol.com/). Branch previews set `noindex` and omit analytics.

Deploy changes to [the mail Worker](contact-worker/wrangler.toml) separately with `npx wrangler deploy --config contact-worker/wrangler.toml` in the personal account. When a change touches both sides, publish the page first: the Worker refuses a form without a token. It uses [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) on `notify.unbrol.com`. Keep the destination and the Turnstile secret in Worker secrets. After a binding change, run `npx wrangler types --env-interface ContactEnv --include-main-module=false` in `contact-worker/`.

To reproduce a branch preview locally, run

```sh
CF_PAGES=1 CF_PAGES_BRANCH=preview npm run build
npm run preview
```
