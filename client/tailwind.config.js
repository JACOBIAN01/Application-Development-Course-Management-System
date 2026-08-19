/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#174473",
        accent: "#2B78BC",
        surface: {
          light: "#EAF2F8",
          subtle: "#F5F9FC",
          border: "#D9E2EC",
        },
        ink: {
          DEFAULT: "#172B4D",
          muted: "#5B6B7A",
        },
        success: "#1B7F4C",
        warning: "#B7791F",
        danger: "#B42318",
      },
    },
  },
  plugins: [],
};
