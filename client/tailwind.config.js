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
      boxShadow: {
        card: "0 1px 2px 0 rgba(23, 43, 77, 0.06), 0 1px 3px 0 rgba(23, 43, 77, 0.08)",
        "card-hover": "0 4px 10px -2px rgba(23, 43, 77, 0.12), 0 2px 4px -2px rgba(23, 43, 77, 0.06)",
      },
      transitionTimingFunction: {
        apple: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
