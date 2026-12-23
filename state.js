// ============================================================
// STATE
// ============================================================

const ADMIN_EMAILS = new Set(['lebea.delmon@gmail.com', 'deleelebea@gmail.com']);
const API_BASE_URL = String(window.SOFTWAV_API_BASE_URL || '').replace(/\/+$/, '');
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

  const { error: refreshError } = await _supabase.auth.refreshSession();
  if (refreshError) {
    await _supabase.auth.signOut({ scope: 'local' });
    openSignIn('Your sign-in has expired. Sign in again to continue.');
    throw new Error('Your sign-in is no longer valid. Please sign in again.');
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

