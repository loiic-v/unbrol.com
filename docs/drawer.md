# The brol drawer

[/drawer/](../src/pages/drawer.astro) shows what sits on a website as objects piled on its name. Take an object off and the name stands up again. The main figure is the time a phone waits for the download.

![The page on a desktop screen](drawer/desktop.jpg)

## What the visitor can do

- Pick 1 of 3 sites I measured, or type an address and weigh it.
- Read an object's label: what it is not, what it is, a dry line, its seconds, megabytes and file count.
- Take objects off by dragging, by a click, by a tap and the "Take it off" button, or with Tab and Enter.
- Read the verdict when the pile is gone, then send me the address or pile everything back.

Without JavaScript the page lists the same objects and figures as text.

## How a site is weighed

[weigh.ts](../src/drawer/weigh.ts) reads a Lighthouse report and gives each downloaded byte to 1 of 15 kinds of brol at most, or leaves it with the site. The first matching rule wins, so the pile and the site add up to the total. It keeps the first 2 font files with the site and counts the rest as brol. It takes the waste in images, unused JavaScript and unused CSS from Lighthouse's own audits.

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

[readAddress](../src/drawer/sums.ts) keeps the host name and sends `https://<host>/` only: no path, no query, no fragment. It refuses anything that is not a public web address: other protocols, ports, credentials, IP addresses and private names such as `.local`, `.internal` or `localhost`. Typing renames the pile on the page and sends nothing. The request leaves on "Weigh it".

The line under the field says where the name goes before the visitor sends it. The site has no privacy page. If one is written, it must say:

- Weighing a site sends its domain name to Microlink (Microlink, Murcia, Spain), whose servers open the page with Lighthouse.
- Microlink receives the request from the visitor's browser, so it sees the IP address. Its [privacy policy](https://microlink.io/privacy) applies.
- UNBRØL receives and keeps nothing from a weighing. The address reaches me only if the visitor sends it through the contact form.

### If the page gets busy

PageSpeed Insights is the next step when 5 a day per visitor is too few or Microlink's free endpoint changes. It needs:

1. A Google Cloud project with the PageSpeed Insights API enabled and an API key restricted to that API. Both are free and need my Google account.
2. The key as a secret of a private Worker, called by a Pages function at `/api/weigh` through a service binding, like [the contact form](../ARCHITECTURE.md#contact). Pages functions cannot carry the rate-limit binding themselves.
3. In that Worker: the same address filter, a limit per IP address, a 24-hour cache per host and a trimmed answer.
4. In the page: 1 new address in `measure.ts` and a new privacy line, since the name would go to Google and the IP address would stay with us. `weigh.ts` already reads that report.

### When a weighing fails

The page never shows a number it did not measure. The figure becomes "No weight", the pile stays empty and 1 of 4 lines explains:

| Cause | Line |
| --- | --- |
| The run took too long | The scale gave up on example.com after 26 seconds. That is a result too. Send us the address and we will weigh it by hand. |
| The 5 runs are used | The scale is closed for today: 5 weighings a day per connection. The 3 we weighed ourselves are still open. |
| The site refused the test phone | example.com did not open for the test phone. Some sites turn robots away. Send us the address instead. |
| No answer, or a blocker | The scale did not answer. If a blocker stopped the request, it did its job. |

While it measures, the name breathes under a volt line and the figure counts the seconds the visitor has waited so far.

## The page's own weight

The budget is 200 kB for a first visit, pictures and fonts included: 1 second on the same phone. `npm test` builds the site and fails above it. On the branch preview behind Cloudflare, Lighthouse 13.9.1 measured 137,161 bytes in 15 requests, a performance score of 100 and a largest paint at 1.1 seconds.

To stay there, the page skips the homepage's 2 hero images, loads each object as an AVIF of 5 to 15 kB with a WebP fallback, and fetches the weighing code only on demand. After each visit it adds up what the browser downloaded and writes the real figure in "How we weigh".

## Pictures

[design/drawer/](../design/drawer/README.md) holds the pipeline, the credits and the prompts for a later pass with generated pictures.

## A link from the homepage

Not in this change. The smallest link turns a sentence the homepage already has into the link, with no new word:

```html
In Brussels, <em>brol</em> is the stuff you keep in a drawer just in case.
<a href="/drawer/">Websites have drawers too.</a>
```

![The sentence as a link](drawer/home-link.jpg)

A second step could add the weighted Ø of the first art direction as the link's picture: the concrete Ø of the hero, pulled down by blocks on volt threads. Its code is in commit `91ecddf`.

![The same link with the weighted Ø](drawer/home-link-weighted.jpg)
