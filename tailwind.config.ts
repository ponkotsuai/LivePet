import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#201f2f",
        berry: "#e14d72",
        mint: "#44c7a1",
        honey: "#f6c453",
        skyglass: "#e9f8ff"
      },
      boxShadow: {
        soft: "0 20px 55px rgba(32, 31, 47, 0.12)",
        game: "0 10px 0 rgba(32, 31, 47, 0.16)"
      }
    }
  },
  plugins: []
};

export default config;
