import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {
  HttpError,
  isAllowedHost,
  isAllowedOrigin,
  sendJson,
  setSecurityHeaders
} from './middleware/security';
import { handleApiRequest, type AppContext } from './routes/api';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStaticFile(
  res: http.ServerResponse,
  staticDir: string,
  pathname: string
): boolean {
  if (!fs.existsSync(staticDir)) {
    return false;
  }

  const requested = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(staticDir, '.' + requested);
  const rootResolved = path.resolve(staticDir);

  if (!resolved.startsWith(rootResolved + path.sep) && resolved !== rootResolved) {
    return false;
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for client routes
    if (!path.extname(pathname)) {
      filePath = path.join(rootResolved, 'index.html');
    } else {
      return false;
    }
  }

  if (!fs.existsSync(filePath)) {
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length
  });
  res.end(data);
  return true;
}

export function createAppServer(options: {
  ctx: AppContext;
  staticDir: string;
  getBoundPort: () => number;
}): http.Server {
  const { ctx, staticDir, getBoundPort } = options;

  return http.createServer(async (req, res) => {
    setSecurityHeaders(res);

    try {
      const boundPort = getBoundPort();
      if (!isAllowedHost(req.headers.host, boundPort)) {
        sendJson(res, 403, { error: 'Forbidden host header' });
        return;
      }

      const method = (req.method || 'GET').toUpperCase();
      const isStateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(method);
      if (isStateChanging && !isAllowedOrigin(req.headers.origin, boundPort, false)) {
        sendJson(res, 403, { error: 'Forbidden origin' });
        return;
      }
      if (!isStateChanging && req.headers.origin && !isAllowedOrigin(req.headers.origin, boundPort, false)) {
        sendJson(res, 403, { error: 'Forbidden origin' });
        return;
      }

      if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      const url = new URL(req.url || '/', `http://127.0.0.1:${boundPort}`);

      if (url.pathname.startsWith('/api/')) {
        await handleApiRequest(ctx, req, res, url);
        return;
      }

      if (method === 'GET' || method === 'HEAD') {
        if (url.pathname === '/favicon.ico') {
          res.writeHead(204);
          res.end();
          return;
        }
        if (serveStaticFile(res, staticDir, url.pathname)) {
          return;
        }
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.statusCode, { error: err.message });
        return;
      }
      console.error('[ARVIKA] Unhandled request error:', err instanceof Error ? err.message : 'Unknown error');
      sendJson(res, 500, { error: 'Internal server error' });
    }
  });
}
