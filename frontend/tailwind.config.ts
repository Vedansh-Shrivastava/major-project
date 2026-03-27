import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        slate: {
          950: "#06131d",
        },
        sand: "#f2ece1",
        accent: "#e66c2c",
        mint: "#a3d9c9",
      },
      boxShadow: {
        card: "0 20px 60px rgba(6, 19, 29, 0.12)",
      },
      fontFamily: {
        display: ["Georgia", "serif"],
        body: ["Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;

