/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f0f4ff',
          100: '#e0eaff',
          200: '#c2d4ff',
          300: '#93b4fd',
          400: '#608bfa',
          500: '#3b63f6',
          600: '#2445eb',
          700: '#1c34d8',
          800: '#1d2dae',
          900: '#1e2c89',
          950: '#161d54',
        },
        surface: {
          900: '#0f1117',
          800: '#161b26',
          700: '#1e2535',
          600: '#262f42',
          500: '#2f3a50',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
