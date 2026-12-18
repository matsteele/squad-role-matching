import { useCallback, useEffect, useRef, useState } from 'react';

/** Measured width of an element, kept current with a ResizeObserver. */
export function useWidth<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [width, setWidth] = useState(0);
  const obs = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    obs.current?.disconnect();
    obs.current = null;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width));
    obs.current = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    obs.current.observe(el);
  }, []);
  useEffect(() => () => obs.current?.disconnect(), []);
  return [ref, width];
}
