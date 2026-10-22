/**
 * PWA install prompt + dynamic manifest (jQuery events).
 * Boot once from ERP.initPwa() after branding is known.
 */
(function ($) {
  'use strict';

  const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

  const Pwa = {
    erp: null,
    prompt: null,
    booted: false,

    boot(erp) {
      this.erp = erp;
      this.ensureMeta();
      this.registerWorker();
      if (!this.booted) {
        this.booted = true;
        window.addEventListener('beforeinstallprompt', (e) => {
          e.preventDefault();
          this.prompt = e;
          erp._pwaPrompt = e;
          this.syncBar(true);
        });
        window.addEventListener('appinstalled', () => {
          this.prompt = null;
          erp._pwaPrompt = null;
          this.hide();
          localStorage.setItem('erp_pwa_installed', '1');
          UI.toast('App installed — open from your home screen or apps list', 'success');
        });
        $(document).on('click', '#pwaInstallBtn', (e) => {
          e.preventDefault();
          this.onInstallClick();
        });
        $(document).on('click', '#pwaInstallDismiss', (e) => {
          e.preventDefault();
          localStorage.setItem('erp_pwa_dismiss', String(Date.now()));
          this.hide();
        });
        $(document).on('click', '#pwaProfileInstallBtn', (e) => {
          e.preventDefault();
          this.onInstallClick();
        });
      }
      this.refreshManifest();
      setTimeout(() => this.syncBar(false), 800);
    },

    baseHref() {
      const base = document.querySelector('base')?.href;
      if (base) return base.replace(/\/?$/, '/');
      return new URL('./', location.href).href;
    },

    asset(path) {
      return new URL(path.replace(/^\.\//, ''), this.baseHref()).href;
    },

    ensureMeta() {
      const set = (name, content) => {
        let el = document.querySelector(`meta[name="${name}"]`);
        if (!el) {
          el = document.createElement('meta');
          el.name = name;
          document.head.appendChild(el);
        }
        el.content = content;
      };
      set('theme-color', '#2563eb');
      set('mobile-web-app-capable', 'yes');
      set('apple-mobile-web-app-capable', 'yes');
      set('apple-mobile-web-app-status-bar-style', 'black-translucent');
    },

    iconList() {
      const erp = this.erp;
      const brand = erp.assetUrl('icon') || erp.assetUrl('favicon');
      if (brand) {
        return [
          { src: brand, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: brand, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ];
      }
      const svg = this.asset('assets/pwa/app-icon.svg');
      return [
        { src: svg, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        { src: svg, sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
      ];
    },

    refreshManifest() {
      const erp = this.erp;
      const manifest = {
        name: erp.brandName(),
        short_name: String(erp.brandShort() || erp.brandName()).slice(0, 32),
        description: 'Ku fur app-ka sida mobile / desktop app (PWA)',
        start_url: './index.html#/dashboard',
        scope: './',
        display: 'standalone',
        theme_color: '#2563eb',
        background_color: '#0f172a',
        icons: this.iconList(),
      };
      const blob = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
      let link = document.getElementById('appManifest');
      if (!link) {
        link = document.createElement('link');
        link.id = 'appManifest';
        link.rel = 'manifest';
        document.head.appendChild(link);
      }
      if (link._blobUrl) URL.revokeObjectURL(link._blobUrl);
      link._blobUrl = URL.createObjectURL(blob);
      link.href = link._blobUrl;
      const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (appleTitle) appleTitle.content = manifest.short_name;
    },

    registerWorker() {
      if (!('serviceWorker' in navigator)) return;
      const url = this.asset('sw.js?v=5');
      navigator.serviceWorker.register(url, { scope: this.baseHref() }).catch(() => {});
    },

    isStandalone() {
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    },

    dismissedRecently() {
      const raw = localStorage.getItem('erp_pwa_dismiss');
      if (!raw) return false;
      const t = parseInt(raw, 10);
      if (Number.isNaN(t)) return raw === '1';
      return Date.now() - t < DISMISS_MS;
    },

    barHtml() {
      return `<div id="pwaInstallBar" class="pwa-install-bar d-none" role="region" aria-label="Install app">
        <div class="pwa-install-inner">
          <span class="pwa-install-ico" aria-hidden="true"><i class="bi bi-phone"></i></span>
          <div class="pwa-install-copy">
            <strong data-pwa-title>Install app</strong>
            <span class="pwa-install-sub" data-pwa-sub>Ku dar Chrome shortcut — fur app-ka sida app mobile ah (PWA).</span>
          </div>
          <div class="pwa-install-actions">
            <button type="button" class="btn btn-sm btn-primary" id="pwaInstallBtn">Install app</button>
            <button type="button" class="btn btn-sm btn-link" id="pwaInstallDismiss">Not now</button>
          </div>
        </div>
      </div>`;
    },

    ensureBar() {
      if (document.getElementById('pwaInstallBar')) return;
      document.body.insertAdjacentHTML('beforeend', this.barHtml());
    },

    syncBar(fromPrompt) {
      if (this.isStandalone() || localStorage.getItem('erp_pwa_installed') === '1') return;
      if (this.dismissedRecently() && !fromPrompt) return;
      this.ensureBar();
      const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const canPrompt = !!(this.prompt || this.erp._pwaPrompt);
      if (!canPrompt && !ios) {
        if (!fromPrompt) return;
      }
      this.show(ios && !canPrompt ? 'ios' : 'install');
    },

    show(mode) {
      this.ensureBar();
      const bar = document.getElementById('pwaInstallBar');
      if (!bar) return;
      const erp = this.erp;
      const name = erp.brandName();
      bar.querySelector('[data-pwa-title]').textContent = `Install ${name}`;
      bar.querySelector('[data-pwa-sub]').textContent =
        'Ku dar Chrome shortcut — fur app-ka sida app mobile ah (PWA).';
      const btn = bar.querySelector('#pwaInstallBtn');
      if (mode === 'ios') {
        btn?.classList.add('d-none');
        bar.querySelector('[data-pwa-sub]').textContent =
          'Safari: Share → Add to Home Screen. Chrome iOS: Menu → Add to Home Screen.';
      } else {
        btn?.classList.remove('d-none');
        if (btn) btn.textContent = 'Install app';
      }
      bar.classList.remove('d-none');
    },

    hide() {
      document.getElementById('pwaInstallBar')?.classList.add('d-none');
    },

    async onInstallClick() {
      const p = this.prompt || this.erp._pwaPrompt;
      if (p) {
        await p.prompt();
        try {
          await p.userChoice;
        } catch { /* ignore */ }
        this.prompt = null;
        this.erp._pwaPrompt = null;
        this.hide();
        return;
      }
      UI.toast('Browser menu (⋮) → Install app / Add to Home Screen', 'info', { timer: 6500 });
    },

    /** Profile card action — hidden when already installed or standalone. */
    profileInstallButtonHtml() {
      if (this.isStandalone() || localStorage.getItem('erp_pwa_installed') === '1') {
        return '';
      }
      return '<button type="button" class="btn btn-sm btn-outline-primary" id="pwaProfileInstallBtn"><i class="bi bi-download me-1"></i>Install app</button>';
    },
  };

  window.ERP = window.ERP || {};
  ERP.Pwa = Pwa;
})(jQuery);
