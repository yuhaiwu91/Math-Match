/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#121417",
        mist: "#eaf2f2",
        slate: "#24343d",
        signal: "#ff6b2c"
      },
      boxShadow: {
        board: "0 30px 80px rgba(6, 23, 33, 0.32)",
        tile: "0 8px 20px rgba(17, 33, 44, 0.18)"
      }
    }
  },
  plugins: []
};

