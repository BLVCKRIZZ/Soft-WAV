# Soft WAV

Soft WAV is a music-discovery experience that keeps its own recommendation logic and uses external providers only for supplemental discovery and preview support.

## Frontend structure

The app has a separate HTML entry page for each main area:

- `home.html`
- `discover.html`
- `artists.html`
- `library.html`
- `generate playlist.html`
- `suggest artist.html`

`the-soft-wave.html` remains as a home-page entry for older links. Run the app with `npm start`; each entry loads the shared markup from `app-shell.html` and the ordered scripts from `js/app-shell.js`. Navigation updates the address to the corresponding HTML page while reusing the loaded app, and each page also works when opened directly.

- `styles.css` contains the app styles.
- `js/data.js` and `js/state.js` hold the artist catalog, shared state, and common helpers.
- `js/pages/` contains the view renderers and artist-catalog interactions.
- `js/features/` contains the playlist generator, saved playlists, audio/detail panel, chat, and artist suggestions.
- `js/auth.js` initializes the app and handles Supabase auth.

The shared shell keeps layout, authentication, and playback consistent between pages. Entry pages show a branded loading screen while the shell loads. Guest access and the latest generated playlist are remembered for the current browser tab; guest favorites are saved on the device and synced after sign-in. On mobile, Discovery Chat opens as a dismissible bottom sheet with keyboard-aware layout and starter prompts. Keep the script order in `js/app-shell.js`; the existing inline UI handlers expect globally available functions.

Mood suggestions on Home, Discover, and the playlist builder rotate daily from the shared mood catalog.

## Email confirmation redirects

Signup confirmation returns to the page where the user created their account. In the hosted Supabase project, set **Authentication → URL Configuration → Site URL** to the public site origin and add the deployed site URL (for example, `https://your-site.example/**`) to **Redirect URLs**. Supabase only accepts confirmation redirects that are on this allowlist. `supabase/config.toml` configures local development only.

## Deezer integration

The project now includes a modular Deezer provider and backend proxy layer that keeps all external API calls on the server side.

### Security and compliance rules

- No Deezer credentials are exposed in frontend JavaScript.
- Public preview URLs are used only when Deezer provides them.
- Full-song downloads, scraping, or redistribution are not implemented.
- The Soft WAV recommendation engine remains independent from Deezer.

### Environment variables

Use the template in `.env.example` and keep your real values in `.env` locally.

```bash
cp .env.example .env
```

### Endpoints

- `GET /api/deezer/health`
- `GET /api/deezer/search?q=artist+track&limit=5`
- `GET /api/deezer/track/:id`
- `GET /api/deezer/artist/:id`
- `GET /api/deezer/album/:id`

### Provider structure

```text
providers/
  deezer/
    index.js
backend/
  deezer.js
```

This keeps the Deezer logic replaceable without rewriting the rest of the platform.
