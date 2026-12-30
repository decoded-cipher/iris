// Typecheck pulls in iris-ui source, which side-effect-imports CSS.
declare module '*.css';

// Same for the sticker artwork iris-ui inlines through Vite's `?raw` suffix.
declare module '*.svg?raw' {
  const markup: string;
  export default markup;
}
declare module '*.txt?raw' {
  const text: string;
  export default text;
}
