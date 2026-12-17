// ============================================================
// STATE
// ============================================================

const ADMIN_EMAILS = new Set(['lebea.delmon@gmail.com', 'deleelebea@gmail.com']);
const API_BASE_URL = String(
  window.SOFTWAV_API_BASE_URL ||
  (window.location.hostname.endsWith('.github.io') ? 'https://soft-wav.onrender.com' : '')
).replace(/\/+$/, '');
let isAdmin = false;
let selectedAIProvider = 'openrouter';
let selectedAIModel = 'google/gemini-3.5-flash-lite';
let currentUser = null;
let currentFilter = 'all';
let selectMode = false;
/** @type {Set<string>} */
let selectedArtistSet = new Set();
let selectedMood = '';
let selectedMoods = [];
let selectedLength = 10;
/** @type {string[]|null} null = all artists */
let selectedArtistIds = null;
let favoriteArtistIds = new Set();
let poolSearchQuery = '';
const chatSaveableMessages = {};
/** @typedef {{artist:string,track:string,reason?:string,locked?:boolean,feedback?:number,replacementReason?:string}} SavedPlaylistTrack */
/** @typedef {{moodDescription?:string,selectedMoods?:string[],artistIds?:string[],selectedArtists?:string[],trackCount?:number,generationPreferences?:{energy?:string,stayCloseToMood?:boolean},context?:Record<string,string>,trackFeedback?:Record<string,{rating:number,artist:string,track:string}>}} PlaylistRecipe */
/** @typedef {{label?:string,title?:string,createdAt?:string,recipe?:PlaylistRecipe,tracks:SavedPlaylistTrack[]}} PlaylistVersion */
/** @type {ChatMessage[]} */
let chatHistory = [];
let activeArtistId = null;
const DAILY_MOOD_COUNT = 8;
const STREAMING_SERVICE_STORAGE_KEY = 'softWavStreamingService';
const STREAMING_SERVICES = Object.freeze({
  spotify: Object.freeze({ name: 'Spotify', color: '#1DB954' }),
  appleMusic: Object.freeze({ name: 'Apple Music', color: '#FA243C' }),
  youtubeMusic: Object.freeze({ name: 'YouTube Music', color: '#FF0000' }),
  deezer: Object.freeze({ name: 'Deezer', color: '#EF5466' }),
});
const STREAMING_SERVICE_ICON_PATHS = Object.freeze({
  spotify: 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z',
  appleMusic: 'M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026-.747.043-1.49.123-2.193.4-1.336.53-2.3 1.452-2.865 2.78-.192.448-.292.925-.363 1.408-.056.392-.088.785-.1 1.18 0 .032-.007.062-.01.093v12.223c.01.14.017.283.027.424.05.815.154 1.624.497 2.373.65 1.42 1.738 2.353 3.234 2.801.42.127.856.187 1.293.228.555.053 1.11.06 1.667.06h11.03a12.5 12.5 0 001.57-.1c.822-.106 1.596-.35 2.295-.81a5.046 5.046 0 001.88-2.207c.186-.42.293-.87.37-1.324.113-.675.138-1.358.137-2.04-.002-3.8 0-7.595-.003-11.393zm-6.423 3.99v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.045-1.773-.6-1.943-1.536a1.88 1.88 0 011.038-2.022c.323-.16.67-.25 1.018-.324.378-.082.758-.153 1.134-.24.274-.063.457-.23.51-.516a.904.904 0 00.02-.193c0-1.815 0-3.63-.002-5.443a.725.725 0 00-.026-.185c-.04-.15-.15-.243-.304-.234-.16.01-.318.035-.475.066-.76.15-1.52.303-2.28.456l-2.325.47-1.374.278c-.016.003-.032.01-.048.013-.277.077-.377.203-.39.49-.002.042 0 .086 0 .13-.002 2.602 0 5.204-.003 7.805 0 .42-.047.836-.215 1.227-.278.64-.77 1.04-1.434 1.233-.35.1-.71.16-1.075.172-.96.036-1.755-.6-1.92-1.544-.14-.812.23-1.685 1.154-2.075.357-.15.73-.232 1.108-.31.287-.06.575-.116.86-.177.383-.083.583-.323.6-.714v-.15c0-2.96 0-5.922.002-8.882 0-.123.013-.25.042-.37.07-.285.273-.448.546-.518.255-.066.515-.112.774-.165.733-.15 1.466-.296 2.2-.444l2.27-.46c.67-.134 1.34-.27 2.01-.403.22-.043.442-.088.663-.106.31-.025.523.17.554.482.008.073.012.148.012.223.002 1.91.002 3.822 0 5.732z',
  youtubeMusic: 'M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm0 19.104c-3.924 0-7.104-3.18-7.104-7.104S8.076 4.896 12 4.896s7.104 3.18 7.104 7.104-3.18 7.104-7.104 7.104zm0-13.332c-3.432 0-6.228 2.796-6.228 6.228S8.568 18.228 12 18.228s6.228-2.796 6.228-6.228S15.432 5.772 12 5.772zM9.684 15.54V8.46L15.816 12l-6.132 3.54z',
  deezer: 'M.693 10.024c.381 0 .693-1.256.693-2.807 0-1.55-.312-2.807-.693-2.807C.312 4.41 0 5.666 0 7.217s.312 2.808.693 2.808ZM21.038 1.56c-.364 0-.684.805-.91 2.096C19.765 1.446 19.184 0 18.526 0c-.78 0-1.464 2.036-1.784 5-.312-2.158-.788-3.536-1.325-3.536-.745 0-1.386 2.704-1.62 6.472-.442-1.932-1.083-3.145-1.793-3.145s-1.35 1.213-1.793 3.145c-.242-3.76-.874-6.463-1.628-6.463-.537 0-1.013 1.378-1.325 3.535C6.938 2.036 6.262 0 5.474 0c-.658 0-1.247 1.447-1.602 3.665-.217-1.291-.546-2.105-.91-2.105-.675 0-1.221 2.807-1.221 6.272 0 3.466.546 6.273 1.221 6.273.277 0 .537-.476.736-1.273.32 2.928.996 4.938 1.776 4.938.606 0 1.143-1.204 1.507-3.11.251 3.622.875 6.195 1.602 6.195.46 0 .875-1.023 1.187-2.677C10.142 21.6 11 24 12.004 24c1.005 0 1.863-2.4 2.235-5.822.312 1.654.727 2.677 1.186 2.677.728 0 1.352-2.573 1.603-6.195.364 1.906.9 3.11 1.507 3.11.78 0 1.455-2.01 1.775-4.938.208.797.46 1.273.737 1.273.675 0 1.22-2.807 1.22-6.273-.008-3.457-.553-6.272-1.23-6.272ZM23.307 10.024c.381 0 .693-1.256.693-2.807 0-1.55-.312-2.807-.693-2.807-.381 0-.693 1.256-.693 2.807s.312 2.808.693 2.808Z',
});
let selectedStreamingServiceKey = loadStreamingServicePreference();

function shuffleMoodCatalogForDay(dayNumber) {
  const shuffled = [...MOOD_CATALOG];
  let seed = (dayNumber ^ 0x9e3779b9) >>> 0;
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const swapIndex = seed % (index + 1);
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function getDailyMoodSuggestions(count = DAILY_MOOD_COUNT, date = new Date()) {
  const requestedCount = Number.isFinite(count) ? Math.floor(count) : 0;
  const resultCount = Math.max(0, Math.min(MOOD_CATALOG.length, requestedCount));
  const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const shuffled = shuffleMoodCatalogForDay(dayNumber);
  const dailyMoodCount = Math.min(DAILY_MOOD_COUNT, MOOD_CATALOG.length);
  const yesterday = new Set(shuffleMoodCatalogForDay(dayNumber - 1).slice(0, dailyMoodCount).map(mood => mood.name));

  if (
    dailyMoodCount < MOOD_CATALOG.length &&
    shuffled.slice(0, dailyMoodCount).every(mood => yesterday.has(mood.name))
  ) {
    [shuffled[dailyMoodCount - 1], shuffled[dailyMoodCount]] = [shuffled[dailyMoodCount], shuffled[dailyMoodCount - 1]];
  }

  return shuffled.slice(0, resultCount);
}

const LAST_GENERATED_PLAYLIST_STORAGE_KEY = 'softWavLastGeneratedPlaylist';

function loadLastGeneratedPlaylist() {
  try {
    const raw = sessionStorage.getItem(LAST_GENERATED_PLAYLIST_STORAGE_KEY);
    if (!raw) return null;
    const playlist = JSON.parse(raw);
    if (
      typeof playlist?.title === 'string' &&
      typeof playlist?.mood === 'string' &&
      Array.isArray(playlist.tracks) &&
      playlist.tracks.every(track => typeof track?.artist === 'string' && typeof track?.track === 'string')
    ) return playlist;
    sessionStorage.removeItem(LAST_GENERATED_PLAYLIST_STORAGE_KEY);
  } catch (error) {
    console.warn('Recent playlist could not be restored for this tab:', error);
  }
  return null;
}

function persistLastGeneratedPlaylist() {
  try {
    if (lastGeneratedPlaylist) {
      sessionStorage.setItem(LAST_GENERATED_PLAYLIST_STORAGE_KEY, JSON.stringify(lastGeneratedPlaylist));
    } else {
      sessionStorage.removeItem(LAST_GENERATED_PLAYLIST_STORAGE_KEY);
    }
  } catch (error) {
    console.warn('Recent playlist could not be saved for page navigation:', error);
  }
}

/** @type {{title:string,mood:string,recipe?:PlaylistRecipe,versions?:PlaylistVersion[],tracks:SavedPlaylistTrack[]}|null} */
let lastGeneratedPlaylist = loadLastGeneratedPlaylist();
let savedPlaylistPlayback = null;
let pendingPlaylistFeedback = {};

function apiUrl(path) {
  const endpoint = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${endpoint}` : endpoint;
}

function loadStreamingServicePreference() {
  try {
    const serviceKey = localStorage.getItem(STREAMING_SERVICE_STORAGE_KEY);
    return Object.prototype.hasOwnProperty.call(STREAMING_SERVICES, serviceKey) ? serviceKey : null;
  } catch (error) {
    console.warn('Streaming service preference could not be restored:', error);
    return null;
  }
}

function getPreferredStreamingServiceKey() {
  return selectedStreamingServiceKey;
}

function getActiveStreamingServiceKey() {
  return selectedStreamingServiceKey || 'spotify';
}

function getSelectedStreamingServiceName() {
  return STREAMING_SERVICES[getActiveStreamingServiceKey()].name;
}

function getStreamingServiceSearchUrl(query, serviceKey = getActiveStreamingServiceKey()) {
  const search = String(query || '').trim();
  const encoded = encodeURIComponent(search);

  switch (serviceKey) {
    case 'appleMusic':
      return `https://music.apple.com/search?term=${encoded}`;
    case 'youtubeMusic':
      return `https://music.youtube.com/search?q=${encoded}`;
    case 'deezer':
      return `https://www.deezer.com/search/${encoded}`;
    default:
      return `https://open.spotify.com/search/${encoded}`;
  }
}

function renderStreamingServiceIcon(serviceKey) {
  const key = Object.prototype.hasOwnProperty.call(STREAMING_SERVICES, serviceKey) ? serviceKey : getActiveStreamingServiceKey();
  const service = STREAMING_SERVICES[key];
  return `<svg class="streaming-service-icon-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="${service.color}" d="${STREAMING_SERVICE_ICON_PATHS[key]}"></path></svg>`;
}

function renderStreamingServiceLink(query, className = 'ai-track-link') {
  const search = String(query || '').trim();
  const serviceKey = getActiveStreamingServiceKey();
  const service = STREAMING_SERVICES[serviceKey];
  return `<a class="${escapeHtml(className)} streaming-service-link" href="${getStreamingServiceSearchUrl(search, serviceKey)}" target="_blank" rel="noopener noreferrer" data-streaming-service-link data-streaming-query="${escapeHtml(search)}" aria-label="Search for ${escapeHtml(search)} on ${service.name}"><span class="streaming-service-icon">${renderStreamingServiceIcon(serviceKey)}</span><span class="streaming-service-label">${service.name}</span></a>`;
}

function setStreamingServicePreference(serviceKey) {
  if (!Object.prototype.hasOwnProperty.call(STREAMING_SERVICES, serviceKey)) {
    throw new Error('Choose a supported streaming service.');
  }

  selectedStreamingServiceKey = serviceKey;
  try {
    localStorage.setItem(STREAMING_SERVICE_STORAGE_KEY, serviceKey);
    return true;
  } catch (error) {
    console.warn('Streaming service preference could not be saved:', error);
    return false;
  }
}

function updateStreamingServiceControl() {
  const control = document.getElementById('streamingServiceControl');
  if (!control) return;

  const serviceKey = getActiveStreamingServiceKey();
  const service = STREAMING_SERVICES[serviceKey];
  const icon = document.getElementById('streamingServiceControlIcon');
  const label = document.getElementById('streamingServiceControlName');
  if (icon) icon.innerHTML = renderStreamingServiceIcon(serviceKey);
  if (label) label.textContent = service.name;
  control.hidden = !selectedStreamingServiceKey;
  control.setAttribute('aria-label', `Listening service: ${service.name}. Change service`);
  control.title = `Listening on ${service.name}. Change service`;
}

function updateStreamingServiceLinks(root = document) {
  const serviceKey = getActiveStreamingServiceKey();
  const service = STREAMING_SERVICES[serviceKey];
  root.querySelectorAll('[data-streaming-service-link]').forEach((link) => {
    const query = link.dataset.streamingQuery || '';
    const icon = link.querySelector('.streaming-service-icon');
    const label = link.querySelector('.streaming-service-label');
    link.href = getStreamingServiceSearchUrl(query, serviceKey);
    link.setAttribute('aria-label', `Search for ${query} on ${service.name}`);
    if (icon) icon.innerHTML = renderStreamingServiceIcon(serviceKey);
    if (label) label.textContent = service.name;
  });
  updateStreamingServiceControl();
}

// ============================================================
// USER PROFILE — persisted in localStorage
// ============================================================

function loadUserProfile() {
  try {
    const raw = localStorage.getItem('tsw_profile');
    if (raw) return JSON.parse(raw);
  } catch(e) {}
  return { artistInterests: {}, moodHistory: {}, sessionCount: 0, lastVisit: null };
}

function saveUserProfile() {
  try { localStorage.setItem('tsw_profile', JSON.stringify(userProfile)); } catch(e) {}
}

/**
 * Called whenever the user expresses interest in an artist or a mood.
 * @param {string|null} artistId
 * @param {string|null} mood
 */
function updateUserProfile(artistId, mood) {
  if (artistId) {
    userProfile.artistInterests[artistId] = (userProfile.artistInterests[artistId] || 0) + 1;
  }
  if (mood) {
    userProfile.moodHistory[mood] = (userProfile.moodHistory[mood] || 0) + 1;
  }
  saveUserProfile();
}

function syncSelectedMoodText() {
  selectedMood = selectedMoods.length ? selectedMoods.join(' + ') : '';
}

/** Returns the user's top artist (most queried) or null */
function topProfileArtist() {
  const entries = Object.entries(userProfile.artistInterests);
  if (!entries.length) return null;
  const topId = entries.sort((a, b) => b[1] - a[1])[0][0];
  return ARTISTS.find(a => a.id === topId) || null;
}

/** Returns the user's top mood or null */
function topProfileMood() {
  const entries = Object.entries(userProfile.moodHistory);
  if (!entries.length) return null;
  return entries.sort((a, b) => b[1] - a[1])[0][0];
}

/** @type {{ artistInterests: Object.<string,number>, moodHistory: Object.<string,number>, sessionCount: number, lastVisit: string|null }} */
let userProfile = loadUserProfile();
// Increment session count on load
userProfile.sessionCount = (userProfile.sessionCount || 0) + 1;
userProfile.lastVisit = new Date().toISOString();
saveUserProfile();

async function callSharedAI(messages, temperature = 0.35) {
  const { data: sessionData, error: sessionError } = await _supabase.auth.getSession();
  if (sessionError) throw new Error(`Could not verify your sign-in: ${sessionError.message}`);
  if (!sessionData?.session) {
    openSignIn('Sign in again to use the AI features.');
    throw new Error('Sign in to use the AI features.');
  }

  const { data, error } = await _supabase.functions.invoke('curator', {
    body: {
      messages,
      temperature,
      ...(isAdmin ? { provider: selectedAIProvider, model: selectedAIModel } : {})
    }
  });
  if (error) {
    let detail = '';
    try {
      const response = error.context;
      if (response && typeof response.clone === 'function') {
        const responseBody = await response.clone().json();
        detail = responseBody?.error || '';
      }
    } catch {}
    if (error.message?.includes('Failed to send a request to the Edge Function')) {
      throw new Error('The shared AI function is not deployed or reachable. Deploy the curator function to Supabase project mbecdcimfjodnjihfmwz.');
    }
    throw new Error(detail || error.message || 'The shared AI service is unavailable.');
  }
  if (typeof data?.text !== 'string' || !data.text.trim()) throw new Error(data?.error || 'The AI returned no text.');
  return data.text;
}

async function callGemini(prompt, temperature = 0.85) {
  return callSharedAI([{ role: 'user', content: prompt }], temperature);
}

async function callOpenRouter(messages, temperature = 0.75) {
  return callSharedAI(messages, temperature);
}

async function callCurator(prompt, temperature = 0.35, system = 'Return only the requested JSON. Do not invent catalog IDs or tracks.') {
  return callSharedAI([
    { role: 'system', content: system },
    { role: 'user', content: prompt }
  ], temperature);
}

function openAdminSettings() {
  if (!isAdmin) return;
  document.getElementById('adminAIProvider').value = selectedAIProvider;
  document.getElementById('adminAIModel').value = selectedAIModel;
  document.getElementById('adminSettingsModal').classList.add('open');
}

function closeAdminSettings() {
  document.getElementById('adminSettingsModal').classList.remove('open');
}

function saveAdminAISettings() {
  if (!isAdmin) return;
  selectedAIProvider = document.getElementById('adminAIProvider').value;
  selectedAIModel = document.getElementById('adminAIModel').value.trim() || 'google/gemini-3.5-flash-lite';
  closeAdminSettings();
  showTooltip('AI settings applied for this session');
}

function artistContextBlock(artists) {
  return artists.map(a =>
    `- ${a.name} (${a.genre}): ${a.about} Sound: ${a.sound}. Moods: ${a.moods.join(', ')}. Known tracks: ${a.tracks.join(', ')}.`
  ).join('\n');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function safeMusicLink(value, allowedHosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && allowedHosts.includes(url.hostname) ? url.href : '';
  } catch { return ''; }
}

function normalizeSearchText(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

async function verifyTracksWithDeezer(tracks) {
  const engine = globalThis.SoftWavRecommendationEngine;
  if (!engine || typeof engine.findExactDeezerTrackMatch !== 'function') {
    throw new Error('Deezer track verification is unavailable.');
  }

  const verified = new Array(tracks.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < tracks.length) {
      const index = nextIndex++;
      const track = tracks[index];
      const artist = String(track.artist || '').trim();
      const title = String(track.track || '').trim();
      const query = [artist, title].filter(Boolean).join(' ');
      const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(query)}&limit=10`));
      if (!response.ok) throw new Error(`Deezer track verification failed (${response.status}).`);

      const payload = await response.json();
      const match = engine.findExactDeezerTrackMatch(track, payload?.results);
      if (!match) continue;

      verified[index] = {
        ...track,
        artist: match.artist?.name || track.artist,
        track: match.title || track.track,
        links: { ...(track.links || {}), deezer: match.link || '' },
        identifiers: { ...(track.identifiers || {}), deezerTrackId: match.id || null },
        sources: {
          ...(track.sources || {}),
          deezer: {
            ...(track.sources?.deezer || {}),
            album: match.album?.title || track.sources?.deezer?.album || '',
            duration: match.duration || track.sources?.deezer?.duration || 0,
          },
        },
      };
    }
  };

  await Promise.all(Array.from({ length: Math.min(3, tracks.length) }, worker));
  return verified.filter(Boolean);
}

async function completeVerifiedPlaylistTracks(tracks, candidates, expectedCount, mood) {
  const verified = await verifyTracksWithDeezer(tracks);
  const seenTrackIds = new Set(verified.map(track => track.trackId));
  const selectedTrackIds = new Set(tracks.map(track => track.trackId));
  const alternatives = candidates.filter(track => !selectedTrackIds.has(track.trackId));

  for (let index = 0; index < alternatives.length && verified.length < expectedCount; index += 6) {
    const replacements = await verifyTracksWithDeezer(alternatives.slice(index, index + 6));
    replacements.forEach(track => {
      if (seenTrackIds.has(track.trackId)) return;
      seenTrackIds.add(track.trackId);
      verified.push({ ...track, reason: track.reason || buildTrackReason(track, mood) });
    });
  }

  return verified.slice(0, expectedCount);
}

async function searchDeezerPlaylistAlternatives(artistNames, existingTracks, expectedCount, mood, avoidTerms = []) {
  const seenTracks = new Set(existingTracks.map(track =>
    `${normalizeSearchText(track.artist)}::${normalizeSearchText(track.track)}`
  ));
  const names = [...new Set(artistNames.map(name => String(name || '').trim()).filter(Boolean))];
  const results = [];
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < names.length && existingTracks.length + results.length < expectedCount) {
      const artistName = names[nextIndex++];
      const artistKey = normalizeSearchText(artistName);
      if (!artistKey || avoidTerms.some(term => artistKey === term || artistKey.includes(term))) continue;

      try {
        const response = await fetch(apiUrl(`/api/deezer/search?q=${encodeURIComponent(artistName)}&limit=10`));
        if (!response.ok) continue;
        const payload = await response.json();
        for (const match of payload?.results || []) {
          const artist = String(match?.artist?.name || '').trim();
          const track = String(match?.title || '').trim();
          const key = `${normalizeSearchText(artist)}::${normalizeSearchText(track)}`;
          if (!artist || !track || normalizeSearchText(artist) !== artistKey || seenTracks.has(key)) continue;
          seenTracks.add(key);
          const candidate = {
            trackId: `deezer::${match.id || key}`,
            artist,
            track,
            links: { deezer: match.link || '' },
            identifiers: { deezerTrackId: match.id ? String(match.id) : '' },
            sources: { deezer: { album: match.album?.title || '', duration: Number(match.duration) || 0 } },
            genres: [],
            tags: [],
            softWaveScore: 0,
            reason: ''
          };
          candidate.softWaveScore = localSoftWaveScore(candidate, mood, new Set());
          candidate.reason = buildTrackReason(candidate, mood);
          results.push(candidate);
          if (existingTracks.length + results.length >= expectedCount) break;
        }
      } catch (error) {
        console.warn(`Deezer fallback search failed for ${artistName}:`, error);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(3, names.length) }, worker));
  return results.slice(0, Math.max(0, expectedCount - existingTracks.length));
}

function scoreAudiusTrackMatch(track, query) {
  const rawTitle = String(track?.title || '').trim();
  const rawArtist = String(track?.artist || '').trim();
  const queryText = normalizeSearchText(query || '');
  let score = 0;

  if (!queryText) return score;

  if (track?.isStreamable === false || track?.isStreamGated === true) return -9999;
  if (track?.remixOf && Object.keys(track.remixOf).length) score -= 100;
  if (track?.playable === false) return -9999;

  const titleText = normalizeSearchText(rawTitle);
  const artistText = normalizeSearchText(rawArtist);
  if (titleText.includes(queryText)) score += 40;
  if (artistText.includes(queryText)) score += 30;
  if (rawTitle.toLowerCase().includes(queryText.toLowerCase())) score += 15;

  const isLikelyOriginal = !/(remix|cover|edit|bootleg|flip|rework|live|radio|instrumental|mashup|mix)/i.test(`${rawTitle} ${rawArtist}`);
  if (isLikelyOriginal) score += 25;
  if ((track?.remixOf === null || track?.remixOf === undefined) && !/(remix|cover|edit|bootleg|flip|rework|live|radio|instrumental|mashup|mix)/i.test(`${rawTitle} ${rawArtist}`)) score += 35;

  const titleIsShort = titleText.length <= 40;
  if (titleIsShort && artistText && titleText.includes(artistText.split(' ')[0])) score += 10;

  if (track?.trackCid || track?.previewCid || track?.stream_url) score += 10;

  return score;
}

function sortAudiusResults(results, query) {
  return [...results].sort((a, b) => {
    const scoreA = scoreAudiusTrackMatch(a, query);
    const scoreB = scoreAudiusTrackMatch(b, query);
    return scoreB - scoreA;
  });
}

function levenshteinDistance(left, right) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[right.length];
}

function scoreArtistSearch(artist, query) {
  const q = normalizeSearchText(query);
  if (!q) return 0;
  const name = normalizeSearchText(artist.name);
  const aliases = (artist.aliases || []).map(normalizeSearchText);
  if (name === q || aliases.includes(q)) return 100;
  if (name.startsWith(q) || aliases.some(alias => alias.startsWith(q))) return 85;
  if ([name, ...aliases].some(value => value.includes(q))) return 75;
  const searchable = [artist.genre, ...(artist.moods || []), ...(artist.tracks || [])].map(normalizeSearchText);
  if (searchable.some(value => value.includes(q))) return 60;
  if (q.length >= 4) {
    const distance = Math.min(...[name, ...aliases].map(value => levenshteinDistance(q, value)));
    if (distance <= (q.length >= 8 ? 2 : 1)) return 40 - distance;
  }
  return 0;
}

function searchArtistCatalog(query, artists = ARTISTS) {
  return artists.map(artist => ({ artist, score: scoreArtistSearch(artist, query) }))
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.artist.name.localeCompare(b.artist.name));
}

function findCatalogArtist(name, artists = ARTISTS) {
  const normalized = normalizeSearchText(name);
  if (!normalized) return null;
  return artists.find(artist => normalizeSearchText(artist.name) === normalized ||
    (artist.aliases || []).some(alias => normalizeSearchText(alias) === normalized)) || null;
}

function findArtistMentions(query, artists = ARTISTS) {
  const normalizedQuery = ` ${normalizeSearchText(query)} `;
  return artists.filter(artist => artist.verified !== false && [artist.name, ...(artist.aliases || [])].some(name => {
    const normalizedName = normalizeSearchText(name);
    return normalizedName && normalizedQuery.includes(` ${normalizedName} `);
  }));
}

function parseModelJson(text) {
  const raw = String(text ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace < firstBrace) throw new Error('The AI returned an invalid response. Please try again.');
  try { return JSON.parse(raw.slice(firstBrace, lastBrace + 1)); }
  catch { throw new Error('The AI returned invalid JSON. Please try again.'); }
}

function getCatalogTracks(artistIds = ARTISTS.map(a => a.id)) {
  const allowed = new Set(artistIds);
  return ARTISTS.filter(artist => allowed.has(artist.id) && artist.verified !== false)
    .flatMap(artist => (artist.tracks || []).map((track, index) => ({
      trackId: `${artist.id}::${index}`,
      artistId: artist.id,
      artist: artist.name,
      track
    })));
}

function loadTrackFeedback() {
  try { return JSON.parse(localStorage.getItem('tsw_track_feedback') || '{}'); }
  catch { return {}; }
}

function hashText(value = '') {
  return Array.from(String(value || '')).reduce((acc, char) => {
    return (acc * 31 + char.charCodeAt(0)) >>> 0;
  }, 0);
}

function buildTrackReason(track, mood) {
  const artist = findCatalogArtist(track.artist) || {};
  const moodLabel = String(mood || '').trim() || 'this vibe';
  const title = String(track.track || '').trim();
  const artistName = String(track.artist || '').trim();
  const moodWords = normalizeSearchText(moodLabel).split(/\s+/).filter(Boolean).slice(0, 4);
  const artistMoodText = (artist.moods || []).slice(0, 2).join(', ');
  const titleText = normalizeSearchText(title);
  const vibeHint = moodWords.some(word => titleText.includes(word) || normalizeSearchText(artistName).includes(word) || normalizeSearchText(artistMoodText).includes(word))
    ? 'keeps the emotional arc in focus'
    : 'keeps the texture warm and intentional';
  const moodAnchor = artistMoodText ? `with ${artistMoodText.toLowerCase()}` : 'with a steady, melodic pulse';
  return `${artistName} fits ${moodLabel} ${moodAnchor}, and “${title}” ${vibeHint} without drifting away from the core sound.`;
}

function localSoftWaveScore(track, mood, previousArtists = new Set()) {
  const artist = findCatalogArtist(track.artist) || {};
  const moodTerms = normalizeSearchText(mood).split(/\s+/).filter(term => term.length > 2);
  const trackText = normalizeSearchText(`${track.track} ${track.artist} ${(artist?.genre || '')} ${(artist?.moods || []).join(' ')} ${(artist?.sound || '')}`);
  const artistMoodTerms = (artist?.moods || []).map(m => normalizeSearchText(m)).filter(Boolean);
  const moodMatchScore = moodTerms.length
    ? moodTerms.reduce((sum, term) => sum + (trackText.includes(term) ? 1 : 0), 0) / moodTerms.length
    : 0;
  const artistMoodScore = artistMoodTerms.length
    ? moodTerms.reduce((sum, term) => {
        const match = artistMoodTerms.some(moodTerm => moodTerm.includes(term) || term.includes(moodTerm));
        return sum + (match ? 1 : 0);
      }, 0) / Math.max(1, moodTerms.length)
    : 0;
  const titleScore = moodTerms.length
    ? moodTerms.reduce((sum, term) => sum + (normalizeSearchText(track.track || '').includes(term) ? 1 : 0), 0) / Math.max(1, moodTerms.length)
    : 0;
  const profileInterest = userProfile.artistInterests[artist?.id] || 0;
  const feedbackKey = `${normalizeSearchText(track.artist)}::${normalizeSearchText(track.track)}`;
  const feedback = Math.max(-1, Math.min(1, Number(loadTrackFeedback()[feedbackKey]) || 0));
  const novelty = previousArtists.has(normalizeSearchText(track.artist)) ? 0.45 : 1;
  const genreKeywords = normalizeSearchText(artist?.genre || '').split(/\s+/).filter(Boolean);
  const genreFit = moodTerms.length
    ? moodTerms.filter(term => genreKeywords.includes(term)).length / Math.max(1, moodTerms.length)
    : 0;
  const rotationBoost = ((hashText(`${track.artist}::${track.track}`) % 11) + 1) / 12;
  const score = 0.32 * moodMatchScore + 0.24 * artistMoodScore + 0.18 * titleScore + 0.12 * genreFit + 0.08 * Math.min(profileInterest / 5, 1) + 0.10 * novelty + 0.06 * (0.5 + feedback / 2) + 0.05 * rotationBoost;
  return Math.round(Math.max(0, Math.min(1, score)) * 100);
}

async function fetchUnifiedMusicCandidates(artistPool, mood, limit) {
  const referenceSeeds = String(document.getElementById('ctxReferenceArtists')?.value || '')
    .split(/[,;\n]+/).map(name => name.trim().slice(0, 120)).filter(Boolean).slice(0, 3)
    .map(name => findCatalogArtist(name) || { id: `reference-${normalizeSearchText(name)}`, name, genre: '', moods: [], sound: '', tracks: [] });
  const preferredArtists = [...artistPool].sort((left, right) =>
    (userProfile.artistInterests[right.id] || 0) - (userProfile.artistInterests[left.id] || 0));
  const seenSeeds = new Set();
  const seedArtists = [...referenceSeeds, ...preferredArtists]
    .filter(artist => {
      const name = normalizeSearchText(artist.name);
      if (!name || seenSeeds.has(name)) return false;
      seenSeeds.add(name);
      return true;
    })
    .slice(0, 5)
    .map(artist => ({ id: artist.id, name: artist.name, genre: artist.genre, moods: artist.moods, sound: artist.sound, tracks: artist.tracks }));
  const { data, error } = await _supabase.functions.invoke('music-knowledge', {
    body: {
      seedArtists,
      mood,
      limit: Math.min(60, Math.max(20, limit * 4)),
      feedback: loadTrackFeedback(),
      artistPreferences: Object.fromEntries(ARTISTS.map(artist => [normalizeSearchText(artist.name), userProfile.artistInterests[artist.id] || 0])),
      previousArtists: lastGeneratedPlaylist?.tracks.map(track => track.artist) || []
    }
  });
  if (error) {
    if (error.message?.includes('Failed to send a request to the Edge Function')) {
      throw new Error('The music-knowledge function is not deployed or reachable in Supabase project mbecdcimfjodnjihfmwz.');
    }
    throw new Error(error.message || 'Music knowledge service is unavailable.');
  }
  if (!data || !Array.isArray(data.candidates)) throw new Error(data?.error || 'Music knowledge service returned an invalid response.');
  return data;
}

function validateTrackList(data, candidates, expectedCount, avoidList = '') {
  if (!data || !Array.isArray(data.tracks)) throw new Error('The AI did not return a track list.');
  if (data.tracks.length !== expectedCount) throw new Error(`Expected ${expectedCount} tracks but received ${data.tracks.length}.`);
  const candidateById = new Map(candidates.map(track => [track.trackId, track]));
  const seen = new Set();
  const avoidTerms = String(avoidList).split(/[,;\n]+/).map(normalizeSearchText).filter(Boolean);
  return data.tracks.map(item => {
    const catalogTrack = candidateById.get(String(item?.trackId || ''));
    if (!catalogTrack) throw new Error('The AI selected a track outside the available catalog.');
    if (seen.has(catalogTrack.trackId)) throw new Error('The AI returned a duplicate track.');
    seen.add(catalogTrack.trackId);
    if (avoidTerms.some(term => normalizeSearchText(catalogTrack.artist) === term || normalizeSearchText(catalogTrack.artist).includes(term))) {
      throw new Error(`The AI included an artist from your avoid list: ${catalogTrack.artist}.`);
    }
    const reason = String(item.reason ?? '').trim();
    if (!reason || reason.length > 400) throw new Error('A track explanation was missing or too long.');
    return { ...catalogTrack, reason };
  });
}

function validatePlaylistResponse(data, candidates, expectedCount, avoidList = '') {
  const title = String(data?.title ?? '').trim();
  if (!title || title.length > 100) throw new Error('The playlist title was missing or too long.');
  return { title, tracks: validateTrackList(data, candidates, expectedCount, avoidList) };
}

function validateArtistSuggestions(data, candidates, expectedCount = 6) {
  if (!data || !Array.isArray(data.suggestions) || data.suggestions.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} artist suggestions.`);
  }
  const seen = new Set();
  return data.suggestions.map(item => {
    const artist = candidates.find(candidate => candidate.id === String(item?.artistId || ''));
    if (!artist || seen.has(artist.id)) throw new Error('The AI returned an unknown or duplicate artist.');
    seen.add(artist.id);
    const reason = String(item.reason ?? '').trim();
    if (!reason || reason.length > 300) throw new Error('An artist explanation was missing or too long.');
    return { artist, reason };
  });
}

function makeCatalogPlaylist(mood, artistIds, count, avoidList = '') {
  const avoidTerms = String(avoidList).split(/[,;\n]+/).map(normalizeSearchText).filter(Boolean);
  const baseCandidates = getCatalogTracks(artistIds).filter(item => {
    const artist = normalizeSearchText(item.artist);
    return !avoidTerms.some(term => artist === term || artist.includes(term));
  });
  if (baseCandidates.length < count) {
    throw new Error(`Only ${baseCandidates.length} catalogued tracks are available from this selection. Select more artists or choose a shorter playlist.`);
  }

  const scored = baseCandidates.map(track => ({
    ...track,
    softWaveScore: localSoftWaveScore(track, mood, new Set())
  })).sort((a, b) => {
    if (b.softWaveScore !== a.softWaveScore) return b.softWaveScore - a.softWaveScore;
    const aArtist = normalizeSearchText(a.artist);
    const bArtist = normalizeSearchText(b.artist);
    return aArtist.localeCompare(bArtist) || String(a.track).localeCompare(String(b.track));
  });

  const rotationOffset = Math.floor((Date.now() / 18000) % Math.max(1, scored.length - count + 1));
  const rotated = [...scored.slice(rotationOffset), ...scored.slice(0, rotationOffset)];
  const chosen = [];
  const usedArtists = new Set();

  for (const item of rotated) {
    if (chosen.length >= count) break;
    if (usedArtists.has(normalizeSearchText(item.artist)) && chosen.length < count - 1) {
      continue;
    }
    chosen.push(item);
    usedArtists.add(normalizeSearchText(item.artist));
  }

  if (chosen.length < count) {
    const remaining = scored.filter(item => !chosen.some(chosenItem => normalizeSearchText(chosenItem.artist) === normalizeSearchText(item.artist)));
    chosen.push(...remaining.slice(0, count - chosen.length));
  }

  return {
    title: `${mood.charAt(0).toUpperCase() + mood.slice(1)} — a soft wave`,
    tracks: chosen.slice(0, count).map(track => ({
      ...track,
      reason: buildTrackReason(track, mood)
    }))
  };
}

