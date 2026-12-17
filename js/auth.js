// ============================================================
// INIT
// ============================================================

// ============================================================
// SUPABASE AUTH
// ============================================================

// ⚠ Replace these two values with your own Supabase project credentials:
// Project URL → Supabase dashboard > Project Settings > API
// Publishable key → same page, under "Project API keys"
const SUPABASE_URL  = 'https://mbecdcimfjodnjihfmwz.supabase.co';
const SUPABASE_KEY  = 'sb_publishable_QDJXehjsHTQnTcqu1m2Utg_nPnDwA_z';
const SOFT_WAV_PRODUCTION_URL = 'https://blvckrizz.github.io/Soft-WAV/';
const EMAIL_CONFIRMATION_PARAM = 'email_confirmation';
const emailConfirmationReturnUrl = new URL(window.location.href);
const emailConfirmationReturn = emailConfirmationReturnUrl.searchParams.get(EMAIL_CONFIRMATION_PARAM) === '1';
const emailConfirmationError = (() => {
  const fragment = new URLSearchParams(emailConfirmationReturnUrl.hash.slice(1));
  return emailConfirmationReturnUrl.searchParams.get('error_description')
    || fragment.get('error_description');
})();

const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const GUEST_ACCESS_STORAGE_KEY = 'softWavGuestAccess';

function readGuestAccessPreference() {
  try {
    return sessionStorage.getItem(GUEST_ACCESS_STORAGE_KEY) === 'true';
  } catch (error) {
    console.warn('Guest access could not be restored for this tab:', error);
    return false;
  }
}

function persistGuestAccessPreference(enabled) {
  try {
    if (enabled) sessionStorage.setItem(GUEST_ACCESS_STORAGE_KEY, 'true');
    else sessionStorage.removeItem(GUEST_ACCESS_STORAGE_KEY);
  } catch (error) {
    console.warn('Guest access could not be saved for page navigation:', error);
  }
}

guestAccessRequested = readGuestAccessPreference();

function toggleAuthLearnMore() {
  const options = document.getElementById('authIntroOptions');
  const toggle = document.getElementById('authIntroToggle');
  const open = options.hidden;
  options.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));

  if (!open) resetAuthIntroDetails();
}

function resetAuthIntroDetails() {
  ['appInfoDetails', 'emailInfoDetails'].forEach((id) => {
    const panel = document.getElementById(id);
    const button = document.querySelector(`[aria-controls="${id}"]`);
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  });
}

function toggleAuthIntroDetails(detailsId, toggle) {
  const details = document.getElementById(detailsId);
  const open = !details.hidden;
  resetAuthIntroDetails();

  details.hidden = open;
  toggle.setAttribute('aria-expanded', String(!open));
}
function showAuthOverlay() {
  const overlay = document.getElementById('authOverlay');
  const wasHidden = overlay.style.display === 'none';
  overlay.style.display = 'flex';
  document.getElementById('mainApp').style.display = 'none';
  if (wasHidden) showIntro();
}
function hideAuthOverlay() {
  document.getElementById('authOverlay').style.display = 'none';
  document.getElementById('mainApp').style.display = '';
}
function continueAsGuest() {
  guestAccessRequested = true;
  persistGuestAccessPreference(true);
  document.getElementById('authActionMessage').hidden = true;
  hideAuthOverlay();
  syncAccessControls(currentUser);
  renderCurrentView();
}
function openSignIn(message = '') {
  guestAccessRequested = false;
  persistGuestAccessPreference(false);
  showAuthOverlay();
  showLogin();
  const actionMessage = document.getElementById('authActionMessage');
  actionMessage.textContent = message;
  actionMessage.hidden = !message;
}
function showIntro() {
  document.getElementById('authIntro').style.display = 'block';
  document.getElementById('loginForm').style.display = 'none';
  document.getElementById('signupForm').style.display = 'none';
  document.getElementById('confirmNotice').style.display = 'none';
  document.getElementById('authIntroOptions').hidden = true;
  document.getElementById('authIntroToggle').setAttribute('aria-expanded', 'false');
  document.getElementById('authActionMessage').hidden = true;
  resetAuthIntroDetails();
  clearAuthError();
}
function showLogin() {
  document.getElementById('authIntro').style.display = 'none';
  document.getElementById('loginForm').style.display = '';
  document.getElementById('signupForm').style.display = 'none';
  document.getElementById('confirmNotice').style.display = 'none';
  clearAuthError();
}
function showSignup() {
  document.getElementById('authIntro').style.display = 'none';
  document.getElementById('loginForm').style.display = 'none';
  document.getElementById('signupForm').style.display = '';
  document.getElementById('confirmNotice').style.display = 'none';
  clearAuthError();
}
function showAuthError(msg) {
  const el = document.getElementById('authError');
  el.textContent = msg;
  el.style.display = 'block';
}
function clearAuthError() {
  const el = document.getElementById('authError');
  el.style.display = 'none';
  el.textContent = '';
}
function authKeyDown(e) { if (e.key === 'Enter') signIn(); }
function signupKeyDown(e) { if (e.key === 'Enter') signUp(); }

function getEmailConfirmationRedirectUrl() {
  const currentUrl = new URL(window.location.href);
  const localHosts = ['localhost', '127.0.0.1', '[::1]'];
  const redirectUrl = localHosts.includes(currentUrl.hostname)
    ? new URL(SOFT_WAV_PRODUCTION_URL)
    : new URL(currentUrl.pathname, currentUrl.origin);
  redirectUrl.search = '';
  redirectUrl.hash = '';
  redirectUrl.searchParams.set(EMAIL_CONFIRMATION_PARAM, '1');
  return redirectUrl.toString();
}

async function signIn() {
  clearAuthError();
  const email    = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!email || !password) { showAuthError('Please enter your email and password.'); return; }
  const btn = document.querySelector('#loginForm .btn-gold');
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }
  const { error } = await _supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showAuthError(error.message);
    if (btn) { btn.disabled = false; btn.textContent = 'Sign in'; }
  }
}

async function signUp() {
  clearAuthError();
  const name     = document.getElementById('signupName').value.trim();
  const email    = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  if (!name || !email || !password) { showAuthError('Please fill in all fields.'); return; }
  if (password.length < 6) { showAuthError('Password must be at least 6 characters.'); return; }
  const { error } = await _supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: getEmailConfirmationRedirectUrl(),
      data: { display_name: name }
    }
  });
  if (error) { showAuthError(error.message); return; }
  document.getElementById('signupForm').style.display = 'none';
  document.getElementById('confirmNotice').style.display = '';
}

async function signOut() {
  guestAccessRequested = false;
  persistGuestAccessPreference(false);
  await _supabase.auth.signOut();
}

async function deleteAccount() {
  if (!window.confirm('Permanently delete your Soft WAV account and its saved data? This cannot be undone.')) return;

  const { data: { session }, error: sessionError } = await _supabase.auth.getSession();
  if (sessionError) {
    window.alert(`Could not verify your session: ${sessionError.message}`);
    return;
  }
  if (!session) {
    window.alert('Please sign in again before deleting your account.');
    openSignIn();
    return;
  }

  const button = document.getElementById('deleteAccountBtn');
  if (button) {
    button.disabled = true;
    button.textContent = 'Deleting account...';
  }

  try {
    const response = await fetch(apiUrl('/api/account'), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Account deletion failed (HTTP ${response.status}).`);
    }

    const { error: signOutError } = await _supabase.auth.signOut({ scope: 'local' });
    localStorage.clear();
    sessionStorage.clear();
    if (signOutError) {
      window.alert(`Your account was deleted, but this device could not clear its sign-in session: ${signOutError.message}. Restart the app.`);
      window.location.reload();
      return;
    }

    window.alert('Your account and saved account data were deleted.');
    window.location.reload();
  } catch (error) {
    console.error('Account deletion failed:', error);
    window.alert(error instanceof Error ? error.message : 'Account deletion failed. Please try again.');
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = '<span class="sidebar-icon">×</span>Delete account';
    }
  }
}

function syncAccessControls(user) {
  currentUser = user || null;
  isAdmin = Boolean(user?.email && ADMIN_EMAILS.has(user.email.toLowerCase()));
  document.getElementById('adminSettingsBtn').style.display = isAdmin ? 'inline-flex' : 'none';
  document.getElementById('adminConsoleBtn').style.display = isAdmin ? 'inline-flex' : 'none';
  document.getElementById('adminSidebarLinks').style.display = isAdmin ? 'block' : 'none';
  document.getElementById('sidebarAccount').style.display = user ? 'block' : 'none';
  document.getElementById('guestSidebarAccount').style.display = user ? 'none' : 'block';
  if (!isAdmin) {
    closeAdminSettings();
    closeAdminConsole();
  }
}

setupMiniPlayerControls();

let streamingServiceSelectionRequired = false;

function showStreamingServiceDialog(dialog) {
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
    return;
  }
  dialog.classList.add('is-fallback-open');
  dialog.setAttribute('open', '');
  document.body.classList.add('streaming-service-fallback-open');
}

function hideStreamingServiceDialog(dialog) {
  if (typeof dialog.close === 'function' && dialog.open) {
    dialog.close();
    return;
  }
  dialog.classList.remove('is-fallback-open');
  dialog.removeAttribute('open');
  document.body.classList.remove('streaming-service-fallback-open');
}

function updateStreamingServiceChoiceUI() {
  const selected = document.querySelector('input[name="preferredStreamingService"]:checked');
  document.getElementById('streamingServiceContinue').disabled = !selected;
  document.querySelectorAll('.streaming-service-option').forEach((option) => {
    option.classList.toggle('selected', option.querySelector('input')?.checked === true);
  });
  document.getElementById('streamingServiceStatus').textContent = '';
}

function openStreamingServiceSettings(required = false) {
  const dialog = document.getElementById('streamingServiceDialog');
  streamingServiceSelectionRequired = required;
  document.getElementById('streamingServiceTitle').textContent = required
    ? 'Where do you listen?'
    : 'Your streaming service';
  document.getElementById('streamingServiceDescription').textContent = required
    ? 'Choose your music service. Song links throughout Soft WAV will open there.'
    : 'Choose where your song links should open. You can change this any time.';
  document.getElementById('streamingServiceClose').hidden = required;
  document.getElementById('streamingServiceContinue').textContent = required ? 'Continue' : 'Save preference';

  const selectedService = getPreferredStreamingServiceKey();
  document.querySelectorAll('input[name="preferredStreamingService"]').forEach((input) => {
    input.checked = input.value === selectedService;
  });
  document.getElementById('streamingServiceStatus').textContent = '';
  updateStreamingServiceChoiceUI();
  showStreamingServiceDialog(dialog);
  if (!selectedService) dialog.querySelector('input[name="preferredStreamingService"]')?.focus();
}

function closeStreamingServiceSettings() {
  if (streamingServiceSelectionRequired) return;
  hideStreamingServiceDialog(document.getElementById('streamingServiceDialog'));
}

function saveStreamingServiceChoice() {
  const selected = document.querySelector('input[name="preferredStreamingService"]:checked');
  if (!selected) {
    document.getElementById('streamingServiceStatus').textContent = 'Choose a service to continue.';
    return;
  }

  const persisted = setStreamingServicePreference(selected.value);
  updateStreamingServiceLinks();
  hideStreamingServiceDialog(document.getElementById('streamingServiceDialog'));
  streamingServiceSelectionRequired = false;
  if (!persisted) showTooltip('Your service choice is active for this visit, but could not be saved in this browser.');
}

function initializeStreamingServicePreference() {
  const dialog = document.getElementById('streamingServiceDialog');
  dialog.addEventListener('cancel', (event) => {
    if (streamingServiceSelectionRequired) event.preventDefault();
  });
  document.querySelectorAll('[data-streaming-service-logo]').forEach((logo) => {
    logo.innerHTML = renderStreamingServiceIcon(logo.dataset.streamingServiceLogo);
  });
  document.querySelectorAll('input[name="preferredStreamingService"]').forEach((input) => {
    input.addEventListener('change', updateStreamingServiceChoiceUI);
  });

  updateStreamingServiceControl();
  if (getPreferredStreamingServiceKey()) updateStreamingServiceLinks();
  else openStreamingServiceSettings(true);
}

requestAnimationFrame(initializeStreamingServicePreference);

let emailConfirmationReturnHandled = false;
function handleEmailConfirmationReturn(event, session) {
  if (!emailConfirmationReturn || emailConfirmationReturnHandled
    || (!session && event !== 'INITIAL_SESSION')) return;

  emailConfirmationReturnHandled = true;
  const callbackUrl = new URL(window.location.href);
  callbackUrl.searchParams.delete(EMAIL_CONFIRMATION_PARAM);
  callbackUrl.searchParams.delete('error');
  callbackUrl.searchParams.delete('error_code');
  callbackUrl.searchParams.delete('error_description');
  callbackUrl.hash = '';
  window.history.replaceState(window.history.state, '', `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`);

  if (!session) {
    const message = emailConfirmationError
      ? `Email confirmation failed: ${emailConfirmationError}`
      : 'Your email is confirmed. Sign in with the same email and password to continue.';
    openSignIn(message);
  }
}

// Watch auth state — this fires on load and on every login/logout
_supabase.auth.onAuthStateChange((event, session) => {
  syncAccessControls(session?.user);
  handleEmailConfirmationReturn(event, session);
  if (session) {
    guestAccessRequested = false;
    persistGuestAccessPreference(false);
    hideAuthOverlay();
    loadSavedPlaylists();
    loadFavorites().then(() => renderCurrentView());
    loadChatHistory();
    loadApprovedArtistCatalog();
    // Keep the username in the header and sign-out in the sidebar.
    if (!document.getElementById('headerUsername')) {
      const displayName = session.user.user_metadata?.display_name || session.user.email.split('@')[0];
      const actions = document.querySelector('.header-actions');
      if (actions) {
        const nameEl = document.createElement('span');
        nameEl.id = 'headerUsername';
        nameEl.style.cssText = 'font-size:0.5rem;color:var(--muted);font-family:"Manrope",monospace;letter-spacing:0.08em;white-space:nowrap;';
        nameEl.textContent = displayName;
        actions.prepend(nameEl);
      }
    }
    if (document.body.dataset.appPage === 'suggest-artist' && ['INITIAL_SESSION', 'SIGNED_IN'].includes(event)) {
      openArtistSuggestionModal();
    }
  } else {
    chatHistory = [];
    resetChatConversation();
    if (guestAccessRequested) hideAuthOverlay();
    else {
      savedPlaylistPlayback = null;
      clearInjectedAudio();
      closeDetail();
      showAuthOverlay();
    }
    closeArtistSuggestionModal();
    favoriteArtistIds = readGuestFavoriteIds();
    savedPlaylists = [];
    updateSavedCount();
    updateChatDownloadBtn();
    renderCurrentView();
    resetChatConversation();
    const nameEl = document.getElementById('headerUsername');
    if (nameEl) nameEl.remove();
  }
});

updateSavedCount();
updateChatDownloadBtn();
renderCurrentView();

// Close the mainApp wrapper
document.getElementById('mainApp').insertAdjacentHTML('beforeend', '');

