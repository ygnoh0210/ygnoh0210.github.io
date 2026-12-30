(() => {
  const $ = (selector) => document.querySelector(selector);
  const siteHeader = $('.site-header');
  const menuToggle = $('.menu-toggle');
  const mainNavigation = $('#main-navigation');
  const mobileNavigation = window.matchMedia('(max-width: 650px)');
  function setMenuOpen(open, restoreFocus = false) {
    siteHeader.classList.toggle('menu-is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (restoreFocus) menuToggle.focus();
  }
  siteHeader.classList.add('navigation-ready');
  menuToggle.hidden = false;
  menuToggle.addEventListener('click', () => setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true'));
  mainNavigation.addEventListener('click', event => {
    if (event.target.closest('a')) setMenuOpen(false);
  });
  document.addEventListener('click', event => {
    if (!siteHeader.contains(event.target)) setMenuOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      setMenuOpen(false, true);
    }
  });
  siteHeader.addEventListener('focusout', event => {
    if (!siteHeader.contains(event.relatedTarget)) setMenuOpen(false);
  });
  mobileNavigation.addEventListener('change', () => {
    const focusWillHide = mobileNavigation.matches && mainNavigation.contains(document.activeElement);
    setMenuOpen(false, focusWillHide);
    if (!mobileNavigation.matches && document.activeElement === menuToggle) {
      (mainNavigation.querySelector('[aria-current]') || mainNavigation.querySelector('a')).focus();
    }
  });
  const themeButton = $('.theme-toggle');
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeButton.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
    themeButton.title = theme === 'dark' ? 'Light mode' : 'Dark mode';
  }
  try { setTheme(localStorage.getItem('portfolio-v2-theme') === 'dark' ? 'dark' : 'light'); } catch { setTheme('light'); }
  themeButton.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem('portfolio-v2-theme', next); } catch { /* Private mode can block storage. */ }
  });
})();
