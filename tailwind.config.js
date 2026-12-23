export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}'
  ],

  theme: {
    extend: {
      colors: {
        background: '#080D15',
        surface: '#101822',
        panel: '#151F2D',
        accent: '#C4F82A',
        muted: '#8B99AD'
      },

      fontFamily: {
        sans: ['Inter', 'Arial', 'sans-serif']
      }
    }
  },

  plugins: []
};