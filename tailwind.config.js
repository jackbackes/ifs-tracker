/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        manager: '#6366f1',
        firefighter: '#ef4444',
        exile: '#a78bfa',
        self: '#f59e0b',
        unknown: '#9ca3af',
      },
      fontFamily: {
        // System fallbacks come first by intent: each platform's UI font
        // (San Francisco on macOS/iOS, Segoe UI on Windows, Roboto on Android)
        // renders before Inter has downloaded, then Inter takes over without
        // a layout shift since the metrics are similar.
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'system-ui', 'sans-serif'],
        serif: ['ui-serif', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
}
