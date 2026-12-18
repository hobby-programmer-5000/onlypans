# OnlyPans

> **Hot cookware in your kitchen. Zero paywalls.**  
> A cheeky, wholesome CC0 cookware discovery site built for **GitHub Pages** with zero dependencies.

Every photo on **OnlyPans** is verified **CC0 1.0** or **Public Domain** from official open-license APIs, hosted locally inside `assets/images/` (no broken hotlinks, no CDN dependencies, no tracking cookies), and attributed in [`CREDITS.md`](CREDITS.md) and inside the in-app **Credits & CC0** archive.

## Features

- Zero dependencies and GitHub Pages ready: plain HTML5, CSS3, and vanilla JavaScript with `.nojekyll`. No npm, no build step, and no frameworks.
- Client-side recommendation scoring:
  ```text
  score(pan) = 0.30 * TasteQuizMatch
             + 0.30 * LikedSimilarity (material, category, creator, tag Jaccard, heat proximity)
             + 0.15 * CreatorFollowBoost
             + 0.15 * TagAffinity
             + 0.10 * Popularity
             + SerendipityBoost (filter-bubble breaker)
             - HidePenalty
  ```
- Cold-start taste quiz ("Find Your Pan-mate"): 3 quick questions immediately re-rank your feed and update match percentages.
- Discovery UX patterns:
  - **Netflix-style** horizontal recommendation carousels (*Fresh Off the Burner*, *Because you liked…*, *Wildcard Picks · Beat the Filter Bubble*).
  - **Pinterest-style** masonry and uniform grid toggle with quick-save/like/hide hover overlays and a "More Like This" rail in every detail modal.
  - **Spotify-style** feedback loop (Sizzle/Like, Bookmark, "Not interested" + Undo toast, serendipity picks, and Heat Roulette).
- 8 parody cookware creators (`@iron.daddy`, `@sizzle.single`, `@wok.hei.babe`, `@dutch.curves`, `@copper.royalty`, `@bare.steel`, `@saucy.sam`, `@museum.relic`), all **$0.00/mo**.
- Light and "Midnight Simmer" dark mode persisted locally in `localStorage`.
- Full CC0 provenance and export: click **Copy credit** on any photo, copy the full Markdown table, or download `onlypans-cc0-credits.json`.

## UI/UX & Recommendation System References

- **Pinterest:** Masonry discovery layout, minimal card hierarchy, hover quick-actions, and visual item-to-item similarity ("More Like This").
- **Netflix Research:** Categorized horizontal carousels, explainable contextual rows ("Because you liked…"), and progressive modal detail previews: <https://research.netflix.com/research-area/recommendations>
- **Spotify Engineering:** Taste-onboarding quizzes, explicit positive/negative signals, and serendipity exploration to prevent filter bubbles: <https://engineering.atspotify.com/>
- **Nielsen Norman Group (NN/g):** Explainability tags, frictionless negative feedback ("Not interested" + Undo), and persistent client-side state: <https://www.nngroup.com/>
- **Creative Commons Zero (CC0 1.0):** Public domain dedication standard: <https://creativecommons.org/publicdomain/zero/1.0/>

## Photo Sources

- **Openverse API** (`license=cc0,pdm`): <https://api.openverse.org/v1/> (includes Rawpixel, Flickr CC0, StockSnap, WordPress, Smithsonian, The Met, Rijksmuseum, and Cleveland Museum of Art)
- **Wikimedia Commons API** (strictly filtered to CC0 / Public Domain): <https://commons.wikimedia.org/w/api.php>

See [`CREDITS.md`](CREDITS.md) for the complete photo-by-photo attribution table.

## Deploy to GitHub Pages (1 minute)

1. Push the contents of this folder to a GitHub repository (e.g., `your-username/onlypans`).
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch** → `main` / `/ (root)`.
4. Save to publish with zero build step.

## Run Locally

Just double-click `index.html`, or run a local server:

```bash
python -m http.server 8000
# then open http://localhost:8000
```

## Contributors

- **[@hobby-programmer-5000](https://github.com/hobby-programmer-5000)** (Project Owner & Creative Director): concept, CC0/attribution requirements, English site direction, UX goals, and release sign-off.
- **[@gemini-code-assist](https://github.com/gemini-code-assist)** (Google Antigravity): CC0 photo harvesting and visual curation, static site implementation, recommendation scoring, documentation, and verification.

See [`CONTRIBUTORS.md`](CONTRIBUTORS.md) for the full role breakdown and [`CREDITS.md`](CREDITS.md) for photo-by-photo CC0 credits.

## License

Code is released under the **MIT License**. Photographs remain **CC0 1.0 / Public Domain** as verified and documented in [`CREDITS.md`](CREDITS.md).
