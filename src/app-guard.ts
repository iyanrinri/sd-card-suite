const GUARD_URL = 'https://api.npoint.io/39f6e92da2fd8f7b31ab';
const CHECK_INTERVAL_MS = 30_000;
const FETCH_TIMEOUT_MS = 8_000;

type GuardState = 'ok' | 'disabled' | 'offline';

interface GuardResponse {
  enabled?: boolean;
  destroyed?: boolean;
}

const OVERLAY_ID = 'app-guard-overlay';

let currentState: GuardState = 'ok';
let isChecking = false;

const ICONS: Record<Exclude<GuardState, 'ok'>, string> = {
  disabled: `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
  </svg>`,
  offline: `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <line x1="1" y1="1" x2="23" y2="23"></line>
    <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
    <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
    <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
    <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
    <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
    <line x1="12" y1="20" x2="12.01" y2="20"></line>
  </svg>`,
};

const COPY: Record<Exclude<GuardState, 'ok'>, { title: string; message: string }> = {
  disabled: {
    title: 'Halaman Tidak Dapat Diakses',
    message:
      'Maaf, halaman ini sedang dinonaktifkan dan tidak dapat diakses saat ini.',
  },
  offline: {
    title: 'Koneksi Internet Diperlukan',
    message:
      'Aplikasi ini membutuhkan koneksi internet untuk dapat digunakan. Pastikan perangkat Anda terhubung ke internet, lalu coba lagi.',
  },
};

function getOrCreateOverlay(): HTMLElement {
  let overlay = document.getElementById(OVERLAY_ID);
  if (overlay) return overlay;

  overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.className = 'app-guard-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  document.body.appendChild(overlay);
  return overlay;
}

function renderOverlay(state: GuardState): void {
  if (state === currentState && (state === 'ok' || document.getElementById(OVERLAY_ID))) {
    return;
  }
  currentState = state;

  const existing = document.getElementById(OVERLAY_ID);
  if (state === 'ok') {
    existing?.remove();
    return;
  }

  const overlay = getOrCreateOverlay();
  const { title, message } = COPY[state];
  overlay.dataset.state = state;
  overlay.innerHTML = `
    <div class="app-guard-card">
      <div class="app-guard-icon app-guard-icon--${state}">
        ${ICONS[state]}
      </div>
      <h2 class="app-guard-title">${title}</h2>
      <p class="app-guard-message">${message}</p>
      <button type="button" class="app-guard-retry" id="app-guard-retry-btn">
        Coba Lagi
      </button>
    </div>
  `;

  const retryBtn = document.getElementById('app-guard-retry-btn');
  retryBtn?.addEventListener('click', () => {
    void checkAppStatus();
  });
}

export async function checkAppStatus(): Promise<void> {
  if (isChecking) return;

  if (!navigator.onLine) {
    renderOverlay('offline');
    return;
  }

  isChecking = true;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(GUARD_URL, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      renderOverlay('offline');
      return;
    }

    const data = (await response.json()) as GuardResponse;
    if (data.enabled === false) {
      renderOverlay('disabled');
    } else {
      renderOverlay('ok');
    }
  } catch {
    renderOverlay('offline');
  } finally {
    window.clearTimeout(timeoutId);
    isChecking = false;
  }
}

export function initAppGuard(): void {
  void checkAppStatus();
  window.setInterval(() => {
    void checkAppStatus();
  }, CHECK_INTERVAL_MS);

  window.addEventListener('online', () => {
    void checkAppStatus();
  });
  window.addEventListener('offline', () => {
    renderOverlay('offline');
  });
}
