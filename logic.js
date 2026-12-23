(function () {
  const root = document.documentElement;
  const buttons = Array.from(document.querySelectorAll('.theme-btn'));

  // Themes are defined in CSS. We only allow themes present in the UI.
  const allowedThemes = new Set(
    buttons.map((b) => (b.dataset.theme || '').trim()).filter(Boolean)
  );
  allowedThemes.add('blue');

  let currentTheme = 'blue';
  let activeOverlay = null;
  let unlockBodyBackground = null;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function normalizeTheme(theme) {
    const t = (theme || 'blue').trim();
    return allowedThemes.has(t) ? t : 'blue';
  }

  function updateButtons(activeTheme) {
    buttons.forEach((btn) => {
      const isActive = (btn.dataset.theme || 'blue') === activeTheme;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  function applyTheme(theme) {
    let t = normalizeTheme(theme);
    if (!t || t === 'blue') {
      root.removeAttribute('data-theme');
      t = 'blue';
    } else {
      root.setAttribute('data-theme', t);
    }

    currentTheme = t;
    updateButtons(t);

    try {
      localStorage.setItem('kiyana-theme', t);
    } catch (e) {}
  }

  function cleanupActiveTransition() {
    if (activeOverlay && activeOverlay.isConnected) activeOverlay.remove();
    activeOverlay = null;

    if (typeof unlockBodyBackground === 'function') unlockBodyBackground();
    unlockBodyBackground = null;
  }

  // Lock the *current* background onto the body inline so changing theme tokens
  // does not instantly change the visible background (prevents the "two-step" lag).
  function lockCurrentBodyBackground() {
    const body = document.body;
    const cs = getComputedStyle(body);
    const prev = {
      background: body.style.background,
      backgroundImage: body.style.backgroundImage,
      backgroundColor: body.style.backgroundColor,
    };

    // Freeze the computed background (keeps old theme visible).
    body.style.backgroundImage = cs.backgroundImage;
    body.style.backgroundColor = cs.backgroundColor;

    return function unlock() {
      body.style.background = prev.background;
      body.style.backgroundImage = prev.backgroundImage;
      body.style.backgroundColor = prev.backgroundColor;
    };
  }

  function revealToTheme(theme) {
    const target = normalizeTheme(theme);
    if (target === currentTheme) return;

    if (prefersReducedMotion) {
      cleanupActiveTransition();
      applyTheme(target);
      return;
    }

    cleanupActiveTransition();

    // 1) Freeze current background
    unlockBodyBackground = lockCurrentBodyBackground();

    // 2) Create the reveal overlay. data-theme gives it the target theme's colors.
    const overlay = document.createElement('div');
    overlay.className = 'theme-reveal';
    overlay.setAttribute('data-theme', target);
    document.body.appendChild(overlay);
    activeOverlay = overlay;

    // 3) Animate + apply theme in the same frame so nothing "lags" behind.
    // This avoids a single-frame mismatch where text changes before the reveal starts.
    requestAnimationFrame(() => {
      if (overlay !== activeOverlay) return; // a newer click took over
      overlay.getBoundingClientRect(); // commit the start state so the transition runs
      applyTheme(target);
      overlay.classList.add('is-on');
    });

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (overlay !== activeOverlay) return; // a newer click took over

      // 4) Unfreeze background so the new theme background shows underneath.
      if (typeof unlockBodyBackground === 'function') unlockBodyBackground();
      unlockBodyBackground = null;

      // Remove overlay next frame to avoid any flicker.
      requestAnimationFrame(() => {
        overlay.remove();
        if (overlay === activeOverlay) activeOverlay = null;
      });
    };

    overlay.addEventListener('transitionend', finish, { once: true });

    // Fallback cleanup (transitionend can be skipped in rare cases)
    window.setTimeout(finish, 1100);
  }

  // Restore theme (no reveal on first load)
  let saved = 'blue';
  try {
    saved = localStorage.getItem('kiyana-theme') || 'blue';
  } catch (e) {}
  saved = normalizeTheme(saved);
  applyTheme(saved);

  // Bind clicks
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => revealToTheme(btn.dataset.theme || 'blue'));
  });
})();
