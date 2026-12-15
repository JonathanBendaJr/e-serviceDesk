/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#e8eaf6', 100: '#c5cae9', 200: '#9fa8da', 300: '#7986cb',
          400: '#5c6bc0', 500: '#1a237e', 600: '#172070', 700: '#141c62',
          800: '#111754', 900: '#0d1246',
        },
        // Theme-aware colours — driven by CSS variables set by ThemeContext
        lra: {
          navy:   'rgb(var(--t-primary)   / <alpha-value>)',
          light:  'rgb(var(--t-primary-l) / <alpha-value>)',
          accent: 'rgb(var(--t-accent)    / <alpha-value>)',
          bg:     'rgb(var(--t-bg)        / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
}
