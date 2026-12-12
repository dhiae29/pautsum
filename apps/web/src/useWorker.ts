// One worker per workspace, shared by all of them. One request is in flight at a time: while it runs only the newest
// request is remembered, so dragging a slider never queues up heavy work.
import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * Latest reply to `req`. `res` is null when `req` is null (impossible set-up) or the worker failed.
 * While `pending`, `res` still belongs to an older request.
 */
export function useWorker<Req, Res>(make: () => Worker, req: Req | null): { res: Res | null; pending: boolean } {
  const [reply, setReply] = useState<{ key: string; res: Res | null } | null>(null);
  const key = req === null ? '' : JSON.stringify(req);
  const now = useRef<{ w: Worker | null; sent: string | null; key: string; req: Req | null }>({ w: null, sent: null, key, req });
  now.current.key = key; now.current.req = req;
  const send = (): void => {
    const n = now.current;
    if (!n.w || n.sent !== null || n.req === null) return;
    n.sent = n.key;
    n.w.postMessage(n.req);
  };
  useEffect(() => {
    const n = now.current, w = make();
    const done = (res: Res | null): void => {
      const was = n.sent ?? '';
      n.sent = null;
      setReply({ key: was, res });
      if (n.key !== was) send();
    };
    n.w = w;
    w.onmessage = (e: MessageEvent<Res>) => done(e.data);
    w.onerror = () => done(null);
    return () => { w.terminate(); n.w = null; n.sent = null; };
  }, []);
  useEffect(send, [key]);
  return req === null ? { res: null, pending: false } : { res: reply?.res ?? null, pending: reply?.key !== key };
}
