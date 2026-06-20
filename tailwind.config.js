/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{svelte,js}'],
  theme: {
    extend: {
      colors: {
        // text-spotify (#1ed760) / bg-spotify-dark (#1db954)
        spotify: { DEFAULT: '#1ed760', dark: '#1db954' },
      },
    },
  },
  plugins: [],
};
