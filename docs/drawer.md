# The brol drawer

[/drawer/](../src/pages/drawer.astro) shows what sits on a website as objects piled on its name. Take an object off and the name stands up again. The main figure is the time a phone waits for the download.

![The page on a desktop screen](drawer/desktop.jpg)

## What the visitor can do

- Pick 1 of 3 sites I measured, or type an address and weigh it. The name on the stage always belongs to the figures beside it. Typing changes nothing. Pressing "Weigh it" clears the pile and the figures at once, and the typed name waits alone until the weighing returns.
- Read an object's label: what it is not, what it is, a dry line, its seconds, megabytes and file count.
- Take objects off by dragging, by a click, by a tap and the "Take it off" button, or with Tab and Enter.
- Read the verdict when the pile is gone, then send me the address or pile everything back.

Without JavaScript the page lists the same objects and figures as text.

## How a site is weighed

[weigh.ts](../src/drawer/weigh.ts) reads a Lighthouse report and gives each downloaded byte to 1 of 15 kinds of brol at most, or leaves it with the site. The first matching rule wins, so the pile and the site add up to the total. It keeps the first 2 font files with the site and counts the rest as brol. It takes the waste in images, unused JavaScript and unused CSS from Lighthouse's own audits.

A tool is recognised by the host name its file comes from, never by a word in the address: `sketch.com` holds "ketch" and is not the Ketch cookie banner. A site's own file goes on the pile in 3 cases only: video that loads before a click, a font beyond the first 2, and a file named after 1 product, such as OneTrust's `otSDKStub.js`. Of its other files, only the wasted part counts.

### When nobody has checked the report

For the 3 examples I read each report and listed the site's other domains by hand (`--own` below). A live weighing has no such list, so it leaves with the site anything it cannot be sure of:

- files from the site's host or delivery network (Wix, Shopify, Framer, a CDN), which are often the site itself;
- files kept at a picture or file host that the public list calls "utility": imgix, Firebase Storage, Google Cloud Storage, Fastly, CDN77, Akamai and others named in [weigh.ts](../src/drawer/weigh.ts). A tool the public list knows by its own address at such a host, such as Crazy Egg or Freshdesk on CloudFront, still goes on the pile;
- pictures and style sheets from any other "utility" company. Its scripts still count as borrowed tools;
- files from a company that Lighthouse's public list does not know, which may be the site's second domain;
- payment forms (Stripe, PayPal, Adyen, Mollie, Klarna, Checkout.com), maps and the check that lets a person through a form (reCAPTCHA, hCaptcha, Turnstile), which a visitor asked for or needs.

A live figure therefore tends to count less brol than my 3 examples do. The list of file hosts is mine and cannot be complete: a host missing from it can still put a site's own script on the pile. The raw reports of the 3 examples are not kept, so I could not sort them again after the host-name patterns changed. Their figures are those of 25 December 2026.

[sites.json](../src/drawer/sites.json) holds the 3 measured sites without their names. I ran Lighthouse 13.9.1 on 25 December 2026, 3 mobile loads per site, and kept the median load. To measure another one:

```sh
npx lighthouse https://example.com --output=json --output-path=run-1.json --only-categories=performance
node scripts/weigh.mjs --own=example-cdn.com run-1.json run-2.json run-3.json
```

### The seconds

Seconds are the download alone at 1.6 Mbit/s: `bytes × 8 ÷ 1,600,000`, rounded to the nearest second. They leave out the connection, the server's answer and the time the phone needs to run the code, so a real visit is longer. The page says this in 1 line under the figure.

| Site | Sent to a phone | Seconds | Without the brol | Seconds |
| --- | --- | --- | --- | --- |
| News | 15,361,583 bytes | 76.8, shown as 77 | 4,502,716 bytes | 22.5, shown as 23 |
| Electronics shop | 2,934,889 bytes | 14.7, shown as 15 | 948,988 bytes | 4.7, shown as 5 |
| Holidays | 5,696,384 bytes | 28.5, shown as 28 | 1,680,616 bytes | 8.4, shown as 8 |

Lighthouse's slow 4G profile is 1.6 × 1,024 kbit/s, 2.4% faster than the round 1.6 Mbit/s the page states and counts with. At the profile's exact speed the news site takes 75 seconds, not 77. I kept the round figure because the page can state it in 1 line.

The weight "without the brol" is a subtraction. Nobody rebuilt those sites.

`npm test` recomputes the sums, the medians and the 6 figures from the bytes. It also checks that every caption has its picture and its prompt, and that the published data names no measured site.

## The visitor's address

A visitor's own site is weighed for real by [Microlink](https://microlink.io/), a service in Spain that runs Lighthouse on its servers. The browser calls it directly. [measure.ts](../src/drawer/measure.ts) builds the request and loads only when the visitor presses "Weigh it".

### What I compared

| | Microlink, from the browser | PageSpeed Insights, through our own function | Our own browser on Cloudflare | Our own fetch-only weigher |
| --- | --- | --- | --- | --- |
| Cost | Free | Free | Free | Free |
| Account or key | None | A Google Cloud project and an API key | None new | None new |
| Limit | 5 weighings a day per IP address. A repeat within 24 hours comes from their cache in under 1 second. Once the 5 are used, even a repeat is refused until the next day. | About 25,000 a day for the key, shared by all visitors | 10 browser minutes a day and 3 browsers at once on [Workers Free](https://developers.cloudflare.com/browser-rendering/platform/limits/) | 50 requests per run on [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) |
| Delay | 6 seconds for a small page, 15 for a mid-weight shop. A heavy news site timed out after 26 seconds. | 10 to 30 seconds | Unmeasured | 1 to 3 seconds |
| Same method as our 3 sites | Yes, Lighthouse 13.7 with the same phone and network profile | Yes | No, I would have to rewrite Lighthouse's audits | No, it runs no JavaScript and misses most of the brol |
| Who sees what | Microlink sees the domain name and the visitor's IP address | Google sees the domain name. We see the IP address. | Only us | Only us |
| Abuse | Our servers are not in the path. A robot in a loop uses up its own 5 runs. | We would hold the key, so we need a rate limit and an address filter | Same, and a loop empties the 10 minutes for everyone | Same |

Without a key, PageSpeed Insights answers "Quota exceeded" (HTTP 429). I tried twice on 25 December 2026.

### What I chose

Microlink, because it is the only real measurement that needs no account, no key and no server of ours. Its limits:

- **5 weighings a day per connection.** A visitor behind a shared office address shares the 5. The page says so when the quota is used up.
- **Heavy pages time out.** The heaviest site I tried failed after 26 seconds, and a failed run still costs 1 of the 5. The page shows no figure then.
- **It measures from the United States.** A European site can show a different cookie banner there, or none.
- **It is a third party.** Its [terms](https://microlink.io/tos) apply to the free endpoint and forbid working around the quota. If it changes or closes, the page still works with the 3 measured sites and shows the "did not answer" line.

### What leaves the browser

[readAddress](../src/drawer/sums.ts) keeps the host name and sends `https://<host>/` only: no path, no query, no fragment. It refuses anything that is not a public web address: other protocols, ports, credentials, IP addresses and private names such as `.local`, `.internal` or `localhost`. Typing changes nothing on the page and sends nothing. The request leaves on "Weigh it".

Private names are refused too, so they never reach Microlink: `.local`, `.internal`, `.home.arpa`, `.localdomain`, `.intranet`, `.private`, and public names that point back into a private network, such as `nip.io`. A name is at most 253 characters. Names with accents or in another alphabet are weighed, and shown the way the visitor typed them. A name that mixes Latin letters with another alphabet inside 1 label, such as a "paypal" with 2 Cyrillic letters, is shown in its `xn--` form, the one sent over the network.

### What the page tells the visitor

Nothing stands under the field. 1 paragraph in "How we weigh" says who receives what and what starts the request, with a link to [Microlink's privacy page](https://microlink.io/privacy), to our contact form and to the Belgian Data Protection Authority. I checked each fact on Microlink's own pages on 25 December 2026:

| The page says | Microlink's page |
| --- | --- |
| Microlink Labs in Murcia, Spain | [Terms](https://microlink.io/tos), section 1: Microlink Labs, S.L., registered in Murcia |
| It receives the domain name and sees the IP address | [Data processing](https://microlink.io/dpa), annex I: "URLs and request parameters" and "IP addresses and API keys recorded in operational logs" |
| It needs both to open the page and answer | The request itself: the browser calls `api.microlink.io` |
| Request logs are kept for 15 days | [Privacy](https://microlink.io/privacy): "We keep these API request logs for 15 days, then delete them." |
| Partly with companies in the United States | [Subprocessors](https://microlink.io/subprocessors): Datadog (API request logs with URLs and IP addresses) and Sentry, both located in the United States |
| We receive nothing | No request goes to a server of ours, and the page sets no cookie |
| Nothing is sent until you press "Weigh it" | [measure.ts](../src/drawer/measure.ts) loads on that press or on Enter in the field, and a test counts 0 requests before it |
| You can complain to the Belgian Data Protection Authority | Its page [Lodge a complaint](https://www.dataprotectionauthority.be/citizen/actions/lodge-a-complaint), opened on 25 December 2026 |

The paragraph names no legal basis. The second review asked for one without wording it, and I did not pick one myself: the page says what happens, that the press sends the request.

Not settled: Microlink's [pricing page](https://microlink.io/pricing) describes the free plan as "for trying the API, prototypes and evaluation". No page forbids calling it from a visitor's browser, and none allows it in so many words. An email to hello@microlink.io would settle it.

### If the page gets busy

PageSpeed Insights is the next step when 5 a day per visitor is too few or Microlink's free endpoint changes. It needs:

1. A Google Cloud project with the PageSpeed Insights API enabled and an API key restricted to that API. Both are free and need my Google account.
2. The key as a secret of a private Worker, called by a Pages function at `/api/weigh` through a service binding, like [the contact form](../ARCHITECTURE.md#contact). Pages functions cannot carry the rate-limit binding themselves.
3. In that Worker: the same address filter, a limit per IP address, a 24-hour cache per host and a trimmed answer.
4. In the page: 1 new address in `measure.ts` and a new privacy line, since the name would go to Google and the IP address would stay with us. `weigh.ts` already reads that report.

### When a weighing fails

The page never shows a number it did not measure. The figure becomes "No weight", the name stands alone and 1 of 5 lines explains:

| Cause | Line |
| --- | --- |
| The run took too long | The scale gave up on example.com after 26 seconds. That is a result too. Send us the address and we will weigh it by hand. |
| The 5 runs are used | The scale is closed for today: 5 weighings a day per connection. The 3 we weighed ourselves are still open. |
| More than 2 weighings at once from 1 connection | The scale is busy: too many weighings at once from this connection. Try again in a minute. |
| The site refused the test phone | example.com did not open for the test phone. Some sites turn robots away. Send us the address instead. |
| No answer, a blocker, or the weighing code could not load | The scale did not answer. If a blocker stopped the request, it did its job. |

While it measures, the stage shows the visitor's name alone. The pile, the figures and the label of the site shown before leave in the same instant as the press, so no name ever stands with another site's weight. The name breathes, a volt line runs along its foot and the big figure counts the seconds the visitor has waited. "Weigh it" and the 3 example buttons do nothing until the answer. They say so with `aria-disabled` and are not disabled, because a disabled button drops the keyboard focus to the top of the page. With reduced motion the name stands still and the counter still runs. The line "Seconds are the download alone" is hidden while the counter shows the wait and after a failure.

The press scrolls the name into view on a phone, where the field sits under the stage. The answer never scrolls: after a wait of up to 1 minute the visitor may be reading or writing elsewhere. The result and a failure are announced in the page's live region instead.

### Below 1,024 px

The label sticks to the top of the window so that it stays in view with the pile at 200% zoom. A browser scrolls a focused object into the window without accounting for the label, which can then cover it. The page scrolls an object reached with the keyboard out from under the label. It does not scroll for a mouse or a finger.

## The page's own weight

The budget is 200 kB for a first visit, pictures and fonts included: 1 second on the same phone. `npm test` builds the site and fails above it. On the branch preview behind Cloudflare, Lighthouse 13.9.1 measured 137,814 bytes in 15 requests on a phone, a performance score of 100 and a largest paint at 1.1 seconds (commit `1d5b6aa`). Accessibility and best practices score 100. SEO scores 69 there only because previews set `noindex`.

To stay there, the page skips the homepage's 2 hero images, loads each object as an AVIF of 5 to 15 kB with a WebP fallback, and fetches the weighing code only on demand. After each visit it adds up what the browser downloaded and writes the real figure in "How we weigh".

## Pictures

[design/drawer/](../design/drawer/README.md) holds the pipeline, the credits and the prompts for a later pass with generated pictures.

## The link from the homepage

The homepage sentence "Websites have drawers too." is the link to `/drawer/`. Nothing else on the homepage changed, so the link carries its underline in a `style` attribute: a rule in the shared style sheet would have changed every page.

![The sentence as a link](drawer/home-link.jpg)

A later step could add the weighted Ø of the first art direction as the link's picture: the concrete Ø of the hero, pulled down by blocks on volt threads. Its code is in commit `91ecddf`.

![The same link with the weighted Ø](drawer/home-link-weighted.jpg)

## Tests

`npm test` builds the site, then runs the sums and the sorting in Node and [the page itself](../tests/drawer.browser.test.mjs) in a headless Chromium, with the scale replaced by written answers. Nothing leaves the machine. It needs a Chromium: set `CHROME_PATH`, or run `npx playwright-core install chromium` once. `DRAWER_ENGINE=webkit` or `firefox` runs the same browser checks in those engines.
