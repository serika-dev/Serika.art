# Serika.art — Changelog

**286 commits** · Dec 8, 2025 – Dec 4, 2026 · v0.0.1 → v1.5.1.

Every user-visible change lands under **Unreleased** first; `bun run release` turns it into a dated version. The website and the Android app share one version number.

---

## Unreleased

### Features

### Changes

### Bug Fixes

### Performance

### Security

### Removed

---

## v1.5.1 — 2026-12-08

**Tag:** `v1.5.1` · **Commit:** `d72b894`

### Bug Fixes
- **Two-step verification in the Android app** — if your Serika Account has two-step verification on, signing in to the Android app now asks for the 6-digit code from your authenticator app (or a backup code) instead of failing. Passkey-only accounts get a clear message pointing to accounts.serika.dev.

---

## v1.5.0 — 2026-12-08

**Tag:** `v1.5.0` · **Commit:** `0948d75`

### Bug Fixes
- **Two-factor sign-in** — if your Serika account has two-factor authentication on, signing in now asks for your authenticator code (or a backup code) instead of failing. The sign-in API endpoint `POST /api/auth/login` accepts `twoFactorCode` and returns a `code` field such as `TWO_FACTOR_REQUIRED` on errors.

---

## v1.4.2 — 2026-12-08

**Tag:** `v1.4.2` · **Commit:** `96d9de4`

### Bug Fixes
- **Search engine indexing** — pages without their own canonical link no longer point search engines at the home page, the Android app page has its own title and description, and deleted posts are no longer offered to search engines.

---

## v1.4.1 — 2026-12-04

**Tag:** `v1.4.1` · **Commit:** `118d8f0`

### Changes
- **Slimmer footer** — the footer is back to two slim rows: site links on top, then the copyright, version, a smaller status indicator and Terms, Privacy and DMCA. The big sign-up banner is gone.

---

## v1.4.0 — 2026-12-04

**Tag:** `v1.4.0` · **Commit:** `a9c09ba`

### Changes
- **New footer** — the footer now opens with an invitation to share your art: Create account and Upload if you're signed out, Upload and Your profile if you're signed in. Below it, links sit in four labelled groups (Browse, Build, Help, Legal), now including the Changelog and the Android app, with the version and live status at the bottom.

---

## v1.3.1 — 2026-12-04

**Tag:** `v1.3.1` · **Commit:** `3771d0e`

### Changes
- **Link editor shows every platform** — when editing an artist profile, every supported platform is listed at once, grouped (Social, Art & portfolio, Support & commissions, Shops, Video & streaming, Link pages & sites), each with its icon. There's a search box to find a platform and a button to clear a link. A link put in the wrong field (say an Instagram URL under Website) moves to its own platform.

### Bug Fixes
- **Artist pictures in the directory** — new profile pictures and bios show on the Artists page straight away instead of after the page's cache expires.

---

## v1.3.0 — 2026-12-04

**Tag:** `v1.3.0` · **Commit:** `c49bc16`

### Features
- **More link types on artist profiles** — artist pages can now list Niconico, Instagram, TikTok, Facebook, VGen, Threads, Misskey, pixivFANBOX, Fantia, Ko-fi, BOOTH, DLsite, Ci-en, Twitch, Tumblr, lit.link and more, each with its own icon. Links show in a fixed order with the platform's name, and verified artists add them from an "Add a link" menu. In the API, `socials` on `GET /api/v1/artists/:name` can contain these new keys.

### Changes
- **Profile pictures and banners for top artists** — most of the 50 top artists now have their own profile picture and banner, plus their full set of links.

---

## v1.2.1 — 2026-12-04

**Tag:** `v1.2.1` · **Commit:** `a4cc4f9`

### Features
- **Wikis for top artists** — the 50 most-posted artists now have researched wiki pages with an infobox, career history, notable works, links and sources, plus up-to-date bios and social links on their profiles.

### Bug Fixes
- **Artist wiki formatting** — citations now show as numbered footnotes with a References list, links inside italic or bold text work, and links in the middle of a sentence are no longer missed. On phones the infobox sits above the article instead of squeezing the text into a narrow column.

---

## v1.2.0 — 2026-12-04

**Tag:** `v1.2.0` · **Commit:** `52d3401`

### Features
- **Tags directory** — the Tags page is redesigned like the Artists directory: every tag gets a card with three cover images, with filters for General, Characters, Series, Artists and Meta (each with its count), sorting by most posts, A–Z or newest, an A–Z bar, search and pages.

### Changes
- **Daily cover art** — artist and tag cards now show three random artworks instead of the newest, picked fresh each day and the same for everyone. Covers prefer Safe posts and never repeat pages of the same artwork.
- **NSFW is blurred, not hidden, on artist pages** — artist pages and the directory now show an artist's Sensitive, Questionable and Explicit work blurred, with a note saying which rating to turn on in Settings to see it. If your settings already allow that rating, it shows normally. Feeds still hide ratings you haven't turned on.

### Bug Fixes
- **Artist cards respond to clicks** — cards and header links on the Artists page open straight away instead of sometimes doing nothing.

---

## v1.1.1 — 2026-12-04

**Tag:** `v1.1.1` · **Commit:** `5f041a4`

### Changes
- **Safer artist covers** — the Artists directory picks cover art from Safe posts, preferring ones without suggestive content; artists with no Safe posts get blurred Sensitive covers, and Questionable or Explicit posts are never used. Artist bios no longer show wiki formatting.
- **Endpoint limits say they're per minute** on the API keys page.

---

## v1.1.0 — 2026-12-04

**Tag:** `v1.1.0` · **Commit:** `947e40b`

### Changes
- **Every artist in the Artists directory** — /artists now lists all 330,000+ artists, not just claimed profiles, with cover art from their newest posts, filters for claimed, verified and unclaimed artists, search, sorting by posts or A–Z, and an A–Z jump bar.

### Bug Fixes
- **Android builds work again** — app releases and nightly builds failed at the Android SDK setup; GitHub releases now carry that version's changelog as their notes.

---

## v1.0.0 — 2026-12-04

**Tag:** `v1.0.0` · **Commit:** `419b703`

### Features
- **Public API v1 grew up** — 13 new endpoints: posts by the number in their URL, their comments, favorites and votes; recent comments; a user's uploads; tag autocomplete and related tags; artist profiles; and `/me`, `/me/favorites` and `/rate_limit` for your own account. Plus search, trending, bulk fetch and single-tag lookups.
- **Walk the whole archive** — cursor paging, `after_id`/`before_id`, `sort=id`, Danbooru-style `page=b100000`, and `created_before`/`created_after` date filters on the image list, all fast at any depth.
- **API terms** — a dedicated API Terms of Use page. Using anything from the API to train AI was already against the terms of service; the API terms make it explicit and broader (datasets, labelling, passing content on). Creating a key now requires agreeing to them.
- **Rate limits per account** — 60 requests a minute for members, 120 with Serika+, 180 for moderators, 1,000 for admins, shared by all your keys, plus Danbooru-style limits for expensive endpoints. 429 responses carry `Retry-After`.
- **Redesigned API keys page** — live usage this minute, your plan, every endpoint limit, access presets (read only, read & write, custom) and expiry, with the terms agreement on creation.
- **Redesigned API docs** — a quickstart, an endpoint index, request examples in cURL, JavaScript and Python, and every possible response per endpoint in a status dropdown, checked against the code.
- **Autotagger** — tag and rating suggestions on upload, run on every new post, with a suggestive score so suggestive art moves out of Safe on its own. AI-generated images are marked from their metadata.
- **Sensitive rating** — for suggestive art that isn't explicit, alongside Safe, Questionable and Explicit.
- **Redesigned upload page** — one big dropzone first, then a preview beside tags, rating and details, with drag and drop anywhere on the page, pasting from the clipboard and a fixed Publish bar. Uploads up to 100 MB.
- **Tagging guidelines** — a guide page and a 5-tag minimum for new posts.
- **Artists** — an /artists directory, artist pages for artists nobody has claimed yet, and an artist wiki.
- **Views from previews** — a post counts a view when its card is seen in a feed, a related-posts strip or an artist page.
- **Hide AI-generated posts by default** on listings, with a toggle to show them.
- **Status and announcements** — a Better Stack status badge in the footer and incident announcements on the site.
- **SerikaPlace banner** and a donation widget for the CDN bill.
- **Edit post details** — a full metadata editor with tag suggestions, rating and AI flag.
- **Changelog and versions** — a What's new page at /changelog, the current version in the footer, and /api/version for the running build.

### Changes
- **Serika Booru** — the site was rebranded, with new login, contact and DMCA pages in the Serika Accounts split-screen style.
- **Tags use underscores everywhere**, and `-tag` in searches excludes a tag. Posts filters show exactly what is being searched.
- **Serika Ads** — Serika's own native ad cards share ad slots 50/50 with ExoClick, keep working with uBlock Origin, and Serika+ subscribers see no ads.
- **Post images** — about 1280px WebP samples by default, with the full-size original on demand.
- **Bug reports and feature requests** from the contact page go to Serika Issues.
- **Discord links** point at the live invite.

### Bug Fixes
- **SerikaPlace banner stays dismissed** across reloads and pages.
- **Uploads over 10 MB** no longer fail to parse, and broken images or storage refusals are reported instead of creating broken posts.
- **Artist pages** stop crashing and handle names with spaces; missing posts return real 404s.
- **Random artwork** on the sign-in page no longer repeats back to back and answers straight away.
- **Multi-tag searches** with a tag that doesn't exist return nothing instead of silently dropping the tag.
- **API docs sidebar** highlights the section you clicked.

### Performance
- **Every API endpoint answers in under a second** — similar images and single tags used to time out after 45 seconds, text search took up to 30 seconds.
- **Much faster listings and pages** — cached pages and APIs, ISR, direct-CDN thumbnails, less JavaScript, and no layout shift on the posts grid.
- **Background work no longer slows the site** — its own database pool, a gentler pace and capped memory use (one big job once took the whole server down).
- **The database moved from MongoDB to PostgreSQL**, with indexes for every listing.

### Security
- **The API no longer returns deleted or unlisted posts**, and posts without an uploader can no longer be deleted through it by regular keys.
- **AI training crawlers** (GPTBot, ClaudeBot, CCBot, Bytespider, Google-Extended and others) are blocked in robots.txt.
- **Unlisted images** are excluded from every public API response.
- **Known scraper ranges** are blocked, and the autotagger image runs a patched Pillow.

---

## v0.2.0 — 2026-01-25

**Tag:** `v0.2.0` · **Commit:** `bde42ca`

Android app release.

### Changes
- **Modern Android UI** — a full redesign with animations, a filter drawer with tag search and suggestions, and clearer rating labels.

### Bug Fixes
- **Mass selection refreshes properly** in the Android app, and image cards and the tags screen build again.

---

## v0.1.0 — 2026-01-23

**Tag:** `v0.1.0` · **Commit:** `9930898`

Android app releases v0.0.2 to v0.1.0, all on launch day.

### Features
- **Sign in with Serika Accounts** in the Android app, including through a login proxy, and Bearer-token auth on the API for apps.
- **Sorting, filters and multi-tag search** in the app, plus comments, favorites and voting.
- **Mass selection** — like, favorite or download many posts at once.
- **Auto-update** — the app downloads and installs new versions itself.

### Bug Fixes
- **Images open by their post number**, tags load on the detail screen, and login works again after a model mismatch.

---

## v0.0.1 — 2026-01-23

**Tag:** `v0.0.1` · **Commit:** `cbe6f28`

Everything from the site's launch on December 8, 2025, plus the first Android app build.

### Features
- **Serika.art launches** — an anime art image board with posts, tags, artists, user profiles, comments, votes and favorites, sign-in through Serika Accounts and anonymous uploads.
- **Tag suggestions** with scoring and complementary tags while uploading.
- **Posts page filters**, sorting (including file size and resolution), infinite scroll and an image count; a /users page.
- **Ratings remembered** in a cookie, a public API with keys and rate limits, image editing, and a Christmas theme.
- **Android app** — the first native build, with automatic builds on every release tag.

### Changes
- **Storage moved to Backblaze B2** from Cloudflare R2.
- **Search engines** get full metadata, Open Graph tags, structured data and a sitemap.

---
