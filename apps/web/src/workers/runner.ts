import i18n from '../i18n/index.ts';
import { say } from '../ui.ts';

/**
 * Work next to the screen: one job at a time, and always on with the newest one. `done` gets each answer, or 'failed'
 * when the worker crashed, and says whether that was the last answer of the job. It must keep the answer, also
 * 'failed', or the same job starts again.
 */
export function runner<Ask, Answer, Key>(
  make: () => Worker,
  now: () => { ask: Ask; key: Key } | null,
  isDone: (key: Key) => boolean,
  done: (answer: Answer | 'failed', key: Key) => boolean,
) {
  let worker: Worker | null = null;
  let asked: Key | null = null;
  const next = () => {
    if (asked) return;
    const want = now();
    if (!want || isDone(want.key)) return;
    worker ??= start();
    asked = want.key;
    worker.postMessage(want.ask);
  };
  const got = (answer: Answer | 'failed') => {
    const key = asked as Key;
    if (!done(answer, key)) return;
    asked = null;
    next();
  };
  const start = () => {
    const w = make();
    w.onmessage = ({ data }: MessageEvent<Answer>) => got(data);
    w.onerror = () => {
      // What the worker had in hand may be half done, so the next job gets a new one.
      w.terminate();
      worker = null;
      say(i18n.t('message.failed'), true);
      if (asked) got('failed');
    };
    return w;
  };
  return next;
}
