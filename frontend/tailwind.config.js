/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ground: '#090a0c',
        bench: '#111317',
        stage: '#171a20',
        paper: '#f2f0eb',
        ash: '#a3a199',   // ~7.6:1 contrast on #090a0c & #111317
        quiet: '#8b8981', // ~5.6:1 contrast on #090a0c & #111317 (WCAG AA >= 4.5:1)
        amber: {
          signal: '#e8a838',
          warm: '#f3c163',
        },
      },
    },
  },
  plugins: [],
};
