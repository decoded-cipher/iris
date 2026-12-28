/** Runs tasks one at a time. An idle queue starts a task right away, in the same call. */
export function createTaskQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> | undefined;
  return (task) => {
    const next = last ? last.then(task, task) : task();
    last = next;
    const forget = (): void => {
      if (last === next) last = undefined;
    };
    next.then(forget, forget);
    return next;
  };
}
