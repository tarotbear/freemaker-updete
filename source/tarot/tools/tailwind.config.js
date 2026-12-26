module.exports = {
  content: ["./web/index.html", "./web/js/**/*.js"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["system-ui", "-apple-system", "'Noto Sans KR'", "sans-serif"],
        serif: ["'Noto Serif KR'", "Georgia", "serif"],
        display: ["Cinzel", "'Noto Serif KR'", "serif"],
      },
      colors: {
        midnight: { 950: "#070612", 900: "#0e0b20", 800: "#171332", 700: "#241e4a" },
        gold: { 300: "#f9e498", 400: "#f0c869", 500: "#d4af37", 600: "#aa821c" },
      },
    },
  },
};
