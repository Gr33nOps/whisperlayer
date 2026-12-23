/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Sofia Sans Extra Condensed Variable"', '"Arial Narrow"', 'sans-serif'],
        sans: ['"Sofia Sans Variable"', 'system-ui', 'sans-serif'],
        mono: ['"Sometype Mono Variable"', 'ui-monospace', 'Menlo', 'monospace'],
      },
      colors: {
        room: { DEFAULT: '#3a0c09', deep: '#260705', lit: '#5a1710' },
        blush: '#e6bfb4',
        paper: { DEFAULT: '#e6e7e4', white: '#f8f8f6', edge: '#c3c4bf' },
        ink: { DEFAULT: '#17100e', soft: '#57504c' },
        film: '#0f0908',
        signal: '#f7b02e',
        stop: '#a31d0e',
        fixed: '#0b6141',
      },
    },
  },
  plugins: [],
};
