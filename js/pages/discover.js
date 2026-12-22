function renderDiscoverView(container) {
  const moods = getDailyMoodSuggestions(8);
  const moodTones = ['amber', 'violet', 'blue', 'rose', 'teal', 'coral', 'gold', 'indigo'];
  container.innerHTML = `
    <header class="page-header">
      <div class="page-eyebrow">Discover</div>
      <h1 class="page-title">What do you want to hear?</h1>
      <p class="page-copy">Tell us what you feel like hearing, or choose one of today's moods.</p>
    </header>
    <section class="discover-composer" aria-label="Create a playlist from a mood">
      <div class="discover-prompt">
        <div class="discover-prompt-heading">
          <span>Your listening mood</span>
          <span>Use your own words</span>
        </div>
        <label class="sr-only" for="discoverMoodInput">Describe what you want to hear</label>
        <textarea id="discoverMoodInput" placeholder="Something warm for the drive home, with a little soul."></textarea>
        <div class="discover-prompt-actions">
          <span class="discover-prompt-hint">Describe a mood, moment, or artist</span>
          <button class="btn btn-gold" onclick="openPlaylistFromPrompt()">Create playlist</button>
        </div>
      </div>
      <div class="discover-composer-art" aria-hidden="true">
        <div class="discover-composer-disc"></div>
        <svg class="discover-composer-tonearm" viewBox="0 0 220 205" preserveAspectRatio="xMidYMid meet">
          <circle cx="185" cy="31" r="19" fill="#17181b" stroke="#b3aa9d" stroke-opacity=".3" stroke-width="1.5" />
          <circle cx="185" cy="31" r="10" fill="#292a2d" stroke="#d4cbbd" stroke-opacity=".42" stroke-width="1.5" />
          <circle cx="185" cy="31" r="3.5" fill="#aaa398" />
          <path d="M182 45 C178 59 173 73 173 89 L171 124" fill="none" stroke="#090a0c" stroke-linecap="round" stroke-linejoin="round" stroke-width="10" />
          <path d="M182 45 C178 59 173 73 173 89 L171 124" fill="none" stroke="#858589" stroke-linecap="round" stroke-linejoin="round" stroke-width="6" />
          <path d="M182 45 C178 59 173 73 173 89 L171 124" fill="none" stroke="#d0ccc4" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" />
          <path d="M164 121 L177 123 L175 132 L163 130 Z" fill="#292a2d" stroke="#99948b" stroke-width="1.2" />
          <path d="M168 130 L167 139" fill="none" stroke="#e1d6c3" stroke-linecap="round" stroke-width="1.6" />
        </svg>
        <div class="discover-composer-notes">
          <svg class="discover-note" viewBox="0 0 36 36"><path d="M20 3v18.2a5 5 0 1 1-3-4.58V8l11-2.4v18.1a5 5 0 1 1-3-4.58V3.7L20 5z" /></svg>
          <svg class="discover-note" viewBox="0 0 36 36"><path d="M20 3v18.2a5 5 0 1 1-3-4.58V8l11-2.4v18.1a5 5 0 1 1-3-4.58V3.7L20 5z" /></svg>
          <svg class="discover-note" viewBox="0 0 36 36"><path d="M20 3v18.2a5 5 0 1 1-3-4.58V8l11-2.4v18.1a5 5 0 1 1-3-4.58V3.7L20 5z" /></svg>
        </div>
      </div>
    </section>
    <section class="page-section discover-moods-section">
      <div class="page-section-heading">
        <div>
          <div class="page-section-label">Choose a mood</div>
          <h2 class="page-section-title">Today's mood picks</h2>
        </div>
        <span class="discover-mood-count">${moods.length} moods</span>
      </div>
      <div class="home-mood-grid discover-mood-grid">
        ${moods.map((mood, index) => `
          <button
            class="home-mood-button discover-mood-card"
            type="button"
            data-tone="${moodTones[index % moodTones.length]}"
            data-mood-name="${escapeHtml(mood.name)}"
            aria-label="Create a playlist for ${escapeHtml(mood.name)}. ${escapeHtml(mood.description)}"
          >
            <span class="discover-mood-record" aria-hidden="true"><span></span></span>
            <span class="discover-mood-index">MOOD / 0${index + 1}</span>
            <span class="home-mood-copy">
              <span class="home-mood-title">${escapeHtml(mood.name)}</span>
              <span class="home-mood-description">${escapeHtml(mood.description)}</span>
            </span>
            <span class="discover-mood-action">Start with this mood</span>
          </button>
        `).join('')}
      </div>
    </section>`;
  container.querySelectorAll('.home-mood-button[data-mood-name]').forEach((button) => {
    button.addEventListener('click', () => startPlaylistForMood(button.dataset.moodName));
  });
}

function openPlaylistFromPrompt() {
  const prompt = document.getElementById('discoverMoodInput')?.value.trim();
  if (!prompt) {
    document.getElementById('discoverMoodInput')?.focus();
    return;
  }
  openPlaylistModal();
  resetQuickPlaylistOptions();
  const customMood = document.getElementById('customMood');
  customMood.value = prompt;
  onCustomMoodInput();
  generatePlaylist();
}

function resetQuickPlaylistOptions() {
  selectedMoods = [];
  selectedMood = '';
  document.querySelectorAll('.mood-preset-btn').forEach((button) => {
    button.classList.remove('selected');
    button.setAttribute('aria-pressed', 'false');
  });
  selectedLength = 10;
  document.querySelectorAll('.length-btn').forEach((button) => {
    const selected = Number.parseInt(button.textContent, 10) === selectedLength;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.getElementById('customLengthInput').value = '';
  document.getElementById('playlistEnergy').value = 'balanced';
  document.getElementById('stayCloseToMood').checked = true;
  ['ctxReferenceArtists', 'ctxAvoidArtists', 'ctxPlace', 'ctxColor', 'ctxExperience'].forEach((id) => {
    document.getElementById(id).value = '';
  });
  updatePlaylistSetupSummary();
}

function startPlaylistForMood(mood, quick = true) {
  openPlaylistModal();
  if (quick) resetQuickPlaylistOptions();
  const preset = [...document.querySelectorAll('.mood-preset-btn')].find(button => button.textContent.trim() === mood);
  if (!preset) return;
  selectPreset(preset, mood);
  if (quick) generatePlaylist();
}

