// Tailwind v4 runs only as the token engine (@theme static in src/styles/tokens.css).
// No utility classes are used anywhere. A named const: an anonymous default export trips
// the import/no-anonymous-default-export lint rule.
const config = {
  plugins: { "@tailwindcss/postcss": {} },
};

export default config;
