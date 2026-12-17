import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  getContentType,
  isAllowedAuthPopupUrl,
  resolveSafeAssetPath,
  sanitizeDesktopUserAgent,
  startStaticServer,
} = require('./desktopHelpers.cjs');

test('isAllowedAuthPopupUrl permits about:blank, Firebase Auth handler, Google Sign-In, and local origin', () => {
  const localOrigin = 'http://localhost:45123';
  assert.equal(isAllowedAuthPopupUrl('', localOrigin), true);
  assert.equal(isAllowedAuthPopupUrl('about:blank', localOrigin), true);
  assert.equal(isAllowedAuthPopupUrl('https://accounts.google.com/o/oauth2/auth', localOrigin), true);
  assert.equal(
    isAllowedAuthPopupUrl('https://steel-blueprint-zv85f.firebaseapp.com/__/auth/handler', localOrigin),
    true
  );
  assert.equal(isAllowedAuthPopupUrl('http://localhost:45123/index.html', localOrigin), true);
  assert.equal(isAllowedAuthPopupUrl('https://example.com', localOrigin), false);
  assert.equal(isAllowedAuthPopupUrl('http://accounts.google.com', localOrigin), false);
});

test('sanitizeDesktopUserAgent removes Electron tokens while keeping Chromium UA', () => {
  const ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) cairn-desktop/1.0.0 Chrome/134.0.6998.44 Electron/35.0.0 Safari/537.36';
  const cleaned = sanitizeDesktopUserAgent(ua);
  assert.equal(cleaned.includes('Electron/'), false);
  assert.equal(cleaned.includes('cairn-desktop/'), false);
  assert.equal(cleaned.includes('Chrome/134.0.6998.44'), true);
});

test('resolveSafeAssetPath prevents directory traversal', () => {
  const root = '/tmp/cairn-dist';
  assert.equal(resolveSafeAssetPath(root, '/'), path.resolve(root, 'index.html'));
  assert.equal(resolveSafeAssetPath(root, '/assets/app.js?v=1'), path.resolve(root, 'assets/app.js'));
  assert.equal(resolveSafeAssetPath(root, '/../../etc/passwd'), null);
});

test('startStaticServer serves dist files over http://localhost and falls back to index.html', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cairn-desktop-test-'));
  fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html><html><body>Cairn</body></html>');
  fs.writeFileSync(path.join(tmpDir, 'app.js'), 'console.log("ok");');

  const srv = await startStaticServer(tmpDir, 0);
  try {
    assert.ok(srv.url.startsWith('http://localhost:'));
    const homeRes = await fetch(srv.url);
    assert.equal(homeRes.status, 200);
    assert.match(homeRes.headers.get('content-type') || '', /text\/html/);
    assert.match(await homeRes.text(), /Cairn/);

    const jsRes = await fetch(`${srv.origin}/app.js`);
    assert.equal(jsRes.status, 200);
    assert.equal(getContentType('app.js'), 'application/javascript; charset=utf-8');

    const spaRes = await fetch(`${srv.origin}/sanctuary`);
    assert.equal(spaRes.status, 200);
    assert.match(await spaRes.text(), /Cairn/);
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
