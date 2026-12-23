const test = require('node:test');
const assert = require('node:assert/strict');

const {
  rankTrackMatches,
  addTrackToPlaylist,
  buildTrackFeedbackKey,
  findExactDeezerTrackMatch,
  getDailyDiscoverySeeds,
  getDailyTrackSuggestions,
  selectDailyTrackRotation,
} = require('./recommendation-engine.js');

test('findExactDeezerTrackMatch requires both the artist and title to match', () => {
  const deezerTracks = [
    { title: 'MUTT', artist: { name: 'Leon Thomas' }, provider: 'deezer' },
    { title: 'MUTT', artist: { name: 'Another Artist' }, provider: 'deezer' },
    { title: 'MUTT Remix', artist: { name: 'Leon Thomas' }, provider: 'deezer' },
  ];

  assert.equal(findExactDeezerTrackMatch({ artist: 'Leon Thomas', track: 'Mutt' }, deezerTracks), deezerTracks[0]);
  assert.equal(findExactDeezerTrackMatch({ artist: 'Leon Thomas', track: 'Mutt Live' }, deezerTracks), null);
  assert.equal(findExactDeezerTrackMatch({ artist: 'Leon Thomas Jr.', track: 'Mutt' }, deezerTracks), null);
});

test('daily track picks stay stable for a day and rotate without repeating yesterday', () => {
  const artists = Array.from({ length: 8 }, (_, index) => ({
    name: `Artist ${index}`,
    moods: ['warm', 'late night'],
    tracks: [`Track ${index} A`, `Track ${index} B`],
  }));
  const today = new Date(2026, 11, 17);
  const tomorrow = new Date(2026, 11, 18);

  const firstPicks = getDailyTrackSuggestions(artists, 3, today);
  const repeatPicks = getDailyTrackSuggestions(artists, 3, today);
  const nextPicks = getDailyTrackSuggestions(artists, 3, tomorrow);

  assert.deepEqual(repeatPicks, firstPicks);
  assert.equal(new Set(firstPicks.map(track => track.trackKey)).size, 3);
  assert.ok(nextPicks.every(track => !firstPicks.some(previous => previous.trackKey === track.trackKey)));
  assert.equal(getDailyTrackSuggestions(artists, 3, new Date('invalid')).length, 0);
});

test('daily discovery seeds stay stable each day and rotate across the catalog', () => {
  const seeds = ['Artist One', 'Artist Two', 'Artist Three', 'Artist Four', 'Artist Five'];
  const today = new Date(2026, 11, 17);
  const tomorrow = new Date(2026, 11, 18);

  const firstSet = getDailyDiscoverySeeds(seeds, 3, today);
  assert.deepEqual(getDailyDiscoverySeeds(seeds, 3, today), firstSet);
  assert.equal(new Set(firstSet).size, 3);
  assert.notDeepEqual(getDailyDiscoverySeeds(seeds, 3, tomorrow), firstSet);
  assert.equal(getDailyDiscoverySeeds(seeds, 3, new Date('invalid')).length, 0);
});

test('daily rotation composes six varied picks and avoids recent or known tracks when alternatives exist', () => {
  const tracks = Array.from({ length: 12 }, (_, index) => ({
    title: `Quiet Window ${index}`,
    artist: { name: `Artist ${index}` },
    rank: index < 9 ? 120000 + index * 10000 : 900000 + index * 1000,
    preview: { available: true, url: `https://example.com/${index}` },
  }));
  const recentlySuggested = [buildTrackFeedbackKey({ artist: 'Artist 0', track: 'Quiet Window 0' })];
  const knownTrackKeys = [buildTrackFeedbackKey({ artist: 'Artist 1', track: 'Quiet Window 1' })];

  const picks = selectDailyTrackRotation(tracks, {
    count: 6,
    editorialArtistNames: ['Artist 6', 'Artist 7', 'Artist 8'],
    recentlySuggested,
    knownTrackKeys,
    artistInterests: { 'artist 8': 8 },
    random: () => 0.5,
  });

  assert.equal(picks.length, 6);
  assert.equal(new Set(picks.map(track => buildTrackFeedbackKey({ artist: track.artist.name, track: track.title }))).size, 6);
  assert.equal(new Set(picks.map(track => track.artist.name)).size, 6);
  assert.deepEqual(
    picks.reduce((counts, track) => {
      counts[track.dailySource] = (counts[track.dailySource] || 0) + 1;
      return counts;
    }, {}),
    { broad: 3, editorial: 1, personalized: 2 },
  );
  assert.ok(picks.every(track =>
    !recentlySuggested.includes(buildTrackFeedbackKey({ artist: track.artist.name, track: track.title })) &&
    !knownTrackKeys.includes(buildTrackFeedbackKey({ artist: track.artist.name, track: track.title }))
  ));
  assert.ok(picks.some(track => track.artist.name === 'Artist 8'));
});

test('daily rotation labels its fallback pool as discovery when no editorial artists are available', () => {
  const tracks = Array.from({ length: 8 }, (_, index) => ({
    title: `Open Window ${index}`,
    artist: { name: `Artist ${index}` },
    rank: 120000 + index * 10000,
    preview: { available: true, url: `https://example.com/${index}` },
  }));

  const picks = selectDailyTrackRotation(tracks, {
    count: 6,
    random: () => 0.5,
  });

  assert.equal(picks.filter(track => track.dailySource === 'discovery').length, 1);
  assert.ok(picks.every(track => track.dailySource !== 'editorial'));
});

test('daily rotation keeps obvious high-popularity hits out when fresh lower-popularity choices exist', () => {
  const tracks = [
    ...Array.from({ length: 6 }, (_, index) => ({
      title: `Deep Cut ${index}`,
      artist: { name: `Quiet Artist ${index}` },
      rank: 60000 + index * 12000,
      preview: { available: true, url: `https://example.com/deep-${index}` },
    })),
    {
      title: 'PRBLMS',
      artist: { name: '6LACK' },
      rank: 541176,
      preview: { available: true, url: 'https://example.com/prblms' },
    },
  ];

  const picks = selectDailyTrackRotation(tracks, {
    count: 6,
    editorialArtistNames: ['Quiet Artist 0', 'Quiet Artist 1'],
    random: () => 0.5,
  });

  assert.equal(picks.length, 6);
  assert.ok(picks.every(track => track.rank < 500000));
  assert.ok(!picks.some(track => track.title === 'PRBLMS'));
});

test('daily rotation uses higher-popularity options only when lower-popularity tracks run short', () => {
  const tracks = Array.from({ length: 6 }, (_, index) => ({
    title: `Quiet Window ${index}`,
    artist: { name: `Artist ${index}` },
    rank: index < 3 ? 100000 + index * 10000 : 900000 + index * 10000,
    preview: { available: true, url: `https://example.com/${index}` },
  }));

  const picks = selectDailyTrackRotation(tracks, {
    count: 6,
    random: () => 0.5,
  });

  assert.equal(picks.length, 6);
  assert.ok(picks.some(track => track.rank >= 500000));
  assert.equal(new Set(picks.map(track => track.artist.name)).size, 6);
});

test('daily rotation falls back to familiar tracks only when there are not enough fresh options', () => {
  const tracks = Array.from({ length: 6 }, (_, index) => ({
    title: `Quiet Window ${index}`,
    artist: { name: `Artist ${index}` },
    rank: 100000 + index * 10000,
    preview: { available: true, url: `https://example.com/${index}` },
  }));
  const knownKey = buildTrackFeedbackKey({ artist: 'Artist 5', track: 'Quiet Window 5' });

  const picks = selectDailyTrackRotation(tracks, {
    count: 6,
    knownTrackKeys: [knownKey],
    feedback: { likes: { [knownKey]: true } },
    random: () => 0.5,
  });

  assert.equal(picks.length, 6);
  assert.ok(picks.some(track => buildTrackFeedbackKey({ artist: track.artist.name, track: track.title }) === knownKey));
  assert.equal(new Set(picks.map(track => buildTrackFeedbackKey({ artist: track.artist.name, track: track.title }))).size, 6);
});

test('rankTrackMatches favors vibe-fit deep cuts before obvious radio hits', () => {
  const tracks = [
    { title: 'Love', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/1' } },
    { title: 'MUTT', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/2' } },
    { title: 'My Muse', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/3' } },
    { title: 'MUTT (CB REMIX)', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/4' } },
  ];

  const ranked = rankTrackMatches(tracks, 'Leon Thomas');
  assert.ok(ranked[0].title === 'MUTT' || ranked[0].title === 'My Muse');
  assert.ok(!ranked.some((track) => track.title === 'MUTT (CB REMIX)'));
  assert.ok(ranked.length <= 5);
});

test('rankTrackMatches favors lower-popularity tracks without excluding popular ones', () => {
  const tracks = [
    { title: 'Quiet Rain', artist: { name: 'Leon Thomas' }, rank: 920000, preview: { available: true, url: 'https://example.com/popular' } },
    { title: 'Velvet Window', artist: { name: 'Leon Thomas' }, rank: 120000, preview: { available: true, url: 'https://example.com/deep-cut' } },
  ];

  const ranked = rankTrackMatches(tracks, 'Leon Thomas', {}, { random: () => 0.5 });

  assert.equal(ranked[0].title, 'Velvet Window');
  assert.ok(ranked.some(track => track.title === 'Quiet Rain'));
});

test('rankTrackMatches rotates recently suggested tracks out of the top results', () => {
  const tracks = [
    { title: 'Midnight Drive', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/1' } },
    { title: 'Quiet Thing', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/2' } },
    { title: 'Afterglow', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/3' } },
    { title: 'Late Bloom', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/4' } },
  ];

  const ranked = rankTrackMatches(tracks, 'Leon Thomas', {}, { recentlySuggested: ['leon-thomas::midnight-drive', 'leon-thomas::quiet-thing'] });

  assert.ok(ranked.slice(0, 2).every((track) => !['Midnight Drive', 'Quiet Thing'].includes(track.title)));
  assert.ok(ranked.length <= 5);
});

test('rankTrackMatches pushes known tracks down even when they are liked', () => {
  const tracks = [
    { title: 'Velvet Rain', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/1' } },
    { title: 'Velvet Days', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/2' } },
  ];
  const knownKey = buildTrackFeedbackKey({ artist: 'Leon Thomas', track: 'Velvet Rain' });

  const ranked = rankTrackMatches(tracks, 'Leon Thomas', {
    likes: { [knownKey]: true },
    ratings: { [knownKey]: 5 },
  }, { knownTrackKeys: [knownKey], random: () => 0.5 });

  assert.equal(ranked[0].title, 'Velvet Days');
});

test('rankTrackMatches varies equally scored suggestions between searches', () => {
  const tracks = [
    { title: 'Velvet Rain', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/1' } },
    { title: 'Velvet Days', artist: { name: 'Leon Thomas' }, preview: { available: true, url: 'https://example.com/2' } },
  ];

  const rankWithRandomSequence = (values) => {
    let index = 0;
    return rankTrackMatches(tracks, 'Leon Thomas', {}, { random: () => values[index++] });
  };
  const firstOrder = rankWithRandomSequence([0, 1]);
  const secondOrder = rankWithRandomSequence([1, 0]);

  assert.notDeepEqual(firstOrder.map((track) => track.title), secondOrder.map((track) => track.title));
});

test('rankTrackMatches learns album preference from feedback on another track', () => {
  const tracks = [
    { title: 'Quiet Window', artist: { name: 'Leon Thomas' }, album: { title: 'Warm Room' }, preview: { available: true, url: 'https://example.com/1' } },
    { title: 'Quiet Window', artist: { name: 'Leon Thomas' }, album: { title: 'Cold Street' }, preview: { available: true, url: 'https://example.com/2' } },
  ];

  const ranked = rankTrackMatches(tracks, 'Leon Thomas', {
    albumPreferences: { 'warm room': 2 },
  }, { random: () => 0.5 });

  assert.equal(ranked[0].album.title, 'Warm Room');
});

test('rankTrackMatches excludes unrelated artists from an artist profile search', () => {
  const tracks = [
    { title: 'Switch', artist: { name: '6LACK' }, preview: { available: true, url: 'https://example.com/1' } },
    { title: "Tell Me It's Over", artist: { name: 'Jacquees' }, preview: { available: true, url: 'https://example.com/2' } },
  ];

  const ranked = rankTrackMatches(tracks, '6LACK', {}, { requiredArtist: '6LACK', random: () => 0.5 });

  assert.deepEqual(ranked.map(track => track.artist.name), ['6LACK']);
});

test('addTrackToPlaylist rejects duplicates and accepts new songs', () => {
  const playlist = {
    id: 'p1',
    title: 'Late Night',
    tracks: [{ artist: 'Leon Thomas', track: 'My Muse' }],
  };

  const duplicate = addTrackToPlaylist(playlist, { artist: 'Leon Thomas', track: 'My Muse' });
  const added = addTrackToPlaylist(playlist, { artist: 'Leon Thomas', track: 'MUTT' });

  assert.equal(duplicate.added, false);
  assert.equal(added.added, true);
  assert.equal(playlist.tracks.length, 2);
  assert.equal(buildTrackFeedbackKey({ artist: 'Leon Thomas', track: 'My Muse' }), 'leon-thomas::my-muse');
});
