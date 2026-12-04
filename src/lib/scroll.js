import { useCallback, useEffect, useState } from 'react';

/**
 * Back/forward returns to where you were on that page.
 * saveScroll() stores the position in the current history entry before we leave it;
 * restoreScroll() scrolls back once the page has grown tall enough (content may still be loading).
 */
export function useScrollRestoration() {
  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  }, []);

  const saveScroll = useCallback(() => {
    window.history.replaceState({ ...(window.history.state || {}), scrollY: window.scrollY }, '');
  }, []);

  const restoreScroll = useCallback(() => {
    const target = window.history.state?.scrollY ?? 0;
    const started = performance.now();
    let stopped = false;
    const stop = () => {
      stopped = true;
    };
    // If the person starts scrolling themselves, leave them alone.
    const opts = { once: true, passive: true };
    window.addEventListener('wheel', stop, opts);
    window.addEventListener('touchstart', stop, opts);
    window.addEventListener('keydown', stop, opts);

    const step = () => {
      if (stopped) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target || performance.now() - started > 2000) {
        window.scrollTo({ top: Math.min(target, Math.max(0, max)) });
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, []);

  return { saveScroll, restoreScroll };
}

const PHONE = '(max-width: 640px)';

/**
 * On phones the header slides away while scrolling down and comes back on the first scroll up,
 * like Yahoo Finance. It stays put near the top, and while the search field is in use.
 */
export function useHideOnScroll() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    let lastY = window.scrollY;
    let ticking = false;

    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const delta = y - lastY;
      if (Math.abs(delta) < 8) return;
      lastY = y;
      const searching = document.activeElement?.closest?.('.topbar');
      setHidden(phone.matches && y > 80 && delta > 0 && !searching);
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    const onResize = () => !phone.matches && setHidden(false);

    window.addEventListener('scroll', onScroll, { passive: true });
    phone.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll);
      phone.removeEventListener('change', onResize);
    };
  }, []);

  return hidden;
}
