export interface AuthErrorContext {
  hostname: string;
  protocol: string;
  embeddedInIframe: boolean;
  elapsedMs?: number;
}

export interface FormattedAuthError {
  code: string;
  message: string;
  showOpenInNewTab: boolean;
  canTryRedirect: boolean;
}

export function extractFirebaseAuthCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      return code.trim();
    }
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (match?.[1]) {
    return match[1].toLowerCase();
  }
  return '';
}

export function isEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function shouldFallbackToRedirect(code: string, embeddedInIframe: boolean): boolean {
  if (embeddedInIframe) return false;
  return code === 'auth/popup-blocked';
}

export function formatFirebaseAuthError(
  error: unknown,
  context: AuthErrorContext
): FormattedAuthError | null {
  const code = extractFirebaseAuthCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const host = context.hostname || context.protocol || 'this host';
  const elapsedMs = typeof context.elapsedMs === 'number' ? context.elapsedMs : 1500;

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('unauthorized-domain')) {
    return {
      code: code || 'auth/unauthorized-domain',
      message: `Add "${host}" to Firebase Console → Authentication → Settings → Authorized domains to enable Google Sign-In on this host.`,
      showOpenInNewTab: false,
      canTryRedirect: false,
    };
  }

  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    rawMessage.includes('operation-not-supported-in-this-environment')
  ) {
    return {
      code: code || 'auth/operation-not-supported-in-this-environment',
      message: `Google Sign-In requires an http:// or https:// origin (${context.protocol || 'current'} is not supported). Use the updated desktop build or open Cairn in a standard browser.`,
      showOpenInNewTab: context.embeddedInIframe,
      canTryRedirect: false,
    };
  }

  if (code === 'auth/popup-blocked' || rawMessage.includes('popup-blocked')) {
    return {
      code: code || 'auth/popup-blocked',
      message: context.embeddedInIframe
        ? 'Your browser blocked the Google Sign-In popup inside this embedded view. Allow popups for this site or open Cairn in a new tab to sign in.'
        : 'Your browser blocked the sign-in popup. Allow popups for this site or use redirect sign-in below.',
      showOpenInNewTab: context.embeddedInIframe,
      canTryRedirect: !context.embeddedInIframe,
    };
  }

  if (code === 'auth/cancelled-popup-request' || rawMessage.includes('cancelled-popup-request')) {
    return {
      code: code || 'auth/cancelled-popup-request',
      message: 'Another sign-in popup request superseded this one. Please wait a moment and try again.',
      showOpenInNewTab: context.embeddedInIframe,
      canTryRedirect: !context.embeddedInIframe,
    };
  }

  if (code === 'auth/popup-closed-by-user' || rawMessage.includes('popup-closed-by-user')) {
    // If closed almost instantaneously (< 800ms), a popup/third-party storage blocker likely terminated it
    if (elapsedMs < 800) {
      return {
        code: code || 'auth/popup-closed-by-user',
        message: context.embeddedInIframe
          ? 'The sign-in popup closed immediately. Open Cairn in a new tab or allow popups and third-party cookies for firebaseapp.com.'
          : 'The sign-in popup closed immediately. Allow popups or use redirect sign-in below.',
        showOpenInNewTab: context.embeddedInIframe,
        canTryRedirect: !context.embeddedInIframe,
      };
    }
    return null;
  }

  if (code === 'auth/network-request-failed' || rawMessage.includes('network-request-failed')) {
    return {
      code: code || 'auth/network-request-failed',
      message:
        'Network error while reaching Google Sign-In. Check your internet connection or disable ad/tracker blockers for accounts.google.com and try again.',
      showOpenInNewTab: false,
      canTryRedirect: false,
    };
  }

  if (
    code === 'auth/internal-error' ||
    code === 'auth/missing-initial-state' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return {
      code,
      message: context.embeddedInIframe
        ? `Google Sign-In could not initialize inside this embedded frame (${code}). Open Cairn in a new tab or allow third-party cookies for firebaseapp.com.`
        : `Google Sign-In could not initialize (${code}). Ensure cookies and site storage are enabled, then try again.`,
      showOpenInNewTab: context.embeddedInIframe,
      canTryRedirect: !context.embeddedInIframe,
    };
  }

  const label = code ? ` (${code})` : '';
  return {
    code: code || 'auth/unknown',
    message: rawMessage
      ? `Sign in could not be completed${label}: ${rawMessage}`
      : `Sign in could not be completed${label}. Please try again.`,
    showOpenInNewTab: context.embeddedInIframe,
    canTryRedirect: !context.embeddedInIframe,
  };
}
