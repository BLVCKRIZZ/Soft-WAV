(function () {
  const VIBE_WORDS = [
    'soul', 'neo-soul', 'r&b', 'rb', 'indie soul', 'alternative r&b', 'late night', 'intimate',
    'dreamy', 'warm', 'melancholic', 'cinematic', 'brooding', 'nocturnal', 'soft', 'slow burn',
    'romantic', 'sincere', 'grit', 'spiritual', 'midnight', 'after hours', 'beautiful', 'ash', 'vibe'
  ];

  const NOISE_PATTERNS = /(remix|cover|live|session|mix|edit|bootleg|radio|instrumental|interlude|medley|acoustic|reprise|dj)/i;
  const GENERIC_HIT_PATTERNS = /(love|baby|forever|summer|heart|nights|tonight|again|you|me|home|everything|angel|fire)/i;

  function normalizeSearchText(value = '') {
    return String(value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function isNoiseTrack(track = {}) {
    const title = String(track?.title || track?.track || '').trim();
    const artist = String(track?.artist?.name || track?.artist || '').trim();
    const haystack = `${title} ${artist}`;
    return NOISE_PATTERNS.test(haystack) || !title || !artist;
  }

  function buildTrackFeedbackKey(track = {}) {
    const artist = String(track?.artist || track?.artistName || '').trim();
    const title = String(track?.track || track?.title || '').trim();
    const artistKey = normalizeSearchText(artist).replace(/\s+/g, '-') || 'unknown';
    const trackKey = normalizeSearchText(title).replace(/\s+/g, '-') || 'track';
    return `${artistKey}::${trackKey}`;
  }

  function findExactDeezerTrackMatch(candidate = {}, deezerTracks = []) {
    const candidateArtist = normalizeSearchText(candidate?.artist?.name || candidate?.artist || '');
    const candidateTitle = normalizeSearchText(candidate?.track || candidate?.title || '');
    if (!candidateArtist || !candidateTitle || !Array.isArray(deezerTracks)) return null;

    return deezerTracks.find((track) => {
      const artist = normalizeSearchText(track?.artist?.name || track?.artist || '');
      const title = normalizeSearchText(track?.title || track?.track || '');
      return artist === candidateArtist && title === candidateTitle;
    }) || null;
  }

  function scoreTrackForVibe(track, query = '', feedback = {}) {
    const artistName = String(track?.artist?.name || track?.artist || '').trim();
    const rawTitle = String(track?.title || track?.track || '').trim();
    const albumTitle = String(track?.album?.title || '').trim();
    const input = `${artistName} ${rawTitle} ${albumTitle}`.toLowerCase();
    const normalizedArtist = normalizeSearchText(artistName);
    const normalizedQuery = normalizeSearchText(query);
    const key = buildTrackFeedbackKey({ artist: artistName, track: rawTitle });
    const rating = Number(feedback?.ratings?.[key] || 0);
    const liked = Boolean(feedback?.likes?.[key]);
    const playCount = Number(feedback?.plays?.[key]?.count || 0);
    const albumKey = normalizeSearchText(albumTitle);
    const albumPreference = Number(feedback?.albumPreferences?.[albumKey] || 0);
    let score = 0;

    if (track?.preview?.available && track?.preview?.url) {
      score += 14;
    }

    if (!isNoiseTrack(track)) {
      score += 12;
    }

    if (normalizedArtist && normalizedQuery) {
      if (normalizedArtist === normalizedQuery || normalizedArtist.includes(normalizedQuery) || normalizedQuery.includes(normalizedArtist)) {
        score += 46;
      } else {
        score += 8;
      }
    }

    if (rawTitle && rawTitle.length <= 28) {
      score += 9;
    }

    if (rawTitle && rawTitle.length > 60) {
      score -= 8;
    }

    for (const vibeWord of VIBE_WORDS) {
      if (input.includes(vibeWord)) {
        score += 8;
      }
    }

    if (/(soul|r&b|rb|neo-soul|late night|intimate|dreamy|side quest|warm|melancholic|romantic|sincere|brooding|nocturnal)/i.test(input)) {
      score += 10;
    }

    if (NOISE_PATTERNS.test(input)) {
      score -= 60;
    }

    if (GENERIC_HIT_PATTERNS.test(rawTitle) && rawTitle.split(/\s+/).length <= 3) {
      score -= 14;
    }

    const popularityRank = Number(track?.rank);
    if (Number.isFinite(popularityRank)) {
      if (popularityRank >= 800000) score -= 18;
      else if (popularityRank >= 500000) score -= 11;
      else if (popularityRank >= 250000) score -= 5;
    }

    if (/^(love|heart|summer|forever|alone|tonight|nights|baby|beautiful)$/i.test(rawTitle.trim())) {
      score -= 18;
    }

    if (/^\d+$/i.test(rawTitle.trim())) {
      score -= 12;
    }

    if (artistName && normalizedQuery && normalizedArtist === normalizedQuery && rawTitle && !GENERIC_HIT_PATTERNS.test(rawTitle)) {
      score += 8;
    }

    if (rating > 0) {
      score += (rating - 3) * 12;
    }

    if (liked) {
      score += 22;
    }

    score -= Math.min(playCount, 5) * 12;
    score += Math.max(-8, Math.min(8, albumPreference * 4));

    return score;
  }

  function rankTrackMatches(tracks = [], query = '', feedback = {}, options = {}) {
    const list = Array.isArray(tracks) ? tracks : [];
    const recentlySuggested = Array.isArray(options?.recentlySuggested) ? options.recentlySuggested : [];
    const knownTrackKeys = new Set(Array.isArray(options?.knownTrackKeys) ? options.knownTrackKeys : []);
    const requiredArtist = normalizeSearchText(options?.requiredArtist);
    const random = typeof options?.random === 'function' ? options.random : Math.random;

    const candidates = list
      .map((track) => {
        const artistName = String(track?.artist?.name || track?.artist || '').trim();
        if (requiredArtist && normalizeSearchText(artistName) !== requiredArtist) return null;
        const rawTitle = String(track?.title || track?.track || '').trim();
        const trackKey = buildTrackFeedbackKey({ artist: artistName, track: rawTitle });
        const recencyIndex = recentlySuggested.findIndex((key) => key === trackKey);
        const recencyPenalty = recencyIndex >= 0 ? 30 + ((recentlySuggested.length - recencyIndex) * 3) : 0;
        const known = knownTrackKeys.has(trackKey) || Number(feedback?.ratings?.[trackKey] || 0) > 0 || Boolean(feedback?.likes?.[trackKey]);
        const familiarityPenalty = known ? 100 : 0;
        const variation = (Math.max(0, Math.min(1, Number(random()) || 0)) - 0.5) * 12;
        const score = scoreTrackForVibe(track, query, feedback) - recencyPenalty - familiarityPenalty + variation;
        return { track, score };
      })
      .filter(Boolean)
      .filter(({ track, score }) => {
        const previewOk = Boolean(track?.preview?.available && track?.preview?.url);
        return previewOk && score > 0 && !isNoiseTrack(track);
      });

    const novelCandidates = candidates.filter(({ track }) => {
      const key = buildTrackFeedbackKey({ artist: track?.artist?.name || track?.artist, track: track?.title || track?.track });
      return !knownTrackKeys.has(key) && !feedback?.ratings?.[key] && !feedback?.likes?.[key] && !feedback?.plays?.[key]?.count && !recentlySuggested.includes(key);
    });
    const unplayedCandidates = candidates.filter(({ track }) => {
      const key = buildTrackFeedbackKey({ artist: track?.artist?.name || track?.artist, track: track?.title || track?.track });
      return !knownTrackKeys.has(key) && !feedback?.ratings?.[key] && !feedback?.likes?.[key] && !feedback?.plays?.[key]?.count;
    });
    const selectionPool = novelCandidates.length ? novelCandidates : (unplayedCandidates.length ? unplayedCandidates : candidates);

    return selectionPool
      .sort((a, b) => b.score - a.score || (String(a.track?.title || '').length - String(b.track?.title || '').length))
      .slice(0, Math.max(1, Math.floor(Number(options?.limit) || 5)))
      .map(({ track }) => track);
  }

  function selectDailyTrackRotation(tracks = [], options = {}) {
    if (!Array.isArray(tracks)) return [];
    const count = Math.max(0, Math.floor(Number(options.count) || 6));
    if (!count) return [];

    const feedback = options.feedback || {};
    const knownTrackKeys = new Set(Array.isArray(options.knownTrackKeys) ? options.knownTrackKeys : []);
    const recentlySuggested = new Set(Array.isArray(options.recentlySuggested) ? options.recentlySuggested : []);
    const editorialArtists = new Set(
      (Array.isArray(options.editorialArtistNames) ? options.editorialArtistNames : [])
        .map(normalizeSearchText)
        .filter(Boolean)
    );
    const artistInterests = options.artistInterests || {};
    const random = typeof options.random === 'function' ? options.random : Math.random;
    const candidates = [];
    const seenTracks = new Set();

    tracks.forEach((track) => {
      const artistName = String(track?.artist?.name || track?.artist || '').trim();
      const title = String(track?.title || track?.track || '').trim();
      const key = buildTrackFeedbackKey({ artist: artistName, track: title });
      if (
        !artistName ||
        !title ||
        !track?.preview?.available ||
        !track?.preview?.url ||
        isNoiseTrack(track) ||
        seenTracks.has(key)
      ) return;
      seenTracks.add(key);

      const artistKey = normalizeSearchText(artistName);
      const rank = Number(track.rank);
      const baseScore = scoreTrackForVibe(track, '', feedback);
      const interest = Math.max(0, Number(artistInterests[artistKey]) || 0);
      const mainstreamPenalty = rank >= 500000 ? 12 : rank >= 250000 ? 4 : 0;
      const tasteScore = baseScore + Math.min(14, Math.log2(interest + 1) * 5) - mainstreamPenalty;
      const popularityBoost = Number.isFinite(rank) && rank > 0
        ? Math.min(8, Math.log10(rank + 1) * 1.4)
        : 0;
      const crowdScore = tasteScore + popularityBoost - (rank >= 800000 ? 10 : 0);
      const deepCutBoost = Number.isFinite(rank) && rank > 0
        ? Math.max(0, 8 - Math.log10(rank + 1))
        : 3;
      const variation = (Math.max(0, Math.min(1, Number(random()) || 0)) - 0.5) * 4;

      candidates.push({
        track,
        key,
        artistKey,
        known: knownTrackKeys.has(key),
        recent: recentlySuggested.has(key),
        editorial: editorialArtists.has(artistKey),
        rank,
        tasteScore: tasteScore + variation,
        crowdScore: crowdScore + variation,
        editorialScore: tasteScore + deepCutBoost + variation,
      });
    });

    if (!candidates.length) return [];

    const lessMainstreamCandidates = candidates.filter(candidate =>
      !Number.isFinite(candidate.rank) || candidate.rank < 500000
    );
    const mainstreamCandidates = candidates.filter(candidate =>
      Number.isFinite(candidate.rank) && candidate.rank >= 500000
    );

    const picks = [];
    const selectedKeys = new Set();
    const selectedArtists = new Set();
    const passes = [
      { includeKnown: false, includeRecent: false, repeatArtists: false },
      { includeKnown: false, includeRecent: false, repeatArtists: true },
      { includeKnown: true, includeRecent: false, repeatArtists: false },
      { includeKnown: true, includeRecent: false, repeatArtists: true },
      { includeKnown: true, includeRecent: true, repeatArtists: false },
      { includeKnown: true, includeRecent: true, repeatArtists: true },
    ];

    const pickFrom = (pool, needed, source, scoreKey, allowedPasses = passes.slice(0, 1)) => {
      for (const pass of allowedPasses) {
        if (needed <= 0) break;
        const ordered = pool
          .filter(candidate =>
            !selectedKeys.has(candidate.key) &&
            (pass.includeKnown || !candidate.known) &&
            (pass.includeRecent || !candidate.recent) &&
            (pass.repeatArtists || !selectedArtists.has(candidate.artistKey))
          )
          .sort((left, right) => right[scoreKey] - left[scoreKey]);

        for (const candidate of ordered) {
          if (needed <= 0) break;
          if (!pass.repeatArtists && selectedArtists.has(candidate.artistKey)) continue;
          selectedKeys.add(candidate.key);
          selectedArtists.add(candidate.artistKey);
          picks.push({ ...candidate.track, dailySource: source });
          needed -= 1;
        }
      }
      return needed;
    };

    const moderatePopularity = lessMainstreamCandidates.filter(candidate =>
      Number.isFinite(candidate.rank) && candidate.rank > 0 && candidate.rank < 500000
    );
    const freshModerateArtists = new Set(
      moderatePopularity
        .filter(candidate => !candidate.known && !candidate.recent)
        .map(candidate => candidate.artistKey)
    );
    const crowdPool = freshModerateArtists.size >= Math.min(3, count)
      ? moderatePopularity
      : lessMainstreamCandidates.filter(candidate => Number.isFinite(candidate.rank) && candidate.rank > 0);

    const editorialPool = lessMainstreamCandidates.filter(candidate => candidate.editorial);
    pickFrom(
      editorialPool.length ? editorialPool : lessMainstreamCandidates,
      Math.min(1, count - picks.length),
      editorialPool.length ? 'editorial' : 'discovery',
      'editorialScore'
    );
    pickFrom(crowdPool, Math.min(3, count - picks.length), 'broad', 'crowdScore');
    pickFrom(lessMainstreamCandidates, Math.min(2, count - picks.length), 'personalized', 'tasteScore');
    if (picks.length < count) {
      pickFrom(lessMainstreamCandidates, count - picks.length, 'discovery', 'tasteScore', passes.slice(0, 2));
    }
    if (picks.length < count) {
      pickFrom(mainstreamCandidates, count - picks.length, 'discovery', 'tasteScore', passes.slice(0, 2));
    }
    if (picks.length < count) {
      pickFrom(candidates, count - picks.length, 'familiar', 'tasteScore', passes.slice(2, 4));
    }
    if (picks.length < count) {
      pickFrom(candidates, count - picks.length, 'recent', 'tasteScore', passes.slice(4));
    }

    return picks;
  }

  function getDailyDiscoverySeeds(seeds = [], count = 4, date = new Date()) {
    if (!Array.isArray(seeds)) return [];
    const requestedCount = Math.max(0, Math.floor(Number(count) || 0));
    if (!requestedCount) return [];

    const candidates = [...new Set(
      seeds.map((seed) => String(seed || '').trim()).filter(Boolean)
    )];
    if (!candidates.length) return [];
    const safeDate = date instanceof Date ? date : new Date(date);
    if (!Number.isFinite(safeDate.getTime())) return [];

    const dayNumber = Math.floor(Date.UTC(
      safeDate.getFullYear(),
      safeDate.getMonth(),
      safeDate.getDate()
    ) / 86400000);
    const shuffledForDay = (day) => {
      const shuffled = [...candidates];
      let seed = (day ^ 0x9e3779b9) >>> 0;
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const swapIndex = seed % (index + 1);
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
      }
      return shuffled;
    };
    const resultCount = Math.min(requestedCount, candidates.length);
    const previousDay = new Set(shuffledForDay(dayNumber - 1).slice(0, resultCount));
    const today = shuffledForDay(dayNumber);
    const fresh = today.filter(seed => !previousDay.has(seed)).slice(0, resultCount);
    if (fresh.length >= resultCount) return fresh;
    const selected = new Set(fresh);
    return [
      ...fresh,
      ...today.filter(seed => !selected.has(seed)).slice(0, resultCount - fresh.length),
    ];
  }

  function getDailyTrackSuggestions(artists = [], count = 3, date = new Date()) {
    if (!Array.isArray(artists)) return [];
    const requestedCount = Math.max(0, Math.floor(Number(count) || 0));
    if (!requestedCount) return [];

    const candidates = [];
    const seen = new Set();
    artists.filter((artist) => artist?.verified !== false).forEach((artist) => {
      const artistName = String(artist?.name || '').trim();
      if (!artistName || !Array.isArray(artist?.tracks)) return;
      artist.tracks.forEach((value, index) => {
        const title = String(value || '').trim();
        const key = buildTrackFeedbackKey({ artist: artistName, track: title });
        if (!title || seen.has(key)) return;
        seen.add(key);
        const moods = Array.isArray(artist.moods) ? artist.moods : [];
        candidates.push({
          artist: artistName,
          track: title,
          mood: moods.length ? moods[index % moods.length] : 'soulful',
          trackKey: key,
        });
      });
    });

    if (!candidates.length) return [];
    const safeDate = date instanceof Date ? date : new Date(date);
    if (!Number.isFinite(safeDate.getTime())) return [];
    const dayNumber = Math.floor(Date.UTC(
      safeDate.getFullYear(),
      safeDate.getMonth(),
      safeDate.getDate()
    ) / 86400000);

    const shuffledForDay = (day) => {
      const shuffled = [...candidates];
      let seed = (day ^ 0x9e3779b9) >>> 0;
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const swapIndex = seed % (index + 1);
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
      }
      return shuffled;
    };

    const previousDayKeys = new Set(
      shuffledForDay(dayNumber - 1).slice(0, requestedCount).map((track) => track.trackKey)
    );
    const today = shuffledForDay(dayNumber);
    const fresh = today.filter((track) => !previousDayKeys.has(track.trackKey)).slice(0, requestedCount);
    if (fresh.length >= requestedCount) return fresh;

    const selectedKeys = new Set(fresh.map((track) => track.trackKey));
    return [
      ...fresh,
      ...today.filter((track) => !selectedKeys.has(track.trackKey)).slice(0, requestedCount - fresh.length),
    ];
  }

  function addTrackToPlaylist(playlist, track) {
    const safePlaylist = playlist || { id: 'local-playlist', title: 'Playlist', tracks: [] };
    const targetArtist = String(track?.artist || '').trim();
    const targetTitle = String(track?.track || track?.title || '').trim();
    const trackKey = buildTrackFeedbackKey({ artist: targetArtist, track: targetTitle });

    const existing = (safePlaylist.tracks || []).find((entry) => {
      const key = buildTrackFeedbackKey({ artist: entry?.artist || '', track: entry?.track || entry?.title || '' });
      return key === trackKey;
    });

    if (existing) {
      return { added: false, playlist: safePlaylist, reason: 'already in playlist' };
    }

    safePlaylist.tracks = [...(safePlaylist.tracks || []), { artist: targetArtist, track: targetTitle, reason: '' }];
    return { added: true, playlist: safePlaylist, reason: 'added' };
  }

  const api = {
    normalizeSearchText,
    buildTrackFeedbackKey,
    findExactDeezerTrackMatch,
    rankTrackMatches,
    selectDailyTrackRotation,
    getDailyDiscoverySeeds,
    getDailyTrackSuggestions,
    addTrackToPlaylist,
    scoreTrackForVibe,
    isNoiseTrack,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  if (typeof globalThis !== 'undefined') {
    globalThis.SoftWavRecommendationEngine = api;
  }
})();
