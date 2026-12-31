const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = parseInt(process.env.PORT || '3000', 10);
const ROOT_DIR = __dirname;

const bootnodeHandler = require('./api/bootnode');
const versionHandler = require('./api/version');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.exe': 'application/octet-stream',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.sh': 'text/x-sh',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

function getContentType(filePath) {
  if (filePath.endsWith(`${path.sep}.well-known${path.sep}api-catalog`)) {
    return 'application/linkset+json; charset=utf-8';
  }
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function wrapRes(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (obj) => {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(obj));
  };
  return res;
}

const MAX_BODY_BYTES = 64 * 1024;

function readBody(req) {
  return new Promise((resolve) => {
    if (req.method !== 'POST' && req.method !== 'PUT') return resolve('');
    let body = '';
    let size = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        aborted = true;
        req.destroy();
        return resolve('');
      }
      body += chunk;
    });
    req.on('end', () => {
      if (!aborted) resolve(body);
    });
    req.on('error', () => resolve(''));
  });
}

function isBlockedStaticPath(relPath) {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  if (!normalized) return false;
  if (
    normalized === 'server.js' ||
    normalized === 'vercel.json' ||
    normalized === 'package.json' ||
    normalized === 'package-lock.json' ||
    normalized.startsWith('api/') ||
    normalized.endsWith('.tmp') ||
    normalized.endsWith('bootnode-state.json')
  ) {
    return true;
  }
  const segments = normalized.split('/');
  if (segments.some((s) => s.startsWith('.'))) {
    const allowedWellKnown =
      normalized === '.well-known/security.txt' ||
      normalized === '.well-known/api-catalog';
    return !allowedWellKnown;
  }
  return false;
}

function setSecurityHeaders(res) {
  if (!res.getHeader('X-Content-Type-Options')) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }
  if (!res.getHeader('X-Frame-Options')) {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  if (!res.getHeader('Referrer-Policy')) {
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!res.getHeader('Permissions-Policy')) {
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  }
  if (!res.getHeader('Content-Security-Policy')) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'"
    );
  }
}

const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname || '/';
  const host = (req.headers.host || '').toLowerCase();
  req.query = parsed.query || {};
  wrapRes(res);

  // Bootnode & JSON-RPC Routes (supports direct https://explorer.quanthreum.com and /bootnode without /api/)
  const isBootnodeQuery = pathname === '/' && (
    req.method === 'POST' ||
    req.query.report_height !== undefined ||
    req.query.validator !== undefined ||
    req.query.depositor !== undefined ||
    req.query.action !== undefined ||
    req.query.register_wallet !== undefined
  );

  if (
    isBootnodeQuery ||
    pathname === '/bootnode' ||
    pathname === '/api/bootnode' ||
    pathname === '/api/p2p' ||
    pathname === '/api/testnet'
  ) {
    req.body = await readBody(req);
    return bootnodeHandler(req, res);
  }
  if (pathname === '/api/version') {
    req.body = await readBody(req);
    return versionHandler(req, res);
  }

  // Static & Clean URL resolution (with host routing for explorer. and admin.)
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    return res.end('Method Not Allowed');
  }

  let decodedPath = '';
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch (_) {
    res.statusCode = 400;
    return res.end('Bad Request');
  }
  if (decodedPath.includes('\0')) {
    res.statusCode = 400;
    return res.end('Bad Request');
  }

  let relPath = decodedPath.replace(/^\/+/, '');
  if (!relPath) {
    if (host.startsWith('explorer.')) relPath = 'explorer.html';
    else if (host.startsWith('admin.')) relPath = 'admin.html';
    else relPath = 'index.html';
  }

  const resolvedRoot = path.resolve(ROOT_DIR);
  let filePath = path.resolve(resolvedRoot, relPath);
  if (filePath !== resolvedRoot && !filePath.startsWith(resolvedRoot + path.sep)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  const relFromRoot = path.relative(resolvedRoot, filePath);
  if (isBlockedStaticPath(relFromRoot)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  } else if (!fs.existsSync(filePath) && !path.extname(filePath)) {
    const htmlCandidate = filePath + '.html';
    if (fs.existsSync(htmlCandidate)) filePath = htmlCandidate;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.statusCode = 404;
    return res.end('Not Found');
  }

  let ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') {
    res.setHeader('Vary', 'Accept');
    const acceptHdr = String(req.headers.accept || '').toLowerCase();
    if (acceptHdr.includes('text/markdown')) {
      const mdCandidate = filePath.replace(/\.html$/i, '.md');
      if (fs.existsSync(mdCandidate) && fs.statSync(mdCandidate).isFile()) {
        filePath = mdCandidate;
        ext = '.md';
      }
    }
  }

  res.setHeader('Content-Type', getContentType(filePath));
  if (ext === '.html' || ext === '.md' || ext === '.xml' || ext === '.txt' || filePath.endsWith('api-catalog')) {
    res.setHeader('Cache-Control', 'no-cache');
  } else if (ext === '.js' || ext === '.css' || ext === '.png' || ext === '.webp' || ext === '.mp3' || ext === '.ogg' || ext === '.wav' || ext === '.svg') {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
  }

  const stat = fs.statSync(filePath);
  res.setHeader('Accept-Ranges', 'bytes');
  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (!Number.isNaN(start) && start >= 0 && end < stat.size && start <= end) {
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', end - start + 1);
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }
  }
  res.setHeader('Content-Length', stat.size);
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Quanthreum Web & Bootnode server listening on 127.0.0.1:${PORT}`);
});
