const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function resolveSafeAssetPath(rootDir, urlPath) {
  const rootResolved = path.resolve(rootDir);
  const rawPathname = String(urlPath || '/').split('?')[0].split('#')[0];
  let cleanPath = '/';
  try {
    cleanPath = decodeURIComponent(rawPathname || '/');
  } catch {
    return null;
  }

  const segments = cleanPath.split(/[\\/]+/);
  if (segments.includes('..')) {
    return null;
  }

  const relative = cleanPath.replace(/^\/+/, '');
  const candidate = path.resolve(rootResolved, relative || 'index.html');
  if (candidate !== rootResolved && !candidate.startsWith(rootResolved + path.sep)) {
    return null;
  }
  return candidate;
}

function sanitizeDesktopUserAgent(userAgent) {
  return String(userAgent || '')
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*cairn-desktop\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isAllowedAuthPopupUrl(rawUrl, localOrigin) {
  if (!rawUrl || rawUrl === 'about:blank' || rawUrl.startsWith('about:')) {
    return true;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (localOrigin) {
    try {
      if (parsed.origin === new URL(localOrigin).origin) {
        return true;
      }
    } catch {
      // Ignore malformed localOrigin
    }
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  return (
    host === 'accounts.google.com' ||
    host === 'accounts.youtube.com' ||
    host === 'apis.google.com' ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.web.app')
  );
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

async function startStaticServer(distDir, preferredPort = 45123) {
  const rootDir = path.resolve(distDir);
  const indexHtml = path.join(rootDir, 'index.html');

  const server = http.createServer((req, res) => {
    const target = resolveSafeAssetPath(rootDir, req.url || '/');
    if (!target) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let fileToServe = target;
    if (fs.existsSync(fileToServe) && fs.statSync(fileToServe).isDirectory()) {
      fileToServe = path.join(fileToServe, 'index.html');
    }
    if (!fs.existsSync(fileToServe)) {
      fileToServe = indexHtml;
    }

    fs.readFile(fileToServe, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': getContentType(fileToServe),
        'Cache-Control': 'no-cache',
      });
      res.end(content);
    });
  });

  let actualPort;
  try {
    actualPort = await listenOnPort(server, preferredPort);
  } catch (err) {
    if (err && err.code === 'EADDRINUSE' && preferredPort !== 0) {
      actualPort = await listenOnPort(server, 0);
    } else {
      throw err;
    }
  }

  return {
    server,
    port: actualPort,
    url: `http://localhost:${actualPort}/`,
    origin: `http://localhost:${actualPort}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

module.exports = {
  getContentType,
  isAllowedAuthPopupUrl,
  resolveSafeAssetPath,
  sanitizeDesktopUserAgent,
  startStaticServer,
};
