import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractFirebaseAuthCode,
  formatFirebaseAuthError,
  shouldFallbackToRedirect,
} from './authErrors';

test('extractFirebaseAuthCode reads code property and falls back to message regex', () => {
  assert.equal(
    extractFirebaseAuthCode({ code: 'auth/popup-blocked', message: 'blocked' }),
    'auth/popup-blocked'
  );
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/unauthorized-domain).')),
    'auth/unauthorized-domain'
  );
  assert.equal(extractFirebaseAuthCode(new Error('Something else')), '');
});

test('shouldFallbackToRedirect only enables redirect outside iframes on popup-blocked', () => {
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked', false), true);
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked', true), false);
  assert.equal(shouldFallbackToRedirect('auth/unauthorized-domain', false), false);
});

test('formatFirebaseAuthError gives actionable guidance per error code', () => {
  const unauth = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
    { hostname: 'localhost', protocol: 'http:', embeddedInIframe: false }
  );
  assert.ok(unauth);
  assert.match(unauth.message, /Add "localhost" to Firebase Console/);
  assert.equal(unauth.canTryRedirect, false);

  const fileOrigin = formatFirebaseAuthError(
    { code: 'auth/operation-not-supported-in-this-environment', message: 'bad protocol' },
    { hostname: '', protocol: 'file:', embeddedInIframe: false }
  );
  assert.ok(fileOrigin);
  assert.match(fileOrigin.message, /http:\/\/ or https:\/\/ origin/);

  const blockedIframe = formatFirebaseAuthError(
    { code: 'auth/popup-blocked', message: 'blocked' },
    { hostname: 'ais-dev.run.app', protocol: 'https:', embeddedInIframe: true }
  );
  assert.ok(blockedIframe);
  assert.equal(blockedIframe.showOpenInNewTab, true);
  assert.equal(blockedIframe.canTryRedirect, false);

  const userClosed = formatFirebaseAuthError(
    { code: 'auth/popup-closed-by-user', message: 'closed' },
    { hostname: 'cairn-app.ai.studio', protocol: 'https:', embeddedInIframe: false, elapsedMs: 2400 }
  );
  assert.equal(userClosed, null);

  const instantClose = formatFirebaseAuthError(
    { code: 'auth/popup-closed-by-user', message: 'closed' },
    { hostname: 'cairn-app.ai.studio', protocol: 'https:', embeddedInIframe: true, elapsedMs: 120 }
  );
  assert.ok(instantClose);
  assert.equal(instantClose.showOpenInNewTab, true);
});
