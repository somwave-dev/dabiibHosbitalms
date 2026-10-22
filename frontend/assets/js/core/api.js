const AppAPI = (() => {
  function detectAppRoot() {
    const p = window.location.pathname.replace(/\\/g, '/');
    const frontendIdx = p.indexOf('/frontend');
    if (frontendIdx >= 0) return p.slice(0, frontendIdx);
    let base = p.replace(/\/index\.(php|html)$/i, '');
    if (base.length > 1 && base.endsWith('/')) base = base.slice(0, -1);
    if (base === '/' || base === '') return '';
    return base;
  }

  const root = detectAppRoot();
  const BASE = (root || '') + '/api/v1';
  const FALLBACK = (root || '') + '/api/index.php';

  let csrf = sessionStorage.getItem('csrf') || '';

  function setCsrf(token) {
    csrf = token || '';
    if (csrf) sessionStorage.setItem('csrf', csrf);
  }

  function looksHtml(text) {
    return /^\s*</.test(text) || /<html[\s>]/i.test(text);
  }

  function isAuthProbe(path) {
    return /\/auth\/(login|forgot|reset|verify|me|logout)$/.test(path);
  }

  async function request(method, path, body, extra = {}) {
    const opts = {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    };
    if (csrf && method !== 'GET') opts.headers['X-CSRF-Token'] = csrf;
    if (body instanceof FormData) {
      opts.body = body;
    } else if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }

    let url = BASE + path;
    let res = await fetch(url, opts);
    let text = await res.text();

    if (!extra.skipFallback && looksHtml(text) && res.status >= 400) {
      const retryOpts = {
        ...opts,
        headers: { ...opts.headers, 'X-Original-Path': '/api/v1' + path },
      };
      url = FALLBACK;
      res = await fetch(url, retryOpts);
      text = await res.text();
    }

    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = {
        success: false,
        message: looksHtml(text)
          ? `API not found (${res.status}). Check .htaccess RewriteBase and URL ${BASE + path}`
          : (text || 'Invalid response'),
      };
    }
    if (!json.success) {
      const safeBody = /\/auth\/(login|forgot|reset|verify)/.test(path) ? '[redacted]' : body;
      console.warn('[ERP API] failed', {
        method,
        url,
        status: res.status,
        request: safeBody,
        response: json,
      });
    }
    if (res.status === 401 && !extra.skipAuth && !isAuthProbe(path)) {
      if (window.ERP && typeof ERP.forceLogin === 'function') {
        ERP.forceLogin();
      } else {
        sessionStorage.removeItem('erp_session');
        sessionStorage.removeItem('csrf');
        history.replaceState(null, '', location.pathname + location.search + '#/login');
        location.reload();
      }
      throw Object.assign(new Error(json.message || 'Unauthorized'), { status: 401, payload: json });
    }
    if (!json.success) {
      throw Object.assign(new Error(json.message || 'Request failed'), { status: res.status, payload: json });
    }
    if (method !== 'GET' && window.Realtime) {
      Realtime.quiet(3500);
    }
    return json;
  }

  return {
    root,
    base: BASE,
    setCsrf,
    get: (p, extra) => request('GET', p, undefined, extra),
    post: (p, b, extra) => request('POST', p, b, extra),
    put: (p, b, extra) => request('PUT', p, b, extra),
    del: (p, extra) => request('DELETE', p, undefined, extra),
    upload: (p, fd, extra) => request('POST', p, fd, extra),
  };
})();
