// Copiado de tixora.es (tailwind.config.ts).
const path = require('node:path');
module.exports = {
  content: [path.join(__dirname, 'index.html'), path.join(__dirname, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-figtree)', '-apple-system', 'system-ui', 'sans-serif'],
        wordmark: ['Century Gothic', 'URW Gothic', 'var(--font-wordmark)', 'sans-serif'],
      },
      colors: {
        bg: 'var(--bg)', text: 'var(--text)', accent: 'var(--accent)', 'accent-text': 'var(--accent-text)',
        rule: 'var(--rule)', 'on-accent': 'var(--on-accent)',
      },
      borderRadius: { pill: 'var(--r-pill)' },
    },
  },
};
