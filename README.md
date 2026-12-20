# Pirate Stats

**Statistics for every movie you've watched on Stremio and Nuvio — from either app, or from both together.**

👉 **[piratestats.stream](https://piratestats.stream)** · [see the example](https://piratestats.stream/?exemplo&lang=en)

![The Pirate Stats dashboard](docs/dashboard.jpg)

[Stremio](https://www.stremio.com) and [Nuvio](https://nuvio.tv) both keep a history of everything you watch, but
neither shows you anything about it. Pirate Stats reads that history (with your permission) — from your Stremio
account, your Nuvio account, or both at once — adds the details of each movie, and shows you how many movies you've
watched, how many hours you've spent on them, which genres, decades, directors and actors you like most, and on which
days and at what times you watch.

## Stremio, Nuvio, or both

Sign in with the app you use. If you use both, sign in with both: the dashboard joins the two histories into one.

| | Stremio | Nuvio |
|---|---|---|
| **Sign in** | A 4-letter code you confirm on Stremio's official page, or email and password | A 6-character code you confirm at [nuvio.tv/link](https://nuvio.tv/link), or email and password |
| **Profiles** | One history per account | You pick a profile (profiles with a PIN ask for it); **Switch profile** changes it |
| **The dashboard** | ✓ | ✓ |
| **Actual playback time and rewatches** | ✓ | — Nuvio doesn't record them |
| **Statistics inside the app** | ✓ The add-on adds them to Stremio's home screen | — (see [Limitations](#limitations)) |

**Both together** — once you're in with one app, click **Add my Nuvio account** (or **Add my Stremio account**)
above the numbers. A movie that's in both counts once, and a switch (**Stremio + Nuvio** / **Stremio** / **Nuvio**)
shows the two together or one at a time. The **Watched on both** tile says how many movies are in both apps and how
many in only one.

## What it shows

**In the dashboard** (in any web browser, for Stremio, Nuvio or both)

- **The headline numbers** — movies watched, hours of movies, movies this year, average IMDb rating, favourite
  genre, decade and director; from Stremio, the actual playback time and the movies you rewatched; with both apps,
  how many movies are in both.
- **Movies over time** — by month (last two years) or by year.
- **Genres, release decades, days of the week and times of day.**
- **The directors, actors and countries** that show up most in what you watch.
- **Highlights** — best and worst rated, the longest, the shortest, the oldest, the one you rewatched most.
- **Movies you left halfway.**
- **The full list of your movies**, with posters, search, filters by genre and by the year you watched them,
  several sort orders, and a button to **download everything as an Excel file**.

Every chart has hover tooltips (listing the movies) and a table view, and **clicking any bar opens a page with all of its movies** — every movie from March 2025, every drama, every Christopher Nolan film, everything you watched on Fridays…

![Charts for genres, decades, days, times of day, directors, actors and countries](docs/charts.jpg)

**Inside Stremio (add-on)**

Once installed, the add-on adds two rows to Stremio's home screen:

- **My statistics** — cards with the headline numbers. Each card opens a page with more detail
  (your latest movies, the most rewatched, days of the week as bars, your best months…).
- **Movies I've watched** — every movie you've watched, which you can sort in *Discover* by most recent,
  oldest, most rewatched or A to Z.

The add-on's **Configure** button opens the full dashboard.

![Statistics cards inside Stremio](docs/stremio-cards.jpg)

**Ten languages** — English, Portuguese (Portugal and Brazil), French, Spanish, Italian, German, Dutch, Polish and Turkish. The dashboard follows your browser's
language (and has a language picker at the top); the add-on uses the language chosen when you install it.

## How to use it

1. Go to **[piratestats.stream](https://piratestats.stream)**.
2. Click **Sign in with my Stremio account** or **Sign in with my Nuvio account**. A short code appears: confirm it
   on Stremio's official page or at [nuvio.tv/link](https://nuvio.tv/link) — the same system each app uses to
   connect a TV. Signing in with email and password also works.
3. See your statistics. Use both apps? Click **Add my Nuvio account** (or **Add my Stremio account**) to join them.
4. To get your statistics inside Stremio as well, click **Install in Stremio**.

Want to see what it looks like first? There's an **[example with a made-up history](https://piratestats.stream/?exemplo&lang=en)**.

## Privacy

- **Your password never goes through Pirate Stats.** With the code you don't even type it; with email
  and password it goes straight from your browser to Stremio or Nuvio.
- The dashboard keeps, only in your browser, the session keys Stremio and Nuvio give it to read your history.
  **Sign out** deletes them (and, on Nuvio, ends that session on Nuvio's side too).
- The add-on's install link carries your Stremio key **encrypted** (AES-GCM) — anyone who saw the link would get
  your statistics, not access to your account. It's still personal: don't share it.
- No database, no logs: none of your history is stored on the server.

## Limitations

**Both apps**

- Only movies are counted; series are left out.
- **Only the last time you watched each movie is kept.** The month, day and time charts use that date: a movie
  watched in 2021 and again in 2023 counts in 2023.
- **Movies marked as watched all at once** (or imported) get the date of that moment. Pirate Stats recognises them
  (3 or more movies less than 10 minutes apart, or 2 less than a minute apart — nobody finishes movies that fast),
  leaves them out of the date-based charts and lists them as "no reliable date".
- Genres, directors, actors, countries, ratings and runtimes come from **Cinemeta**, Stremio's official catalogue,
  which sometimes has mistakes (release years, for example).

**Stremio**

- A movie counts as watched exactly when Stremio says so: once 70 % of it has played, or when you mark it as
  watched. Unmarking it removes it.
- **Rewatches are estimated.** Stremio only counts a movie as watched once — rewatching it never raises its
  counter — so Pirate Stats works out how many times you watched each movie from its total playback time divided by
  its length. The length is the one Stremio's player recorded for the stream you played; when Cinemeta has a longer
  runtime for the movie, that one is used (a stream that reported a wrong, shorter length would otherwise multiply
  the rewatches). If the numbers still look off — say, a movie left playing for hours — untick **Count rewatches by
  playback time** under the headline numbers: every movie then counts once. The add-on follows that choice once you
  install it again.

**Nuvio**

- A movie counts as watched exactly when Nuvio says so: once 90 % of it has played, or when you mark it as watched.
- Nuvio doesn't keep the playback time or how many times you watched a movie, so the "time playing" and
  "rewatched" numbers are left out, and each movie counts once.
- Each Nuvio profile has its own history.
- **The add-on is for Stremio accounts only.** Nuvio's session keys expire and are replaced on every refresh, so an
  install link can't carry one the way it carries Stremio's; an add-on for Nuvio accounts would need the server to
  store them.

**Both together**

- A movie in both apps counts once, with the most recent date. Its rewatches are the higher of the two, not the sum
  (a history imported from one app into the other would otherwise count twice).

These rules are checked by scripts: `scripts/testar-registos.mjs` (a small simulation of Stremio's own recording
logic) and `scripts/testar-datas.mjs` for Stremio, `scripts/testar-nuvio.mjs` for Nuvio and for joining the two
apps, and `scripts/testar-linguas.mjs` for every text in every language.

## For developers

It runs on a **Cloudflare Worker**, with no frameworks and no client-side dependencies: plain HTML, CSS and
JavaScript. The dashboard talks to Stremio and Nuvio straight from your browser; the Worker serves it and runs the
add-on. (The code and its comments are in Portuguese.)

| File | What it does |
|---|---|
| `src/worker.js` | The Stremio add-on (manifest, catalogs, stat cards) and the dashboard server |
| `src/cartao.js` | The stat-card design (SVG), turned into PNG with [resvg](https://github.com/RazrFalcon/resvg) because Stremio's phone and TV apps don't show SVG |
| `public/index.html`, `painel.js`, `estilo.css` | The dashboard |
| `public/estatisticas.js` | The statistics, the same for Stremio and Nuvio, and joining the two — shared by the dashboard and the Worker |
| `public/nuvio.js` | Nuvio sign-in (code, email and password, profiles) and reading its history, turned into the same shape as Stremio's library |
| `public/textos.js`, `textos-mais.js` | Every piece of text in the ten languages — shared by the dashboard and the Worker |
| `src/demo.json` | Example library (real movies, made-up dates); regenerate it with `bun run demo` |
| `ponte/` | A tiny Worker under the old name (`stremio-estatisticas`) that passes every request to the main one, so install links made before the custom domain (on `stremio-estatisticas.malhaviva.workers.dev`) keep working; publish it with `bun run deploy:ponte` |

**Running your own copy** (needs [Bun](https://bun.sh) and a Cloudflare account):

```bash
bun install
echo "SEGREDO=$(openssl rand -base64 32)" > .dev.vars   # key used to encrypt install links
bun run dev                                           # http://localhost:8010 (the example is at /?exemplo)
```

To publish: `bunx wrangler secret put SEGREDO` (once) and `bun run deploy`. Changing `SEGREDO` invalidates any
existing install links. The custom domains are set in `wrangler.toml`: piratestats.stream, and the old
stremiostats.stream, kept for add-ons installed from it.

**Add-on routes:** `/<cfg>/manifest.json`, `/<cfg>/catalog/movie/…`, `/<cfg>/meta/movie/mvest:….json`,
`/<cfg>/configure` (dashboard). `<cfg>` is the encrypted key, or `demo` / `demo-en` / `demo-fr`… for the example.

---

*Independent project, not affiliated with Stremio or Nuvio. "Stremio" and "Nuvio" are trademarks of their owners.*
