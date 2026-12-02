/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Palette estratta fedelmente da COLORS.jpg (LinkedIn Queens)
        queens: {
          canvas: '#F9FAFC',
          surface: '#FFFFFF',
          border: '#E5E9F2',
          ink: '#1E2433',
          muted: '#556078',
          sky: '#9CBCF8',
          skySoft: '#EDF3FE',
          skyDeep: '#2C5BB5',
          sage: '#BCDCA4',
          sageSoft: '#F1F8EC',
          sageDeep: '#3F6E2E',
          lemon: '#E8F094',
          lemonSoft: '#FAFCEB',
          lemonDeep: '#6D7315',
          peach: '#F4CC98',
          peachSoft: '#FDF5EB',
          peachDeep: '#965A16',
          lavender: '#B4A4DC',
          lavenderSoft: '#F3F0FA',
          lavenderDeep: '#594291',
          rose: '#D4A0BC',
          roseSoft: '#F9F0F5',
          roseDeep: '#843F65',
          coral: '#EC8064',
          coralSoft: '#FDF0EC',
          coralDeep: '#A63C21',
          stone: '#B8B0A0',
          stoneSoft: '#F5F3EF',
          graySoft: '#DCDCDC',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 3px rgba(30, 36, 51, 0.05), 0 4px 14px rgba(30, 36, 51, 0.04)',
        soft: '0 8px 28px rgba(30, 36, 51, 0.08)',
      },
    },
  },
  plugins: [],
};
