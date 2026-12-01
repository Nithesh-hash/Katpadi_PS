/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0B1D33",
          800: "#0F2744",
          700: "#173A63",
        },
      },
    },
  },
  plugins: [],
};
