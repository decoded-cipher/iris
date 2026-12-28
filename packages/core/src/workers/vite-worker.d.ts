/** The worker with all its code, as text in the bundle: Ghost can't load another file. */
declare module '*?worker&inline' {
  const InlineWorker: new () => Worker;
  export default InlineWorker;
}
