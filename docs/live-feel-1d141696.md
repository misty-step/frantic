# Frantic on production HTTPS

**All ten Chrome runs passed.** On 27 December 2026, [Frantic](https://frantic.mistystep.io/) showed the first change within 20–38 ms of each click. No click reloaded the page or moved it by even one pixel. Later frames sometimes took longer, with the largest gap of 153 ms in Settings.

The [health endpoint](https://frantic.mistystep.io/api/health) reported `ok` and `1d141696d98c4e0b4470976e0f42b952976868b5` before and after both batches. That release was already live.

## Cache and loading

The Barlow font and both strips of cat portraits returned HTTP 200 with `Cache-Control: public, max-age=31536000, immutable`. Each returned HTTP 304 for its matching ETag. All three matched the release byte for byte.

- `/fonts/barlow-4930343919da.woff2`
- `/cats/portraits-c2533eb504.webp`
- `/tour-cats/band-e8a7a02d69.webp`

The HTML, CSS, menu, app script and cover image kept `no-cache` and revalidated with 304. In every cold load Chrome requested the cover once, within 1 ms of starting the app script request. Daily 2 recorded no cold response status for `/words.js`. Its warm request and a separate download returned 200, and the download matched the release.

## Chrome 151 timings

All times are milliseconds. Cold and warm measure time to first byte. Feedback is the first change to the page after the click. Frame is when Chrome first observed the change in an animation frame. Gap is the longest interval between frames during the five-second observation.

| Action | Cold | Warm | Feedback | Frame | Gap |
|---|---:|---:|---:|---:|---:|
| Play solo | 262 | 141 | 16.6 | 20 | 86 |
| Host | 270 | 121 | 27.7 | 32 | 91 |
| Join | 240 | 133 | 34.1 | 37 | 85 |
| Daily | 256 | 125 | 34.7 | 37 | 125 |
| My games | 268 | 134 | 17.9 | 38 | 132 |
| Settings | 237 | 128 | 26.8 | 29 | 153 |
| Play solo 2 | 249 | 127 | 28.5 | 34 | 103 |
| Daily 2 | 240 | 128 | 27.5 | 29 | 126 |
| Play solo 3 | 244 | 149 | 30.8 | 35 | 119 |
| Daily 3 | 240 | 132 | 24.9 | 28 | 129 |

The first change can be a loading message. Separate guest visits at 1440×900 and 390×844 confirmed that all six menus opened and closed from a scrolled page. Daily showed its start button and My games showed guest history. Both requests returned 200 at each size. No sign-in, game start or score submission was attempted.

## Repeating the check

Run the Supercortex probe from its checkout with Node 24 and Google Chrome. Check the release before and after. Use fresh guest profiles and run one action at a time.

```sh
export LIVE_FEEL_HEADERS='{"User-Agent":"Mozilla/5.0 Chrome/151.0.0.0 MistyStep-QA/1.0"}'
for action in solo host join daily games prefs solo daily solo daily
do
  node scripts/live-feel-probe.mjs https://frantic.mistystep.io/ --selector "[data-action=$action]"
done
```

The probe checks versioned assets fetched by the browser. Check all three paths above directly as well, including the band artwork that the menus can skip.
