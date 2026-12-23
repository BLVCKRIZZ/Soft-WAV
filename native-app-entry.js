import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

const isNative = typeof window.Capacitor !== 'undefined' && window.Capacitor.isNativePlatform();

async function setupStatusBar() {
  if (!isNative) return;
  await StatusBar.setStyle({ style: Style.Dark });
  await StatusBar.setBackgroundColor({ color: '#080809' }).catch(() => {});
  await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
}

async function hapticLight() {
  if (!isNative) return;
  await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

async function hapticSuccess() {
  if (!isNative) return;
  await Haptics.notification({ type: 'SUCCESS' }).catch(() => {});
}

window.SoftWavNative = Object.freeze({
  isNative,
  hapticLight,
  hapticSuccess,
});

if (isNative) {
  setupStatusBar();

  App.addListener('backButton', () => {
    const detailPanel = document.getElementById('detailPanel');
    const chatPanel = document.getElementById('chatPanel');
    const playlistModal = document.getElementById('playlistModal');
    const outputModal = document.getElementById('playlistOutputModal');
    const managerModal = document.getElementById('playlistManagerModal');

    if (detailPanel?.classList.contains('open')) {
      closeDetail?.();
      return;
    }
    if (chatPanel?.classList.contains('open')) {
      toggleChat?.(false);
      return;
    }
    if (playlistModal?.classList.contains('open')) {
      closePlaylistModal?.();
      return;
    }
    if (outputModal?.classList.contains('open')) {
      closePlaylistOutput?.();
      return;
    }
    if (managerModal?.classList.contains('open')) {
      closePlaylistManager?.();
      return;
    }

    window.history.length > 1 ? window.history.back() : App.exitApp();
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('button, a')) hapticLight();
  }, { passive: true });

  window.addEventListener('load', () => {
    window.setTimeout(() => SplashScreen.hide({ fadeOutDuration: 350 }), 300);
  });
}
