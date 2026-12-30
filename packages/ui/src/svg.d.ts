// Sticker artwork is inlined as SVG markup through Vite's `?raw` suffix.
declare module '*.svg?raw' {
  const markup: string;
  export default markup;
}
declare module '*.txt?raw' {
  const text: string;
  export default text;
}
