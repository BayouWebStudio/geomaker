# App Store submission notes

Everything you paste into App Store Connect, plus the notes that pre-empt the
likely review questions. GeoMaker collects no data, makes no network calls, has
no accounts/IAP/ads/tracking — which clears most common rejection reasons.

## App Information (paste into App Store Connect)

Shared with the Vesica Studio listing (same developer account).

| Field | Value |
|---|---|
| App name | **GeoMaker – Pattern Studio** (the bare name "GeoMaker" is taken on the App Store; the icon label stays **GeoMaker** via `CFBundleDisplayName`) |
| Subtitle | **Mandalas, waves & sacred art** (avoids repeating "pattern studio" from the name; adds search keywords) |
| Developer / Seller | **Vesica Studio** (Wesche Tattoo) |
| Bundle ID | `com.bayouwebstudio.geomaker` |
| Primary category | Graphics & Design |
| Secondary category | Entertainment |
| Support URL | **https://vesica.studio** |
| Marketing URL (optional) | **https://vesica.studio** |
| Privacy Policy URL | **https://vesica.studio/geomaker-privacy.html** (deploy `site/vesica.studio/geomaker-privacy.html` to the vesica-landing repo's `public/` folder first — see `site/vesica.studio/README.md`) |
| Support email (App Review contact) | **support@vesica.studio** |
| Price | **Free** — no in-app purchases |

(If you'd rather a branded privacy URL, host `PRIVACY.md` at e.g.
`https://vesica.studio/geomaker-privacy.html` and use that instead — the in-app
About panel already links the GitHub copy.)

## Going free in 1.1 (the app is already live)

GeoMaker 1.0 shipped free-with-a-$5.99-unlock and is on the store. Version 1.1
removes the unlock entirely — everything is free. Steps in App Store Connect,
in order:

1. **Retire the in-app purchase.** Monetization → In-App Purchases →
   `com.bayouwebstudio.geomaker.pro` → **Remove from Sale**. Do this *when 1.1
   goes live*, not before, or 1.0 users hitting a lock will find nothing to buy.
   (An approved IAP can be removed from sale but not deleted; that's fine —
   removed products stop being offered and past buyers keep their receipt.)
2. **Create the 1.1 version.** App Store → **+** next to "iOS App" → `1.1`.
3. Paste the **What's New** text below, attach build **1.1 (2)** once it
   finishes processing, and leave the **In-App Purchases** section on the
   version page **empty**.
4. Re-paste the description, promotional text and review notes from this file
   (all rewritten for the free model).
5. Pricing stays **Free** — that never changes; only the IAP goes away.

**Existing buyers:** anyone who paid the $5.99 simply keeps everything, because
1.1 gives everything to everyone. No entitlement migration is needed — the app
no longer checks for one. Apple does not auto-refund when an app goes free;
if you want to make a gesture, the graceful move is a line in What's New
thanking early buyers (included below) rather than issuing refunds, which have
to be requested by each customer through Apple.

**Nothing to remove from the binary.** `GeoPayPlugin.swift` and
`Products.storekit` stay in the Xcode project but are never called — dead code
doesn't affect review. Instead of a paywall, the app shows a one-time
dismissible card inviting the user to Vesica Studio (plus a permanent About
link). Cross-promoting your own apps is allowed under the guidelines.


## App Privacy label — fill-in (Data Not Collected)

In App Store Connect → **App Privacy**:

1. "Do you or your third-party partners collect data from this app?" → **No, we
   do not collect data from this app.**
2. That's the whole flow — no data types, no tracking, no third-party SDKs to
   declare. (Accurate: GeoMaker makes no network requests and has no analytics,
   ads, accounts or tracking.)
3. Set the **Privacy Policy URL** above (also shown in-app under About & privacy).

## Review notes (paste into "Notes for the reviewer")

> GeoMaker is a self-contained, on-device generative-art studio. There is no
> account, no login, and no network connection of any kind — every pattern is
> computed on the device in real time as you move the sliders, and you can shape
> several generators directly by touch (drag to comb the marbling ink, fracture
> the kintsugi ceramic, bend the fractal, spin the quasicrystal). Finished pieces
> are exported through the native iOS share sheet to Photos or Files. No demo
> account is required, and the app is completely free — there are no
> in-app purchases. Once per install, a small dismissible card invites the
> user to our other app, Vesica Studio (a link also lives under About);
> it opens the App Store and can be dismissed permanently with one tap.
> The app collects and transmits no data.

(The notes deliberately emphasise the native, on-device, interactive nature to
address Guideline 4.2 minimum functionality, and the no-data/no-network nature
for the privacy review.)

## Listing copy

**Name:** GeoMaker – Pattern Studio

**Subtitle (≤30 chars):** Mandalas, waves & sacred art

**Promotional text (≤170 chars, editable anytime without review):**

> Comb the ink. Bloom the kiku. Bend the fractal. 70 living pattern engines
> under your fingertips — from irezumi waves to Penrose tilings. One tap saves
> it to Photos.

(164 chars. Alternates, both verified under the limit: "The pattern is
endless: 70 generative engines — irezumi waves, mandalas, Penrose tilings —
shaped live under your fingers and saved straight to Photos." (151) · "Endless
black & grey and full-color patterns. Touch the canvas: comb marbling ink,
stamp wave crests, spin kaleidoscopes. No account, no ads, works offline."
(156). Promotional text is the one listing field you can swap any time — reuse
it later for "New patterns added" announcements.)

**Description (paste as-is, 2,523 of 4,000 chars):**

> GeoMaker is a pattern studio that never runs dry. Pick one of 70 generative engines, move its levers, and watch original art redraw instantly — every piece grown from a seed, so anything you love can be brought back, tuned again, and saved to Photos in full resolution.
>
> TOUCH THE ART
> Twenty-six engines respond to your fingers. Comb floating ink like real suminagashi marbling. Tap wave crests and clouds into an irezumi background. Fracture kintsugi ceramic, then drag its shards while the gold seams reflow. Re-carve a maze from your fingertip, drag the focus of an op-art illusion, morph a living fractal. Turn on kaleidoscope symmetry and one drag becomes six.
>
> THE JAPANESE COLLECTION
> Made by a tattoo artist, GeoMaker goes unusually deep on classical Japanese pattern: sayagata and higaki frets, asanoha hemp-leaf, seigaiha waves, shippō, kikkō, kagome, yagasuri, uroko, ichimatsu, bishamon kikkō armor, matsukawabishi pine-bark, tatewaku rising steam, hanabishi, raimon thunder scrolls, shokkō brocade, kōji-tsunagi, fundō weight-chains, wachigai woven rings, same-komon shark skin, amime nets, kumiko lattices, kintsugi, indigo shibori, irezumi waves, clouds and mist, and kiku & sakura florals.
>
> AND EVERYTHING ELSE
> • Organic — flow fields, reaction-diffusion, differential growth, mycelium, Voronoi, terrazzo
> • Sacred & geometric — the Flower of Life (seed, flower and endless field), mandalas, Metatron's cube, hex tilings, truchet, Islamic girih, Celtic knots
> • Wallpaper classics — polka-dot motifs, stripes & chevrons, herringbone parquet, fish scales, low-poly mesh, circuit boards
> • Mathematical — Penrose aperiodic tiling, Cairo pentagons, Archimedean tessellations, spirograph, mazes & the Hilbert curve, Greek key frets, op art
> • Fractal — Mandelbrot & Julia, L-systems, the Apollonian gasket, strange attractors
>
> MAKE IT YOURS
> • 18 curated palettes, black & grey to neon — or desaturate any palette into greyscale
> • Line weight on every pattern, from hairline etching to bold marker
> • Paper grain and vignette finishing
> • Seeds: same seed, same art — copy a link that reproduces the exact piece
> • A favorites shelf that stores the full recipe of anything you make
> • Full-resolution PNG export through the share sheet
>
> Completely free — all 70 engines, every palette, every export. No account, no ads, no subscription, no purchases.
>
> Private by design: no account, no ads, no tracking, no data collected. Works completely offline.
>
> From Vesica Studio — sibling to the Vesica sacred-geometry drawing app.

**Keywords (≤100 chars):**
`wallpaper,generative,fractal,irezumi,japanese,marbling,kintsugi,geometry,kaleidoscope,tattoo,seed`

(97 chars. Words already indexed from the name/subtitle — pattern, studio,
mandalas, waves, sacred, art — are deliberately not repeated.)

**What's New (1.1 — the free update):**

> GeoMaker is now completely free. Every pattern engine, every palette, every
> export — unlocked for everyone, with no purchases of any kind.
>
> Also new in this update:
> • Eight new pattern engines (70 total) — shokkō brocade, same-komon shark
>   skin, fundō weight-chains, wachigai woven rings, amime nets, kōji-tsunagi
>   frets, Cairo pentagons, and the Flower of Life
> • Raimon thunder scrolls now line up cleanly across the screen
> • Smoother live tuning — patterns morph as you move the sliders
>
> Thank you to everyone who bought the unlock early. You made this possible.

## Screenshots

Ready to upload — real in-app captures at the exact required sizes, in
`screenshots/appstore/`:

Designed in the Vesica Studio family style — Cormorant Garamond headlines
(second line italic, in GeoMaker teal), JetBrains Mono kickers/footers, device
mockups, and one continuous irezumi wave strip flowing across the whole set so
the gallery reads as a single connected banner.

- **iPhone 6.7"** — `1290 × 2796` (PNG, no alpha), upload in this order:
  `iphone-1-cover` ("The pattern is endless."), `iphone-2-touch` ("Shape it
  by touch."), `iphone-3-japan` ("Old Japan, new ink."), `iphone-4-tune`
  ("Every lever, yours."), `iphone-5-forever` ("Yours, forever.").
- **iPad 13"** — `2048 × 2732`: `ipad-1-cover`, `ipad-2-japan`,
  `ipad-3-geometry`.

These show actual usage (controls + artwork), not splash/title art, per
Guideline 2.3. Drag the matching set into each device size in App Store Connect.

## App Previews (video)

Both in `screenshots/appstore/preview/`, 28.4s, H.264 + silent audio track,
same storyboard: shokkō brocade hero with a live Scale morph → pattern
browser → kiku palette swap → suminagashi touch-combing → immersive shokkō
in Noir.

- **iPhone slot** — `iphone-preview.mp4`, `886 × 1920` portrait.
- **iPad slot** — `ipad-preview.mp4`, `1200 × 1600` portrait.

Drag each into the App Preview box (left of the screenshots) for the matching
device size. Previews auto-play muted on the store page.

## Pre-submit checklist

- [ ] **Deploy the privacy page**: copy `site/vesica.studio/geomaker-privacy.html`
      into the vesica-landing repo's `public/` folder and deploy, so
      https://vesica.studio/geomaker-privacy.html is live.
- [ ] Privacy Policy URL set in App Store Connect (and reachable).
- [ ] App Privacy = **Data Not Collected**.
- [ ] Description/keywords mention **no other platforms** (no "web", "Android",
      "PWA" — those belong in the repo, not the listing).
- [ ] Screenshots are real app captures at 6.7" iPhone and 13" iPad sizes.
- [ ] Run once on an **iPad simulator** — confirm the panel/canvas lay out and
      the share sheet works.
- [ ] Version **1.1** / Build **2** set on the App target (1.0 is already
      approved, so its train is closed — uploads must carry a higher version).
- [ ] **No IAP attached** to the version (the app is free — see above).
- [ ] IAP set to **Removed from Sale** once 1.1 is live.
- [ ] `ITSAppUsesNonExemptEncryption` is already `false` (no compliance prompt).

## Known-good answers to common review flags

- **4.2 minimum functionality:** on-device generation + touch interaction +
  native share/save + fully offline (see review notes).
- **4.3 spam (wallpaper is a saturated category):** 70 distinct algorithms with
  live parametric control is the "meaningfully different/improved" experience.
- **5.1.1 privacy:** policy hosted + in-app; nothing collected.
- **2.1 completeness:** no placeholder/debug content; every control works; the
  Share button uses the native sheet (not a dead internal link).
