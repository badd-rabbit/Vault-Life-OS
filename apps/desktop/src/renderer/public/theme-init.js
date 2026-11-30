/* global window, document, localStorage */
(function () {
  try {
    var themeKey = 'vlos.appearance.themeMode';
    var accentKey = 'vlos.appearance.accent';
    var fontKey = 'vlos.appearance.fontSize';

    var mode = localStorage.getItem(themeKey);
    if (mode !== 'light' && mode !== 'dark' && mode !== 'system') mode = 'system';
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var resolved = dark ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;

    var accents = {
      sage: { light: ['#5b6b4f', '#4d5c43', '#ffffff'], dark: ['#8fa17f', '#a3b394', '#181512'] },
      ocean: { light: ['#2f6f95', '#275d7d', '#ffffff'], dark: ['#7ab6d9', '#93c4e1', '#10212b'] },
      clay: { light: ['#8a5a3b', '#744b31', '#ffffff'], dark: ['#d9a889', '#e2baa1', '#201510'] },
      slate: { light: ['#4f5d6b', '#424e5a', '#ffffff'], dark: ['#a7b4c2', '#bac5d0', '#171d22'] }
    };
    var accent = localStorage.getItem(accentKey);
    if (!accents[accent]) accent = 'sage';
    var accentTokens = accents[accent][resolved];
    document.documentElement.style.setProperty('--accent-primary', accentTokens[0]);
    document.documentElement.style.setProperty('--accent-primary-hover', accentTokens[1]);
    document.documentElement.style.setProperty('--accent-primary-contrast', accentTokens[2]);

    var fontSizes = { sm: '15px', md: '16px', lg: '18px' };
    var fontSize = localStorage.getItem(fontKey);
    if (!fontSizes[fontSize]) fontSize = 'md';
    document.documentElement.style.setProperty('--app-font-size', fontSizes[fontSize]);
    document.documentElement.style.fontSize = fontSizes[fontSize];
  } catch {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.style.colorScheme = 'light';
  }
})();
