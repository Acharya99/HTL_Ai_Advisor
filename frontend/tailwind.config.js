/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        htl: {
          navy: "#09111E",
          slate: "#132033",
          accent: "#0E6FFF",
          cyan: "#06B6D4",
        },
      },
    },
  },
  plugins: [],
};

export default config;
