import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0a0a0a',
        bone: '#f5f5f0',
        slab: '#1a1a1a',
        wire: '#2a2a2a',
        ash: '#a0a0a0',
        acid: '#d9ff00',
        blood: '#ff3b30',
        plasma: '#00ffaa',
        flare: '#ff7a00',
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        display: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        brut: '6px 6px 0 0 #d9ff00',
        'brut-sm': '3px 3px 0 0 #d9ff00',
        'brut-red': '6px 6px 0 0 #ff3b30',
        'brut-bone': '4px 4px 0 0 #f5f5f0',
        'brut-press': '2px 2px 0 0 #d9ff00',
      },
      borderWidth: {
        '3': '3px',
      },
      animation: {
        blink: 'blink 1s step-start infinite',
        scan: 'scan 8s linear infinite',
      },
      keyframes: {
        blink: {
          '50%': { opacity: '0' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
