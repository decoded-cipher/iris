/** Runs tasks one at a time. An idle queue starts a task right away, in the same call. */
export function createTaskQueue(
  onError: (error: unknown) => void,
): (task: () => Promise<void>) => void {
  let last: Promise<void> | undefined;
  return (task) => {
    const run = (): Promise<void> => task().catch(onError);
    const next = last ? last.then(run) : run();
    last = next;
    void next.finally(() => {
      if (last === next) last = undefined;
    });
  };
}
