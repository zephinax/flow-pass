/**
 * FlowPass — Support the Developer Section Renderer & Interactions
 *
 * Reads configuration from `window.FLOWPASS_SUPPORT_CONFIG` (support-config.js)
 * and renders a responsive, accessible, zero-dependency support experience.
 */
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const ICON_PATHS = {
    coffee: [
      { tag: 'path', d: 'M17 8h1a4 4 0 1 1 0 8h-1' },
      { tag: 'path', d: 'M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z' },
      { tag: 'line', x1: '6', y1: '2', x2: '6', y2: '4' },
      { tag: 'line', x1: '10', y1: '2', x2: '10', y2: '4' },
      { tag: 'line', x1: '14', y1: '2', x2: '14', y2: '4' }
    ],
    heart: [
      {
        tag: 'path',
        d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'
      }
    ],
    gift: [
      { tag: 'rect', x: '3', y: '8', width: '18', height: '4', rx: '1' },
      { tag: 'path', d: 'M12 8v13' },
      { tag: 'path', d: 'M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7' },
      {
        tag: 'path',
        d: 'M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5'
      }
    ],
    wallet: [
      {
        tag: 'path',
        d: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1'
      },
      { tag: 'path', d: 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4' }
    ],
    copy: [
      { tag: 'rect', x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' },
      { tag: 'path', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }
    ],
    check: [{ tag: 'polyline', points: '20 6 9 17 4 12' }],
    star: [
      {
        tag: 'polygon',
        points:
          '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2'
      }
    ],
    share: [
      { tag: 'circle', cx: '18', cy: '5', r: '3' },
      { tag: 'circle', cx: '6', cy: '12', r: '3' },
      { tag: 'circle', cx: '18', cy: '19', r: '3' },
      { tag: 'line', x1: '8.59', y1: '13.51', x2: '15.42', y2: '17.49' },
      { tag: 'line', x1: '15.41', y1: '6.51', x2: '8.59', y2: '10.49' }
    ],
    megaphone: [
      { tag: 'path', d: 'm3 11 18-5v12L3 14v-3z' },
      { tag: 'path', d: 'M11.6 16.8a3 3 0 1 1-5.8-1.6' }
    ],
    code: [
      { tag: 'polyline', points: '16 18 22 12 16 6' },
      { tag: 'polyline', points: '8 6 2 12 8 18' }
    ],
    message: [
      {
        tag: 'path',
        d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'
      }
    ],
    external: [
      { tag: 'path', d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' },
      { tag: 'polyline', points: '15 3 21 3 21 9' },
      { tag: 'line', x1: '10', y1: '14', x2: '21', y2: '3' }
    ],
    sparkles: [
      {
        tag: 'path',
        d: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z'
      }
    ]
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function createIcon(name, size) {
    const px = size || 18;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(px));
    svg.setAttribute('height', String(px));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const shapes = ICON_PATHS[name] || ICON_PATHS.heart;
    shapes.forEach(function (spec) {
      const shape = document.createElementNS(SVG_NS, spec.tag);
      Object.keys(spec).forEach(function (key) {
        if (key !== 'tag') {
          shape.setAttribute(key, spec[key]);
        }
      });
      svg.appendChild(shape);
    });

    return svg;
  }

  function isPlaceholderValue(value) {
    if (!value || typeof value !== 'string') return true;
    return value.indexOf('YOUR_') !== -1;
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fall through to legacy fallback
      }
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch (_) {
      return false;
    }
  }

  let toastTimer = null;
  function showToast(toastEl, message) {
    if (!toastEl) return;
    toastEl.textContent = '';
    toastEl.appendChild(createIcon('check', 15));
    const span = el('span', null, message);
    toastEl.appendChild(span);
    toastEl.classList.add('is-visible');

    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2600);
  }

  function createExternalAnchor(url, className, labelText, iconName) {
    const anchor = el('a', className);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    if (iconName) {
      anchor.appendChild(createIcon(iconName, 16));
    }
    anchor.appendChild(el('span', null, labelText));
    anchor.appendChild(createIcon('external', 14));
    return anchor;
  }

  function buildHeader(headerCfg) {
    const header = el('div', 'section-header');
    header.appendChild(el('div', 'section-tag', headerCfg.tag));
    header.appendChild(el('h2', 'section-title', headerCfg.title));
    header.appendChild(el('p', 'section-subtitle', headerCfg.subtitle));

    if (headerCfg.gratitudeNote) {
      const note = el('div', 'support-gratitude');
      note.appendChild(createIcon('sparkles', 16));
      note.appendChild(el('span', null, headerCfg.gratitudeNote));
      header.appendChild(note);
    }

    return header;
  }

  function buildBuyMeACoffeeCard(bmc) {
    const card = el('article', 'support-card support-card--featured');

    const top = el('div', 'support-card-top');
    const iconBox = el('div', 'support-icon-box support-icon-box--amber');
    iconBox.appendChild(createIcon('coffee', 22));
    top.appendChild(iconBox);

    if (bmc.badge) {
      top.appendChild(el('span', 'support-badge support-badge--amber', bmc.badge));
    }
    card.appendChild(top);

    card.appendChild(el('h3', 'support-card-title', bmc.title));
    card.appendChild(el('p', 'support-card-desc', bmc.description));

    const footer = el('div', 'support-card-footer');
    const cta = createExternalAnchor(
      bmc.url,
      'btn btn-bmc support-cta',
      bmc.buttonText,
      'coffee'
    );
    footer.appendChild(cta);

    if (bmc.note) {
      footer.appendChild(el('p', 'support-card-note', bmc.note));
    }
    if (isPlaceholderValue(bmc.url)) {
      footer.appendChild(
        el('span', 'support-placeholder-hint', 'Configurable in support-config.js')
      );
    }

    card.appendChild(footer);
    return card;
  }

  function buildOtherFinancialCard(method) {
    const card = el('article', 'support-card');

    const top = el('div', 'support-card-top');
    const iconBox = el('div', 'support-icon-box support-icon-box--cyan');
    iconBox.appendChild(createIcon(method.icon || 'heart', 20));
    top.appendChild(iconBox);

    if (method.badge) {
      top.appendChild(el('span', 'support-badge', method.badge));
    }
    card.appendChild(top);

    card.appendChild(el('h3', 'support-card-title', method.title));
    card.appendChild(el('p', 'support-card-desc', method.description));

    const footer = el('div', 'support-card-footer');
    footer.appendChild(
      createExternalAnchor(
        method.url,
        'btn btn-secondary btn-sm support-cta',
        method.buttonText,
        method.icon || 'heart'
      )
    );
    if (isPlaceholderValue(method.url)) {
      footer.appendChild(
        el('span', 'support-placeholder-hint', 'Configurable in support-config.js')
      );
    }
    card.appendChild(footer);

    return card;
  }

  function buildCryptoCard(cryptoCfg, toastEl) {
    const currencies = (cryptoCfg.currencies || []).filter(function (c) {
      return c && c.enabled !== false;
    });
    if (!currencies.length) return null;

    const card = el('article', 'support-card support-card--crypto');

    const top = el('div', 'support-card-top');
    const titleGroup = el('div', 'crypto-title-group');
    const iconBox = el('div', 'support-icon-box support-icon-box--mint');
    iconBox.appendChild(createIcon('wallet', 20));
    titleGroup.appendChild(iconBox);

    const headingText = el('div');
    headingText.appendChild(el('h3', 'support-card-title', cryptoCfg.title));
    headingText.appendChild(el('p', 'support-card-desc', cryptoCfg.description));
    titleGroup.appendChild(headingText);
    top.appendChild(titleGroup);

    if (cryptoCfg.badge) {
      top.appendChild(el('span', 'support-badge support-badge--mint', cryptoCfg.badge));
    }
    card.appendChild(top);

    // Currency / Network selector tabs
    const tabs = el('div', 'crypto-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Supported cryptocurrencies');

    // Active wallet display box
    const walletBox = el('div', 'crypto-wallet-box');
    const walletMeta = el('div', 'crypto-wallet-meta');
    const networkPill = el('span', 'crypto-network-pill');
    const currencyLabel = el('span', 'crypto-currency-label');
    walletMeta.appendChild(currencyLabel);
    walletMeta.appendChild(networkPill);

    const addressRow = el('div', 'crypto-address-row');
    const addressCode = el('code', 'crypto-address-text');
    const copyBtn = el('button', 'crypto-copy-btn');
    copyBtn.type = 'button';
    copyBtn.setAttribute('aria-label', 'Copy wallet address');

    addressRow.appendChild(addressCode);
    addressRow.appendChild(copyBtn);

    const placeholderHint = el(
      'span',
      'support-placeholder-hint',
      'Placeholder address — update in support-config.js'
    );

    walletBox.appendChild(walletMeta);
    walletBox.appendChild(addressRow);
    walletBox.appendChild(placeholderHint);

    let activeCurrency = currencies[0];
    let copyResetTimer = null;

    function renderCopyButton(copied) {
      copyBtn.textContent = '';
      copyBtn.appendChild(createIcon(copied ? 'check' : 'copy', 15));
      copyBtn.appendChild(el('span', null, copied ? 'Copied!' : 'Copy'));
      copyBtn.classList.toggle('is-copied', Boolean(copied));
    }

    function selectCurrency(currency, tabButtons) {
      activeCurrency = currency;
      tabButtons.forEach(function (btn, idx) {
        const isActive = currencies[idx].id === currency.id;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
      });

      currencyLabel.textContent = currency.name + ' (' + currency.symbol + ')';
      networkPill.textContent = currency.network;
      addressCode.textContent = currency.address;
      placeholderHint.hidden = !isPlaceholderValue(currency.address);

      walletBox.classList.remove('is-switching');
      void walletBox.offsetWidth;
      walletBox.classList.add('is-switching');
      renderCopyButton(false);
    }

    const tabButtons = currencies.map(function (currency) {
      const btn = el('button', 'crypto-tab');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.dataset.accent = currency.accent || 'cyan';

      btn.appendChild(el('span', 'crypto-tab-symbol', currency.symbol));
      btn.appendChild(el('span', 'crypto-tab-network', currency.network));
      tabs.appendChild(btn);
      return btn;
    });

    tabButtons.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        selectCurrency(currencies[idx], tabButtons);
      });
    });

    copyBtn.addEventListener('click', async function () {
      const ok = await copyToClipboard(activeCurrency.address);
      if (ok) {
        renderCopyButton(true);
        showToast(
          toastEl,
          activeCurrency.symbol + ' (' + activeCurrency.network + ') address copied'
        );
        if (copyResetTimer) clearTimeout(copyResetTimer);
        copyResetTimer = setTimeout(function () {
          renderCopyButton(false);
        }, 2000);
      }
    });

    selectCurrency(currencies[0], tabButtons);

    card.appendChild(tabs);
    card.appendChild(walletBox);
    return card;
  }

  function buildCommunitySection(communityCfg, toastEl) {
    const items = (communityCfg.items || []).filter(function (item) {
      return item && item.enabled !== false;
    });
    if (!items.length) return null;

    const wrap = el('div', 'support-community');
    const heading = el('div', 'support-community-header');
    heading.appendChild(el('h3', 'support-community-title', communityCfg.title));
    if (communityCfg.subtitle) {
      heading.appendChild(el('p', 'support-community-subtitle', communityCfg.subtitle));
    }
    wrap.appendChild(heading);

    const grid = el('div', 'community-grid');

    items.forEach(function (item) {
      const card = el('article', 'community-card');

      const iconWrap = el('div', 'community-icon');
      iconWrap.appendChild(createIcon(item.icon || 'star', 18));
      card.appendChild(iconWrap);

      const body = el('div', 'community-body');
      body.appendChild(el('h4', 'community-title', item.title));
      body.appendChild(el('p', 'community-desc', item.description));

      const actions = el('div', 'community-actions');

      if (item.type === 'share') {
        const shareBtn = el('button', 'community-link-btn');
        shareBtn.type = 'button';
        shareBtn.appendChild(createIcon('share', 14));
        shareBtn.appendChild(el('span', null, item.buttonText || 'Share'));

        shareBtn.addEventListener('click', async function () {
          if (navigator.share) {
            try {
              await navigator.share({
                title: item.shareTitle || document.title,
                text: item.shareText || '',
                url: item.url
              });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }
          const payload = (item.shareText ? item.shareText + ' ' : '') + item.url;
          const ok = await copyToClipboard(payload);
          if (ok) {
            showToast(toastEl, 'Project link copied — ready to share!');
          }
        });

        actions.appendChild(shareBtn);
      } else if (item.type === 'social' && Array.isArray(item.links)) {
        item.links.forEach(function (linkSpec) {
          const linkBtn = el('a', 'community-link-btn');
          linkBtn.href = linkSpec.url;
          linkBtn.target = '_blank';
          linkBtn.rel = 'noopener noreferrer';
          linkBtn.appendChild(el('span', null, linkSpec.label));
          linkBtn.appendChild(createIcon('external', 13));
          actions.appendChild(linkBtn);
        });
      } else if (item.url) {
        const linkBtn = el('a', 'community-link-btn');
        linkBtn.href = item.url;
        linkBtn.target = '_blank';
        linkBtn.rel = 'noopener noreferrer';
        linkBtn.appendChild(el('span', null, item.buttonText || 'Open'));
        linkBtn.appendChild(createIcon('external', 13));
        actions.appendChild(linkBtn);
      }

      body.appendChild(actions);
      card.appendChild(body);
      grid.appendChild(card);
    });

    wrap.appendChild(grid);
    return wrap;
  }

  function initSupportSection() {
    const root = document.getElementById('support-root');
    const section = document.getElementById('support');
    const cfg = window.FLOWPASS_SUPPORT_CONFIG;

    if (!root || !section || !cfg || cfg.enabled === false) {
      if (section) section.hidden = true;
      return;
    }

    const toastEl = el('div', 'support-toast');
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');

    root.textContent = '';
    root.appendChild(buildHeader(cfg.header || {}));

    // Financial & Crypto Grid
    const financialGrid = el('div', 'support-grid');
    let hasFinancialCards = false;

    const bmc = cfg.financial && cfg.financial.buyMeACoffee;
    if (bmc && bmc.enabled !== false) {
      financialGrid.appendChild(buildBuyMeACoffeeCard(bmc));
      hasFinancialCards = true;
    }

    const otherMethods =
      (cfg.financial && Array.isArray(cfg.financial.otherMethods)
        ? cfg.financial.otherMethods
        : []
      ).filter(function (m) {
        return m && m.enabled !== false;
      });

    otherMethods.forEach(function (method) {
      financialGrid.appendChild(buildOtherFinancialCard(method));
      hasFinancialCards = true;
    });

    if (hasFinancialCards) {
      root.appendChild(financialGrid);
    }

    // Crypto Donations Card
    if (cfg.crypto && cfg.crypto.enabled !== false) {
      const cryptoCard = buildCryptoCard(cfg.crypto, toastEl);
      if (cryptoCard) {
        root.appendChild(cryptoCard);
      }
    }

    // Other Ways to Support (Community)
    if (cfg.community && cfg.community.enabled !== false) {
      const communityEl = buildCommunitySection(cfg.community, toastEl);
      if (communityEl) {
        root.appendChild(communityEl);
      }
    }

    root.appendChild(toastEl);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSupportSection);
  } else {
    initSupportSection();
  }
})();
