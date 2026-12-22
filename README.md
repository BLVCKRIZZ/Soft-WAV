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
Home's daily rotation shows six songs, balancing Deezer popularity with deeper Soft WAV discoveries and taste-ranked picks. Recently played, saved, and suggested tracks are deferred while fresh alternatives are available.

## iOS and Android apps

The mobile apps use Capacitor to package the shared web interface. Install dependencies, set `SOFTWAV_API_BASE_URL` in the local `.env` file to the HTTPS origin of the deployed Express API, then run:

```bash
npm run cap:sync
npm run cap:open:android
npm run cap:open:ios
```

`cap:sync` refuses to package mobile assets without the HTTPS API origin because music search and playback use the Express `/api` routes. `CORS_ORIGINS` must include the production website origin when it differs from the API host. The Capacitor origins for Android and iOS are allowed by the server.

The Android project requires Android Studio and a supported JDK. Building and signing the iOS app requires macOS and Xcode. The current app identifier is `com.softwav.mobile`; confirm it is available in the relevant store accounts before publishing, because identifiers cannot be changed after release. Do not copy `.env` or server credentials into the mobile bundle.

The in-app account deletion endpoint also requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the API server. Add these as private Render environment variables; never place the service-role key in frontend code or the mobile bundle. The endpoint verifies the signed-in user, deletes that user's app rows, and then deletes the Supabase Auth account.

The public privacy and account-deletion pages are `https://soft-wav.onrender.com/privacy.html` and `https://soft-wav.onrender.com/delete-account.html`. They must be deployed to the public site before using those URLs in store listings. The app includes Google Analytics; disclose it in the applicable Google Play Data safety and Apple privacy forms.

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
