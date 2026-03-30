/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#0F0F0F',
        secondary: '#1A1A1A',
        accent: '#FF6B6B',
        'accent-secondary': '#4ECDC4',
        'text-primary': '#FFFFFF',
        'text-secondary': '#A0A0A0',
        border: '#2A2A2A',
      },
      fontFamily: {
        outfit: ['Outfit', 'sans-serif'],
        dm: ['DM Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
