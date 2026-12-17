// ============================================================
// CHAT
// ============================================================

let chatReturnFocus = null;

function toggleChat(forceOpen) {
  const panel = document.getElementById('chatPanel');
  const launcher = document.getElementById('chatBtn');
  const backdrop = document.getElementById('chatBackdrop');
  const isOpen = panel.classList.contains('open');
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;
  if (shouldOpen === isOpen) return;

  if (shouldOpen) {
    chatReturnFocus = document.activeElement;
    panel.inert = false;
    panel.setAttribute('aria-hidden', 'false');
    panel.setAttribute('aria-modal', String(window.matchMedia('(max-width: 768px)').matches));
    panel.classList.add('open');
    launcher.setAttribute('aria-expanded', 'true');
    launcher.setAttribute('aria-label', 'Close Discovery Chat');
    backdrop.hidden = false;
    document.body.classList.add('chat-open');
    if (panel.getAttribute('aria-modal') === 'true') {
      panel.querySelector('.chat-close').focus({ preventScroll: true });
    }
    return;
  }

  panel.classList.remove('open');
  panel.inert = true;
  panel.setAttribute('aria-hidden', 'true');
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-label', 'Open Discovery Chat');
  backdrop.hidden = true;
  document.body.classList.remove('chat-open');

  const returnTarget = chatReturnFocus?.isConnected && chatReturnFocus.getClientRects().length
    ? chatReturnFocus
    : launcher;
  returnTarget.focus({ preventScroll: true });
  chatReturnFocus = null;
}

function resetChatConversation() {
  const messages = document.getElementById('chatMessages');
  const welcome = document.getElementById('chatWelcomeTemplate');
  chatHistory = [];
  messages.replaceChildren(welcome.content.cloneNode(true));
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('mobile-open');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('mobile-open');
}

function chatKeyDown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendChat();
  }
}

function localChatResponse(msg, history = []) {
  const lower = msg.trim().toLowerCase();
  const recentTrackKeys = new Set(getRecentChatTrackKeys(history));

  // ── Follow-up / contextual replies ────────────────────────
  if (/^(tell me more|more about (them|that|him|her)|what else|expand|elaborate|more details?|and their|what are their)/.test(lower)) {
    // Find the most recently mentioned artist in conversation history
    for (const h of [...history].reverse()) {
      for (const a of ARTISTS.filter(artist => artist.verified !== false)) {
        if (h.text.toLowerCase().includes(a.name.toLowerCase())) {
          return artistCard(a, true);
        }
      }
    }
  }

  // ── "What do you know about me?" / profile recall ─────────
  if (/what.*know.*me|my.*taste|my.*history|remember|what.*been.*into|my.*profile|what.*i.*like|have.*i.*asked/.test(lower)) {
    const top = topProfileArtist();
    const mood = topProfileMood();
    const count = Object.keys(userProfile.artistInterests).length;
    if (!count) {
      return "We're just getting started — I don't know your taste yet. Ask me about artists or moods and I'll start learning.";
    }
    let reply = `here's what i've picked up about you:<br><br>`;
    if (top) reply += `you keep coming back to <strong>${top.name}</strong> — ${top.sound.toLowerCase()}.<br><br>`;
    if (mood) reply += `the mood you lean toward most is <em style="color:var(--accent);">${mood}</em>.<br><br>`;
    const allArtists = Object.entries(userProfile.artistInterests)
      .sort((a,b) => b[1]-a[1])
      .slice(0, 5)
      .map(([id]) => ARTISTS.find(a => a.id === id)?.name)
      .filter(Boolean);
    if (allArtists.length > 1) reply += `you've explored: <span style="color:var(--accent);">${allArtists.join(', ')}</span>`;
    return reply;
  }

  // ── "Reset / forget me" ───────────────────────────────────
  if (/forget.*me|reset.*my|clear.*my.*history|start.*over|fresh start/.test(lower)) {
    userProfile = { artistInterests: {}, moodHistory: {}, sessionCount: 1, lastVisit: new Date().toISOString() };
    saveUserProfile();
    return "done — clean slate. what are we listening to?";
  }

  // ── Learn from "I love / I'm into / I've been listening to X" ─
  const affinity = lower.match(/i(?:'?m| am)?\s*(?:love|loving|like|liking|into|obsessed with|been listening to|always listen to|keep listening to|a fan of|really like|really love)\s+(.{2,40})/);
  if (affinity) {
    const phrase = affinity[1].replace(/[^\w\s]/g, '').trim();
    const match = ARTISTS.find(a => a.verified !== false && phrase.includes(a.name.toLowerCase()));
    if (match) {
      updateUserProfile(match.id, match.moods[0] || null);
      const similar = ARTISTS
        .filter(a => a.id !== match.id)
        .map(a => ({ a, score: a.moods.filter(m => match.moods.includes(m)).length * 2 + (a.genre.toLowerCase().includes(match.genre.split('/')[0].toLowerCase().trim()) ? 2 : 0) }))
        .filter(x => x.score > 0)
        .sort((a,b) => b.score - a.score)
        .slice(0, 4);
      let reply = `${match.name} — good taste. ${match.about}<br><br>`;
      if (similar.length) {
        reply += `if you're into them, these feel similar:<br><br>` +
          similar.map(x => `<strong>${x.a.name}</strong> — <em style="color:var(--muted);">${x.a.sound}</em>`).join('<br><br>');
      }
      return reply;
    }
    // Didn't find a named artist — treat phrase as a mood/vibe query and still acknowledge
    return `noted. tell me more about what you like about them and i'll find you something similar`;
  }

  // ── Greetings & small talk — respond conversationally ─────
  const greetings = /^(yo+|hey+|hi+|hello+|sup|what'?s up|wassup|heyy+|hiii+|yo+\s*!*)$/;
  const howAreYou = /how are you|how'?s it going|you good|you okay/;
  const thanks    = /^(thanks?|ty|thank you|thx|appreciate)(\s.*)?$/;
  const bored     = /^(bored|idk|idk what|not sure|hmm+|hm+|dunno|don'?t know)(\s.*)?$/;

  if (greetings.test(lower)) {
    const top = topProfileArtist();
    const mood = topProfileMood();
    if (top && userProfile.sessionCount > 1) {
      return `back again — you were on <strong>${top.name}</strong> last time${mood ? `, really into that <em>${mood}</em> sound` : ''}. still on that, or switching it up?`;
    }
    const greeted = [
      "yo, what are we putting on?",
      "what sounds good right now?",
      "what are you feeling?",
      "what do you want to hear?"
    ];
    return greeted[Math.floor(Math.random() * greeted.length)];
  }
  if (howAreYou.test(lower)) {
    return "good, what are you trying to listen to?";
  }
  if (thanks.test(lower)) {
    return "anytime. anything else on your mind?";
  }
  if (bored.test(lower)) {
    const top = topProfileArtist();
    if (top) {
      const similar = ARTISTS.filter(a => a.id !== top.id && a.moods.some(m => top.moods.includes(m)))[0];
      const artist = similar || top;
      return `since you've been into <strong>${top.name}</strong>, give <strong>${artist.name}</strong> a go — start with ${spotifyLink(moodBestTrack(artist, [], history), artist.name)}, that one hits`;
    }
    const r = ARTISTS[Math.floor(Math.random() * ARTISTS.length)];
    return `put on <strong>${r.name}</strong> — ${spotifyLink(moodBestTrack(r, [], history), r.name)} is a good place to start. ${r.sound.toLowerCase()}`;
  }

  // ── Meta / conversational complaint ───────────────────────
  const isMetaConversational = /stop\s*(guessing|suggesting|throwing|recommend)|not\s*what\s*i\s*(said|meant|asked)|have\s*a\s*(real\s*)?(conversation|convo)|too\s*(direct|robotic|formal)|sound\s*(too|like)\s*(a\s*)?(bot|robot)|just\s*(talk|chat)|not\s*about\s*(the\s*)?mood|i\s*never\s*said|back\s*off|that'?s\s*not\s*what|stop\s*giving/.test(lower);
  if (isMetaConversational) {
    const replies = [
      "fair enough. what's actually going on?",
      "got it. just talk to me — what are you feeling?",
      "alright, i'll ease up. what do you want to hear?",
      "okay, i'm listening. what's on your mind?",
    ];
    return replies[Math.floor(Math.random() * replies.length)];
  }

  // ── Feelings / emotional state → map to music ─────────────
  const feelingMap = [
    { test: /i'?m?\s*(feeling|feel|am)\s*(sad|down|low|hurt|broken|crying|heartbroken|devastated)/, mood: 'melancholic' },
    { test: /i'?m?\s*(feeling|feel|am)\s*(happy|good|great|amazing|joy|excited|hyped)/, mood: 'groovy' },
    { test: /can'?t\s*sleep|late\s*night|up\s*late|2am|3am|midnight|insomnia/, mood: 'late night' },
    { test: /i'?m?\s*(feeling|feel|am)\s*(romantic|in\s*love|love|tender|soft)/, mood: 'romantic' },
    { test: /i'?m?\s*(feeling|feel|am)\s*(dark|heavy|moody|brooding|angry|pissed)/, mood: 'dark' },
    { test: /reflecting|thinking\s*a\s*lot|introspect|need\s*to\s*think/, mood: 'introspective' },
    { test: /chill|relax|calm\s*down|unwind|sunday|morning|coffee/, mood: 'warm' },
    { test: /spiritual|pray|hopeful|grateful|thankful|uplift/, mood: 'spiritual' },
    { test: /creative|focus|work|study|zone\s*in/, mood: 'introspective' },
  ];

  // ── Number detection (e.g. "10 songs", "5 tracks") ────────
  const countMatch = lower.match(/\b(\d+)\s*(song|track|artist|pick|rec|recommendation)s?\b/);
  const requestedCount = countMatch ? Math.min(Math.max(parseInt(countMatch[1], 10), 1), 20) : null;

  // ── Direct mood keywords (no "I feel" required) ───────────
  const directMoodMap = {
    'sad':        'melancholic',
    'melancholy': 'melancholic',
    'heartbreak': 'melancholic',
    'late night': 'late night',
    'midnight':   'late night',
    '2am':        'late night',
    '3am':        'late night',
    'dark':       'dark',
    'brooding':   'brooding',
    'chill':      'warm',
    'calm':       'warm',
    'mellow':     'warm',
    'warm':       'warm',
    'romantic':   'romantic',
    'love':       'romantic',
    'groovy':     'groovy',
    'energetic':  'groovy',
    'soulful':    'soulful',
    'spiritual':  'spiritual',
    'healing':    'healing',
    'introspect': 'introspective',
    'cinematic':  'cinematic',
    'ethereal':   'ethereal',
    'dreamy':     'dreamy',
    'raw':        'raw',
    'intimate':   'intimate',
  };

  // Collect all moods the user is expressing (multi-mood support)
  const detectedMoods = new Set();

  // From feelingMap
  for (const { test, mood } of feelingMap) {
    if (test.test(lower)) detectedMoods.add(mood);
  }
  // From direct mood keywords
  for (const [kw, mood] of Object.entries(directMoodMap)) {
    if (lower.includes(kw)) detectedMoods.add(mood);
  }

  if (detectedMoods.size > 0) {
    const moodList = [...detectedMoods];
    for (const mood of moodList) updateUserProfile(null, mood);

    // Score artists: more shared moods = higher score
    const scored = ARTISTS
      .map(a => ({ a, score: a.moods.filter(m => moodList.includes(m)).length }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score);

    // If no direct matches, fall back to closest single mood
    const pool = scored.length >= 2
      ? scored
      : ARTISTS.filter(a => moodList.some(m => a.moods.includes(m))).map(a => ({ a, score: 1 }));

    if (pool.length >= 2) {
      const limit = requestedCount || 8;
      const picks = pool.slice(0, limit);

      const moodLabel = moodList.length > 1
        ? moodList.join(' + ')
        : moodList[0];

      const phrases = {
        'melancholic': 'for when things feel heavy',
        'late night':  'for 2am',
        'warm':        'to ease in',
        'dark':        'for that heavy mood',
        'romantic':    'for that one person',
        'groovy':      'to match that energy',
        'introspective': 'when you need to think',
        'spiritual':   'for that space',
        'soulful':     'full of soul',
        'healing':     'that actually heals',
        'cinematic':   'big and cinematic',
        'brooding':    'slow and brooding',
        'ethereal':    'weightless',
        'intimate':    'just for you',
        'dreamy':      'hazy and dreamlike',
        'raw':         'raw and honest',
      };
      const labelKey = moodList.find(m => phrases[m]) || moodList[0];
      const opening = phrases[labelKey] || 'for that vibe';
      const intro = picks.length > 1
        ? `here are ${picks.length} that fit — ${opening}:`
        : `this one fits — ${opening}:`;

      const list = picks.map((e, i) =>
        `${i + 1}. <strong>${e.a.name}</strong> — ${spotifyLink(moodBestTrack(e.a, moodList), e.a.name)}<br>`
        + `<span style="color:var(--muted);font-size:0.85em;">${e.a.sound}</span>`
      ).join('<br><br>');

      return `${intro}<br><br>${list}`;
    }
  }

  // ── Stopwords ──────────────────────────────────────────────
  const STOP = new Set(['the','and','with','for','that','this','who','what','how',
    'give','tell','about','some','find','like','want','need','make','me','my',
    'you','your','can','could','would','should','is','are','was','were','has',
    'have','had','will','do','does','did','a','an','i','im','its','if','of',
    'to','in','on','at','by','be','so','it','or','not','but','from','as','up',
    'no','more','most','any','all','when','where','which','there','they','them',
    'he','she','his','her','we','our','just','get','let','much','too','than',
    'then','out','into','only','over','even','after','new','old','been','well',
    'now','got','say','said','something','someone','kind','type','sort','stuff',
    'thing','music','artist','artists','song','songs','track','tracks','sound']);

  // ── Extract meaningful query tokens ───────────────────────
  const queryTokens = lower
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP.has(w));

  // ── Build searchable corpus per artist ────────────────────
  const index = ARTISTS.filter(a => a.verified !== false).map(a => ({
    artist: a,
    corpus: [
      a.name, a.genre, a.about, a.sound,
      ...a.moods, ...a.tracks,
      SECTION_LABELS[a.group]
    ].join(' ').toLowerCase()
  }));

  // ── Score artists against query ───────────────────────────
  function scoreArtist(entry) {
    let score = 0;
    const a = entry.artist;
    // Hard name match — very high weight
    if (lower.includes(a.name.toLowerCase())) score += 20;
    for (const token of queryTokens) {
      const corpusWords = entry.corpus.split(/\s+/);
      for (const cw of corpusWords) {
        if (cw === token) { score += 3; break; }
        if (cw.length > 3 && (cw.startsWith(token) || token.startsWith(cw))) { score += 1; break; }
      }
    }
    // Personalization boost — lift artists similar to ones user has explored
    for (const [knownId, count] of Object.entries(userProfile.artistInterests)) {
      const known = ARTISTS.find(x => x.id === knownId);
      if (!known || known.id === a.id) continue;
      const sharedMoods = a.moods.filter(m => known.moods.includes(m)).length;
      const sharedGenre = a.genre.split('/').some(g =>
        known.genre.split('/').some(g2 => g.trim().toLowerCase() === g2.trim().toLowerCase()));
      score += sharedMoods * 0.5 + (sharedGenre ? 0.5 : 0);
    }
    return score;
  }

  const scoredAll = index
    .map(e => ({ ...e, score: scoreArtist(e) }))
    .filter(e => e.score > 0)
    .sort((a, b) => b.score - a.score);

  // ── Intent flags ──────────────────────────────────────────
  const isSoundsLike = /sounds?\s*like|similar\s*to|reminds?\s*(me\s*of)?|fans?\s*of|if\s*i\s*(like|love|enjoy)|who\s*else|alternative\s*to|instead\s*of/.test(lower);
  const isPlaylist   = /playlist|make.*list|give.*list|build|create.*mix|night.*playlist|morning.*playlist|drive.*playlist/.test(lower);
  const isAbout      = /who\s*is|tell.*about|what.*about|info|describe|explain|background|history/.test(lower);
  const isDiscover   = /discover|recommend|suggest|slept\s*on|underrated|listen\s*next|what\s*should|hidden\s*gem|don.?t\s*know\s*where|look\s*for/.test(lower);
  const isClassics   = /classic|legend|golden\s*(era|age)|old\s*school|pioneer|iconic|70s|80s|90s/.test(lower);
  const isRising     = /rising|emerging|fresh|upcoming|new\s*(artist|voice|music)|just\s*came\s*out/.test(lower);
  const isVibe       = /vibe|mood|feeling|feel|energy|atmosphere|sound\s*(like|of)|aesthetic/.test(lower);
  const isWhy        = /why|what\s*makes|what\s*is\s*special|what\s*(sets|makes)/.test(lower);
  const isCompare    = /compar|differ|versus|vs\.?|contrast|between/.test(lower);
  const isPlaylistQ  = /playlist|give me|list|make|build/.test(lower);

  // Treat an artist as explicitly mentioned only on an exact catalog name or alias match.
  const mentionedArtists = findArtistMentions(lower);
  const mentionedArtist = mentionedArtists.length === 1 ? mentionedArtists[0] : null;

  // Track interest in this artist
  if (mentionedArtist) updateUserProfile(mentionedArtist.id, mentionedArtist.moods[0] || null);

  // ── Helper: Spotify search link ───────────────────────────
  function spotifyLink(track, artist) {
    const q = spotifyQ(`${track} ${artist}`);
    return `<a href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener noreferrer" style="color:var(--green);text-decoration:none;" title="Search on Spotify"><em>${escapeHtml(track)}</em></a>`;
  }

  // ── Helper: pick best track for the requested mood ────────────
  function moodBestTrack(artist, requestedMoods = []) {
    const preferred = artist.tracks.filter((track, index) =>
      (!requestedMoods.length || requestedMoods.includes(artist.moods[index])) &&
      !recentTrackKeys.has(getTrackFeedbackKey({ artist: artist.name, track }))
    );
    if (preferred.length) return preferred[0];
    return artist.tracks.find(track =>
      !recentTrackKeys.has(getTrackFeedbackKey({ artist: artist.name, track }))
    ) || artist.tracks[0];
  }

  // ── Helper: artist card ───────────────────────────────────
  function artistCard(a, showTracks = false) {
    const related = ARTISTS
      .filter(x => x.id !== a.id && x.moods.some(m => a.moods.includes(m)))
      .slice(0, 3).map(x => x.name).join(', ');
    const freshTracks = a.tracks.filter(track =>
      !recentTrackKeys.has(getTrackFeedbackKey({ artist: a.name, track }))
    );
    const tracksToShow = freshTracks.length ? freshTracks : a.tracks;
    return `<strong>${a.name}</strong> &nbsp;<em style="color:var(--accent);">${a.genre}</em><br><br>`
      + `${a.about}<br><br>`
      + `<em style="color:var(--muted);">${a.sound}</em>`
      + (showTracks ? `<br><br>tracks: ${tracksToShow.map(t => spotifyLink(t, a.name)).join(', ')}` : `<br><br>start with: ${spotifyLink(moodBestTrack(a, [], history), a.name)}`)
      + (related ? `<br><br>You might also like: <span style="color:var(--accent);">${related}</span>` : '');
  }

  // ── Helper: scored list ───────────────────────────────────
  function scoredList(entries, max = 6) {
    return entries.slice(0, max).map(e =>
      `<strong>${e.artist.name}</strong> <em style="color:var(--muted);font-size:0.85em;">(${e.artist.genre})</em><br>`
      + `<span style="color:var(--muted);font-size:0.9em;">${e.artist.sound}</span>`
    ).join('<br><br>');
  }

  // ── 1. "Who sounds like X?" / "Similar to X?" ────────────
  if (isSoundsLike && mentionedArtist) {
    const ref = mentionedArtist;
    const similar = ARTISTS
      .filter(a => a.id !== ref.id)
      .map(a => ({
        artist: a,
        score: a.moods.filter(m => ref.moods.includes(m)).length * 2
          + (a.genre.split('/').some(g =>
              ref.genre.split('/').some(g2 =>
                g.trim().toLowerCase() === g2.trim().toLowerCase())) ? 3 : 0)
          + (a.group === ref.group ? 1 : 0)
      }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    if (similar.length > 0) {
      const list = similar.map(e =>
        `<strong>${e.artist.name}</strong> (${e.artist.genre})<br>`
        + `<span style="color:var(--muted);font-size:0.9em;">${e.artist.sound}</span><br>`
        + `start with: ${spotifyLink(moodBestTrack(e.artist, [], history), e.artist.name)}`
      ).join('<br><br>');
      return `if you're into ${ref.name}, these should hit the same way:<br><br>${list}`;
    }
  }

  // ── 2. "Compare X and Y" ──────────────────────────────────
  if (isCompare && mentionedArtists.length === 2) {
    const [a, b] = mentionedArtists;
    const sharedMoods = a.moods.filter(m => b.moods.includes(m));
    const sameGenreFamily = a.genre.split('/').some(g =>
      b.genre.split('/').some(g2 => g.trim().toLowerCase() === g2.trim().toLowerCase()));
    let prose = `<strong>${a.name}</strong> and <strong>${b.name}</strong> both carry emotional weight, but they arrive there differently.<br><br>`;
    prose += `${a.name} is ${a.sound.toLowerCase()} — ${a.moods[0] ? "there\u2019s a distinctly <em style=\"color:var(--accent);\">" + a.moods[0] + "</em> quality to it" : "subtle and contained"}. `;
    prose += `${b.name} leans toward ${b.sound.toLowerCase()}, which gives it a <em style="color:var(--accent);">${b.moods[0] || 'different'}</em> feeling altogether.<br><br>`;
    if (sharedMoods.length) {
      prose += `Where they meet: both carry a <strong>${sharedMoods.join(' and ')}</strong> undercurrent that connects them at the root. `;
    } else {
      prose += `They don't share much sonically — that's actually what makes listening to both interesting. `;
    }
    if (!sameGenreFamily) {
      prose += `${a.name} is rooted in ${a.genre}, while ${b.name} draws from ${b.genre}.<br><br>`;
    } else {
      prose += `<br><br>`;
    }
    prose += `start with ${spotifyLink(moodBestTrack(a, [], history), a.name)} and ${spotifyLink(moodBestTrack(b, [], history), b.name)} to hear the contrast.`;
    return prose;
  }

  // ── 3. "What makes X special?" / "Why is X good?" ────────
  if (isWhy && mentionedArtist) {
    const a = mentionedArtist;
    return `${a.about}<br><br>`
      + `sonically it's ${a.sound.toLowerCase()}.<br><br>`
      + `the moods it hits: <em style="color:var(--accent);">${a.moods.join(', ')}</em>`;
  }

  // ── 4. Direct artist question ("tell me about X", "who is X") ──
  if (mentionedArtist && (isAbout || (!isPlaylistQ && !isDiscover && scoredAll[0]?.score >= 15))) {
    return artistCard(mentionedArtist, true);
  }

  // ── 5. Playlist from query ────────────────────────────────
  if (isPlaylistQ && scoredAll.length >= 4) {
    const limit = requestedCount || 10;
    const picks = scoredAll.slice(0, limit);
    const list = picks.map((e, i) =>
      `${i + 1}. <strong>${e.artist.name}</strong> — ${spotifyLink(moodBestTrack(e.artist, scoredAll.map(x => x.artist.moods[0])), e.artist.name)}<br>`
      + `<span style="color:var(--muted);font-size:0.85em;">${e.artist.sound}</span>`
    ).join('<br><br>');
    return `here's ${picks.length} that fit:<br><br>${list}`;
  }

  // ── 6. Discover / slept on ────────────────────────────────
  if (isDiscover || isRising) {
    const pool = scoredAll.filter(e => e.artist.group === 'g3' || e.artist.group === 'g4').slice(0, 5);
    const fallback = ARTISTS.filter(a => a.group === 'g3' || a.group === 'g4')
      .sort(() => Math.random() - 0.5).slice(0, 5).map(a => ({ artist: a }));
    const list = (pool.length >= 3 ? pool : fallback).map(e =>
      `<strong>${e.artist.name}</strong> — ${spotifyLink(moodBestTrack(e.artist, [], history), e.artist.name)}<br>`
      + `<span style="color:var(--muted);font-size:0.9em;">${e.artist.sound}</span>`
    ).join('<br><br>');
    return `these are the ones people sleep on — really worth digging into:<br><br>${list}`;
  }

  // ── 7. Classics ───────────────────────────────────────────
  if (isClassics) {
    const pool = scoredAll.filter(e => e.artist.group === 'g5');
    const fallback = ARTISTS.filter(a => a.group === 'g5').map(a => ({ artist: a }));
    const list = (pool.length > 0 ? pool : fallback)
      .map(e => `<strong>${e.artist.name}</strong> — ${spotifyLink(moodBestTrack(e.artist, [], history), e.artist.name)}`).join('<br>');
    return `the classics section — these are the foundations:<br><br>${list}`;
  }

  // ── 8. Good text match (vibe / genre / mood questions) ────
  if (scoredAll.length >= 3 && scoredAll[0].score >= 5) {
    const top = scoredAll.slice(0, 5);
    const openers = ['these feel right for what you described:', 'here\'s what comes to mind:', 'this is probably what you\'re looking for:'];
    const opener = openers[Math.floor(Math.random() * openers.length)];
    return `${opener}<br><br>${scoredList(top)}`;
  }

  // ── 9. Single strong match ────────────────────────────────
  if (scoredAll.length >= 1 && scoredAll[0].score >= 10) {
    return artistCard(scoredAll[0].artist);
  }

  // ── 10. Genre / style freetext ────────────────────────────
  const genreKeywords = {
    'jazz':       ['jazz','jazzy','saxophone','trumpet','improvisation'],
    'gospel':     ['gospel','church','spiritual','choir','sacred'],
    'funk':       ['funk','funky','groove','groovy','bass line'],
    'electronic': ['electronic','synth','synthesizer','ambient','digital'],
    'indie':      ['indie','lo-fi','bedroom','underground'],
    'dark':       ['dark','heavy','brooding','intense','noir'],
    'smooth':     ['smooth','silky','easy','mellow'],
    'romantic':   ['romantic','love songs','sensual','tender','date night','couples'],
    'sad':        ['sad','cry','tears','heartbreak','grief','breakup'],
    'happy':      ['happy','uplifting','joy','feel good','positive'],
  };

  for (const [label, kws] of Object.entries(genreKeywords)) {
    if (kws.some(kw => lower.includes(kw))) {
      const moodMap = { dark:'dark', smooth:'smooth', romantic:'romantic', sad:'melancholic', happy:'groovy', funk:'groovy', gospel:'spiritual', jazz:'groovy', electronic:'electronic', indie:'alternative' };
      const targetMood = moodMap[label];
      let matches = targetMood
        ? ARTISTS.filter(a => a.moods.includes(targetMood) || a.genre.toLowerCase().includes(label))
        : ARTISTS.filter(a => a.genre.toLowerCase().includes(label));
      if (!matches.length) matches = ARTISTS.filter(a => a.about.toLowerCase().includes(label) || a.sound.toLowerCase().includes(label));
      if (matches.length >= 2) {
        const picks = matches.sort(() => Math.random() - 0.5).slice(0, 5);
        return `for a ${label} sound, these are heavy hitters:<br><br>` + picks.map(a =>
          `<strong>${a.name}</strong> — <em style="color:var(--muted);">${a.sound}</em><br>start with: ${spotifyLink(moodBestTrack(a, [], history), a.name)}`
        ).join('<br><br>');
      }
    }
  }

  // ── 11. List all artists ───────────────────────────────────
  if (/show|list|all|everyone|everything|full|complete|what.*have|what.*got/.test(lower) && /artist|name|roster|catalogue|catalog/.test(lower)) {
    const byGroup = {};
    for (const a of ARTISTS.filter(artist => artist.verified !== false)) { if (!byGroup[a.group]) byGroup[a.group] = []; byGroup[a.group].push(a.name); }
    return `here's the full roster:<br><br>` + Object.entries(byGroup).map(([g, names]) =>
      `<strong>${SECTION_LABELS[g]}</strong><br>${names.join(', ')}`
    ).join('<br><br>');
  }

  // ── 12. Best tracks / where to start ──────────────────────
  if (/best (track|song|record)|top (track|song)|where.*start|starter|entry point|first.*listen/.test(lower)) {
    if (mentionedArtist) {
      const freshTracks = mentionedArtist.tracks.filter(track =>
        !recentTrackKeys.has(getTrackFeedbackKey({ artist: mentionedArtist.name, track }))
      );
      const tracks = freshTracks.length ? freshTracks : mentionedArtist.tracks;
      return `for <strong>${mentionedArtist.name}</strong>, i'd start here:<br><br>`
        + tracks.map((track, i) => `${i + 1}. ${spotifyLink(track, mentionedArtist.name)}`).join('<br>');
    }
    const picks = [...ARTISTS].sort(() => Math.random() - 0.5).slice(0, 5);
    return `some good entry points if you're just getting into the catalogue:<br><br>` + picks.map(a =>
      `<strong>${a.name}</strong> — ${spotifyLink(moodBestTrack(a, [], history), a.name)}`
    ).join('<br>');
  }

  // ── 13. Direct mood words not caught above ─────────────────
  const moodWords = ['intimate','warm','ethereal','haunting','cathartic','cinematic','brooding','nocturnal','healing','meditative','spiritual','experimental','playful','soulful','atmospheric','dreamy','hazy','raw','melancholic'];
  const foundMood = moodWords.find(m => lower.includes(m));
  if (foundMood) {
    const matches = ARTISTS.filter(a => a.moods.includes(foundMood));
    if (matches.length >= 2) {
      return `these all carry that ${foundMood} quality:<br><br>` + matches.slice(0, 5).map(a =>
        `<strong>${a.name}</strong> — <em style="color:var(--muted);">${a.sound}</em>`
      ).join('<br><br>');
    }
  }

  // ── 14. What to play / music for a moment ─────────────────
  if (/what.*(play|listen|put on|hear)|give me (something|anything)|music for (tonight|today|a drive|the ride|a run)|driving|road trip|^good\s*(music|songs?|stuff|vibes?)|^(just\s*)?play\s*something|^something\s*(good|new)|^just\s*(give|play|throw)/.test(lower)) {
    const r1 = ARTISTS[Math.floor(Math.random() * ARTISTS.length)];
    const r2 = ARTISTS.filter(a => a.id !== r1.id)[Math.floor(Math.random() * (ARTISTS.length - 1))];
    const picks2 = [`<strong>${r1.name}</strong> — ${spotifyLink(moodBestTrack(r1, [], history), r1.name)}<br><em style="color:var(--muted);">${r1.sound}</em>`, `<strong>${r2.name}</strong> — ${spotifyLink(moodBestTrack(r2, [], history), r2.name)}<br><em style="color:var(--muted);">${r2.sound}</em>`];
    const intros2 = ['two things worth hearing right now:', 'honestly just put one of these on:', 'here, try one of these:'];
    return `${intros2[Math.floor(Math.random() * intros2.length)]}<br><br>${picks2.join('<br><br>')}`;
  }

  // ── 15. Default ────────────────────────────────────────────
  if (lower.length < 8) return "paint me a picture — what time is it, what are you feeling, what's the energy? the more detail you give, the better i can curate.";
  if (scoredAll.length >= 1 && scoredAll[0].score >= 5) return `this is probably what you're looking for:<br><br>${scoredList(scoredAll.slice(0, 4))}`;
  const fallbacks = [
    "give me more to work with — what's the time of day, what are you feeling, what's the energy? vague gets vague back.",
    "too broad to dial in. describe the moment — like \"it's 3am and i'm in my feelings\" or \"something for a slow sunday morning without any intensity\".",
    "be specific with me. are you heartbroken? driving alone? numb? the detail is what makes the difference between a random pick and the right one."
  ];
  return fallbacks[Math.floor(Math.random() * fallbacks.length)];
}

async function sendChat() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;

  input.value = '';
  appendChatMsg('user', msg);
  chatHistory.push({ role: 'user', text: msg });
  _supabase.auth.getSession().then(({ data: { session } }) => {
    if (session) _supabase.from('chat_messages').insert({ user_id: session.user.id, role: 'user', content: msg });
  });

  const loadingId = 'chat-loading-' + Date.now();
  appendChatMsg('ai', '<span class="loading-pulse">thinking...</span>', loadingId);

  const scrollToBottom = () => {
    const msgs = document.getElementById('chatMessages');
    msgs.scrollTop = msgs.scrollHeight;
  };
  scrollToBottom();

  const linkifyReply = (text) => {
    let out = text;
    // Convert markdown bold/italic to HTML
    out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
    // Convert newlines to <br> for proper line breaks
    out = out.replace(/\n/g, '<br>');

    // 1. Collapse any properly-formed <a href="spotify/apple url">...</a> → bare URL
    out = out.replace(
      /<a\b[^>]*?href=["'](https:\/\/(?:open\.spotify\.com\/search|music\.apple\.com\/search)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
      '$2 $1'
    );
    // 2. Remove ALL remaining <a> / </a> tags — at this point any anchor left is AI-emitted junk
    //    (our own buttons haven't been created yet so nothing real is lost)
    out = out.replace(/<\/?a\b[^>]*>/gi, '');

    // 3. Strip any remaining attribute-fragment tails the AI appends after a URL, e.g.:
    //    URL" target="_blank" rel="noopener noreferrer" class="ai-track-link">Spotify
    //    One pattern covers all orderings: optional quote, then target/rel/class attr(s), then >
    out = out.replace(/["']?\s*(?:target|rel|class)=["'][^>]*>(?:\s*[\w\s]*)?/gi, '');

    // 4. Convert Spotify + Apple Music URL pairs → pill buttons
    //    Each URL may still have a trailing "attrs>text fragment — consume it greedily
    const urlTail = '(?:["\'][^>]*>(?:\\s*[\\w\\s]*)?)?';
    out = out.replace(
      new RegExp(
        `(https:\\/\\/open\\.spotify\\.com\\/search\\/[^\\s<>"']+)${urlTail}\\s+(https:\\/\\/music\\.apple\\.com\\/search\\?term=[^\\s<>"']+)${urlTail}`,
        'g'
      ),
      (_, spotifyUrl, appleUrl) =>
        `<span class="chat-track-source" hidden><a href="${spotifyUrl}"></a><a href="${appleUrl}"></a></span>`
    );
    // 5. Handle remaining standalone Spotify URLs (derive an Apple Music search link)
    out = out.replace(
      new RegExp(`https:\\/\\/open\\.spotify\\.com\\/search\\/([^\\s<>"']+)${urlTail}`, 'g'),
      (_, encoded) => {
        const spotifyUrl = `https://open.spotify.com/search/${encoded}`;
        const appleUrl = `https://music.apple.com/search?term=${appleQ(decodeURIComponent(encoded))}`;
        return `<span class="chat-track-source" hidden><a href="${spotifyUrl}"></a><a href="${appleUrl}"></a></span>`;
      }
    );
    // 6. Strip any leftover bare Apple Music https:// URLs (+ their fragment tails)
    out = out.replace(new RegExp(`https:\\/\\/music\\.apple\\.com\\/search\\?term=[^\\s<>"']+${urlTail}`, 'g'), '');

    return out;
  };

  const finishReply = async (reply) => {
    const loadingEl = document.getElementById(loadingId);
    let renderedReply = linkifyReply(reply);
    const proposedTracks = extractTracksFromChatHTML(renderedReply);
    let verifiedTracks = [];
    let verificationUnavailable = false;
    if (proposedTracks.length) {
      try {
        verifiedTracks = await verifyTracksWithDeezer(proposedTracks);
      } catch (error) {
        verificationUnavailable = true;
        console.warn('Chat track verification failed:', error);
      }

      if (verificationUnavailable) {
        renderedReply += '<br><div class="detail-sound" role="status">Deezer verification is temporarily unavailable. Track links remain available, and previews will try Apple Music and Audius.</div>';
      } else {
        const verifiedKeys = new Set(verifiedTracks.map(track => getTrackFeedbackKey(track)));
        let removedCount = 0;
        const verifiedLines = renderedReply.split(/<br\s*\/?\s*>/i).filter(line => {
          if (!/href=["']https:\/\/open\.spotify\.com\/search\//i.test(line)) return true;
          const lineTracks = extractTracksFromChatHTML(line);
          const isVerified = lineTracks.length > 0 && lineTracks.every(track =>
            verifiedKeys.has(getTrackFeedbackKey(track))
          );
          if (!isVerified) removedCount += Math.max(1, lineTracks.length);
          return isVerified;
        });

        if (removedCount) {
          verifiedLines.push(`<div class="detail-sound" role="status">${removedCount} song suggestion${removedCount === 1 ? ' was' : 's were'} left out because Deezer could not confirm them.</div>`);
        }
        renderedReply = verifiedLines.join('<br>');
      }
    }

    const visibleReply = renderedReply.replace(/<span class="chat-track-source" hidden>[\s\S]*?<\/span>/gi, '');
    const chatTracks = (verificationUnavailable ? proposedTracks : verifiedTracks).map(track => ({
      artist: track.artist,
      track: track.track,
      links: track.links || {}
    }));
    if (chatTracks.length) recordRecentlySuggestedTracks(chatTracks);

    if (loadingEl) {
      loadingEl.innerHTML = visibleReply;
      if (chatTracks.length) {
        const picks = document.createElement('div');
        picks.className = 'chat-track-picks';
        picks.innerHTML = chatTracks.map(renderChatTrackCard).join('');
        loadingEl.appendChild(picks);
      }
      // Detect responses with 3+ tracks and offer save-as-playlist
      const tracks = chatTracks;
      if (tracks.length >= 3) {
        const saveId = 'sv_' + Date.now();
        chatSaveableMessages[saveId] = tracks;
        const bar = document.createElement('div');
        bar.className = 'chat-save-bar';
        bar.id = 'bar_' + saveId;
        bar.innerHTML = `<span style="font-size:0.57rem;color:var(--muted);">${tracks.length} tracks</span>` +
          `<button class="chat-quick-btn" style="color:var(--accent);border-color:rgba(230,230,230,0.4);font-size:0.55rem;" onclick="expandChatSaveBar('${saveId}')">✶ Save as playlist</button>`;
        loadingEl.appendChild(bar);
      }
    }
    const cleanReply = visibleReply
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .trim();
    const trackMemory = chatTracks.map(track => `<!--softwav-track:${encodeURIComponent(track.artist)}|${encodeURIComponent(track.track)}-->`).join('');
    chatHistory.push({ role: 'ai', text: cleanReply, tracks: chatTracks });
    _supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) _supabase.from('chat_messages').insert({ user_id: session.user.id, role: 'assistant', content: `${cleanReply}${trackMemory}` });
    });
    scrollToBottom();
  };

  if (currentUser) {
    try {
      const reply = await callGeminiChat(msg);
      finishReply(reply);
    } catch (e) {
      console.warn('AI chat failed, using local fallback:', e.message);
      finishReply(localChatResponse(msg, chatHistory));
    }
  } else {
    setTimeout(() => finishReply(localChatResponse(msg, chatHistory)), 120);
  }
}

async function callGeminiChat(userMsg) {
  const artistContext = ARTISTS.map(a =>
    `${a.name} (${a.genre}, ${SECTION_LABELS[a.group]}): ${a.about} Sound: ${a.sound}. Moods: ${a.moods.join(', ')}. Key tracks: ${a.tracks.slice(0,2).join(', ')}.`
  ).join('\n');

  const systemPrompt = `You are Soft WAV's music curator: knowledgeable, warm, and conversational, with a love for R&B, soul, neo-soul, and sounds beyond them when they fit. Speak naturally and honestly; if asked, be clear that you are an AI-powered curator.

Personality rules — do NOT break these:
- NEVER say "How can I help you?", "How can I assist?", "What can I do for you?", or anything like that. Ever.
- When someone says "yo", "hey", "what's up", "sup" — just vibe back. Say something like "yo, what are we putting on?" or "what sounds good right now?" — not a question about how to help.
- Be direct, warm, and real. Casual language, contractions, the occasional slang. You are not formal.
- No fluff. No "certainly!", no "great question!", no "of course!".
- Show real opinions. If something is genuinely special, say so. If there's a better pick than what they asked for, say that too.
- Ask follow-up questions sometimes — like a real conversation, not a support ticket.
- Never start with an artist name as a bold header. Weave it into sentences.
- When recommending multiple tracks or artists, ALWAYS use a numbered list (1. 2. 3.) — one artist or track per line. Never dump names in a paragraph.
- Keep it short enough to read in a chat window. This isn't an essay.
- If someone is just chatting or venting, respond to the person first before jumping to music.
- Every time you mention a song or recommend a track, ALWAYS include both a Spotify and Apple Music search link directly after it. Format them on the same line after the track name. Spotify: https://open.spotify.com/search/ARTIST%20TRACK — Apple Music: https://music.apple.com/search?term=ARTIST%20TRACK (replace spaces with %20 in both). Example: Frank Ocean — Ivy https://open.spotify.com/search/Frank%20Ocean%20Ivy https://music.apple.com/search?term=Frank%20Ocean%20Ivy. Do this for EVERY song mentioned, every time, no exceptions. Never say you can't provide links. IMPORTANT: output ONLY the raw URLs as plain text — do NOT wrap them in any HTML tags like &lt;a href&gt;. No HTML whatsoever.

Account memory:
- Use the user's previous messages and preferences to keep recommendations personal.
- Avoid repeating tracks in the recent-pick list unless the user asks for them.
- When a request is broad, ask one thoughtful follow-up instead of guessing.

Artist roster:
${artistContext}

Music rules:
- If someone asks for a playlist of N songs, give exactly N tracks — no matter how large. Never cut it short.
- Always mention at least one specific track and why it fits the mood
- Use your own knowledge of what track best fits the requested mood — don't just default to the most popular song
- Favor great writing, production, and emotional fit over chart position. Look beyond obvious hits to album cuts, overlooked singles, and rising artists; use a familiar hit when it is genuinely the best fit, not by default.
- Explore across the available artists and related sounds instead of returning to the same small group or one narrow style.
- Treat named artists and songs as references to a feeling, not a required shortlist. Follow that feeling toward other artists and adjacent styles; include the reference only when it is the best fit.
- Do not repeat tracks from the recent-pick list unless the user asks for them.
- Do not use arrow symbols or arrow emojis in your wording.
- If you don't know enough about something, say so honestly
- If someone's message is vague — just "sad", "chill vibes", "something good" — do NOT flood them with recs. Ask ONE specific follow-up to get more texture before recommending. Something like "what kind of sad? numb and hollow, or full-on crying in the car?" or "what's the setting — late night alone, daytime, driving?"
- The more specific a person's description, the more precise your picks should be. Match the texture of what they give you.${lastGeneratedPlaylist ? `

User's active playlist (use this as a reference point):
Title: "${lastGeneratedPlaylist.title}" · Mood: "${lastGeneratedPlaylist.mood}"
Tracks: ${lastGeneratedPlaylist.tracks.map(t => t.artist + ' — ' + t.track).join(', ')}
If they ask for more or what else fits, use this playlist's texture and mood as the template.` : ''}`;

  const recentPicks = getRecentChatTracks(chatHistory).slice(0, 30);
  const memoryContext = recentPicks.length
    ? `\n\nRecent tracks already recommended to this account (avoid repeating unless requested):\n${recentPicks.map(track => `- ${track.artist} — ${track.track}`).join('\n')}`
    : '';
  const previousMessages = chatHistory.slice(0, -1).slice(-10);
  const messages = [
    { role: 'system', content: `${systemPrompt}${memoryContext}` },
    ...previousMessages.map(h => ({
      role: h.role === 'user' ? 'user' : 'assistant',
      content: h.text.replace(/<[^>]*>/g, '') + (h.tracks?.length
        ? `\nRecent picks in that reply: ${h.tracks.map(track => `${track.artist} — ${track.track}`).join('; ')}`
        : '')
    })),
    { role: 'user', content: userMsg }
  ];
  return callSharedAI(messages, 0.75);
}

function surpriseMe() {
  const r = ARTISTS[Math.floor(Math.random() * ARTISTS.length)];
  document.getElementById('chatInput').value = `Tell me about ${r.name}`;
  sendChat();
}

function sendQuick(msg) {
  document.getElementById('chatInput').value = msg;
  sendChat();
}

async function loadChatHistory() {
  try {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) return;
    const { data, error } = await _supabase
      .from('chat_messages')
      .select('role,content')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    if (!data || data.length === 0) return;
    const msgs = document.getElementById('chatMessages');
    msgs.innerHTML = '';
    chatHistory = [];
    data.reverse().forEach(row => {
      const role = row.role === 'assistant' ? 'ai' : 'user';
      const tracks = role === 'ai' ? parseStoredChatTracks(row.content) : [];
      const text = role === 'ai'
        ? row.content.replace(/<!--softwav-track:[^>]*-->/g, '').trim()
        : row.content;
      const safeText = escapeHtml(text).replace(/\n/g, '<br>');
      appendChatMsg(role, safeText + (tracks.length ? `<div class="chat-track-picks">${tracks.map(renderChatTrackCard).join('')}</div>` : ''));
      chatHistory.push({ role, text, tracks });
    });
  } catch(e) { console.error('loadChatHistory:', e); }
}

function getRecentChatTracks(history = chatHistory) {
  const recent = [];
  const seen = new Set();
  for (const message of [...history].reverse()) {
    if (message.role !== 'ai') continue;
    for (const track of message.tracks || []) {
      const key = getTrackFeedbackKey(track);
      if (seen.has(key)) continue;
      seen.add(key);
      recent.push({ artist: track.artist, track: track.track });
    }
  }
  return recent.slice(0, 30);
}

function getRecentChatTrackKeys(history = chatHistory) {
  return getRecentChatTracks(history).map(track => getTrackFeedbackKey(track));
}

function renderChatTrackCard(track) {
  const artist = String(track.artist || '').trim();
  const title = String(track.track || '').trim();
  const query = `${artist} ${title}`.trim();
  return `<div class="chat-track-card">
    <div class="chat-track-card-copy"><span class="chat-track-card-artist">${escapeHtml(artist)}</span><span class="chat-track-card-title">${escapeHtml(title)}</span></div>
    <div class="chat-track-card-actions">
      <button type="button" class="ai-track-link" onclick="playChatTrackPreview(${escapeHtml(JSON.stringify(artist))},${escapeHtml(JSON.stringify(title))},this)">Preview</button>
      ${renderStreamingServiceLink(query)}
    </div>
  </div>`;
}

async function playChatTrackPreview(artist, track, trigger = null) {
  const requestId = beginPreviewRequest();
  savedPlaylistPlayback = null;
  clearInjectedAudio();
  setPreviewButtonLoading(trigger, true);
  try {
    if (await playDeezerTrackPreview(artist, track, requestId)) return true;
    if (!isCurrentPreviewRequest(requestId)) return false;
    if (await playAppleMusicTrackPreview(artist, track, requestId)) return true;
    if (!isCurrentPreviewRequest(requestId)) return false;
    const played = await previewAudiusMatch(artist, track, requestId);
    if (!played && isCurrentPreviewRequest(requestId)) {
      showTooltip(`No preview is available for ${String(track || 'this track').trim()} right now.`);
    }
    return played;
  } catch (error) {
    console.error('playChatTrackPreview:', error);
    if (isCurrentPreviewRequest(requestId)) showTooltip('The preview could not start. Try again.');
    return false;
  } finally {
    setPreviewButtonLoading(trigger, false);
  }
}

function parseStoredChatTracks(content = '') {
  const tracks = [];
  const marker = /<!--softwav-track:([^|]+)\|([^>]+)-->/g;
  let match;
  while ((match = marker.exec(content)) !== null) {
    try {
      const artist = decodeURIComponent(match[1]);
      const track = decodeURIComponent(match[2]);
      if (artist && track) tracks.push({ artist, track });
    } catch (error) {
      console.warn('A saved chat track could not be restored:', error);
    }
  }
  return tracks;
}

function appendChatMsg(role, html, id = null) {
  const msgs = document.getElementById('chatMessages');
  document.getElementById('chatWelcome')?.remove();
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  if (id) div.id = id;
  div.innerHTML = html;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

resetChatConversation();

document.addEventListener('keydown', (event) => {
  const panel = document.getElementById('chatPanel');
  if (!panel.classList.contains('open')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    toggleChat(false);
    return;
  }
  if (event.key === 'Tab' && panel.getAttribute('aria-modal') === 'true') {
    const focusable = [...panel.querySelectorAll('button:not(:disabled), textarea:not(:disabled)')]
      .filter(element => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

