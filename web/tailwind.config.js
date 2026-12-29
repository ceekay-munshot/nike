/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Four text sizes only. Nothing on the page is smaller than 12.
    fontSize: { label: ['12px', '16px'], text: ['14px', '20px'], title: ['16px', '22px'], banner: ['24px', '32px'] },
    extend: {
      colors: {
        ink: '#14213d', slate: '#3a465c', grey: '#5b667a', faint: '#c9d1de', line: '#e3e8f1', soft: '#f3f6fb',
        navy: '#0b2a5b', brand: '#1b5fb5', gold: '#FFBF00', rowA: '#EEF3FB', rowB: '#F8FAFD',
      },
      fontFamily: { sans: ['Rubik', 'system-ui', 'sans-serif'] },
      boxShadow: {
        card: '0 1px 2px rgba(20,33,61,0.05), 0 4px 16px rgba(20,33,61,0.07)',
        pop: '0 8px 28px rgba(20,33,61,0.20)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'slide-in': { '0%': { transform: 'translateX(24px)', opacity: '0' }, '100%': { transform: 'translateX(0)', opacity: '1' } },
      },
      animation: { 'fade-up': 'fade-up .45s cubic-bezier(.22,1,.36,1) both', 'fade-in': 'fade-in .25s ease-out both', 'slide-in': 'slide-in .28s cubic-bezier(.22,1,.36,1) both' },
    },
  },
  plugins: [],
};
