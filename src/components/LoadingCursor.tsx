import { createElement, useEffect, useState } from 'react';

// Only add ink to the existing teleport screen if its destination is still loading
// after the camera flight. The screen itself fades out when the destination mounts.
export function LoadingCursor({ ready }: { ready: Promise<unknown> }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 850);
    const cancel = () => window.clearTimeout(timer);
    void ready.then(cancel, cancel);
    return cancel;
  }, [ready]);
  return visible ? createElement('lucid-loading-ink', { 'aria-hidden': true }) : null;
}
