/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sangray: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#1B5E3B', // Hijau Sangray Utama (ADR-005)
          900: '#14462c',
          950: '#0a2618',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        '2xs': '0 1px rgb(0 0 0 / 0.05)',
        xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
      },
      backdropBlur: {
        '2xs': '2px',
        xs: '4px',
      },
      spacing: {
        '4.5': '1.125rem',
        '18': '4.5rem',
      },
      scale: {
        '98': '0.98',
      },
    },
  },
  plugins: [],
};
