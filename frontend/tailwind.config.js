/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: '#040406',
        surface: {
          DEFAULT: '#0a0a0f',
          elevated: '#121218',
          border: '#1f1f28'
        },
        brand: {
          red: '#ff1f3d',
          'red-hover': '#e01431',
          'red-dark': '#8a0a19',
          'red-glow': 'rgba(255, 31, 61, 0.25)',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'brand-glow': '0 0 25px -3px rgba(255, 31, 61, 0.45)',
        'brand-glow-lg': '0 0 45px -5px rgba(255, 31, 61, 0.55)',
        'card-dark': '0 8px 32px 0 rgba(0, 0, 0, 0.7)',
      },
      backgroundImage: {
        'red-gradient': 'linear-gradient(135deg, #ff1f3d 0%, #b91c1c 100%)',
        'radial-glow': 'radial-gradient(circle at 50% 30%, rgba(255, 31, 61, 0.15) 0%, transparent 70%)',
      }
    },
  },
  plugins: [],
}
