import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';

/**
 * Drives Lenis smooth wheel scrolling across the application and observes all
 * `[data-reveal]` elements (including asynchronously fetched sections via MutationObserver)
 * so staggered scroll-reveal entrances trigger reliably on every route and data load.
 */
export function useAscendMotion(reducedMotion = false) {
  const location = useLocation();

  // 1. Lenis Smooth Scroll (desktop fine-pointer only; mobile uses native 60/120Hz OS touch inertia)
  useEffect(() => {
    const prefersReduced =
      reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isTouchOrMobile =
      window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 900;
    if (prefersReduced || isTouchOrMobile) return;

    const lenis = new Lenis({
      duration: 1.12,
      smoothWheel: true,
      touchMultiplier: 1.4,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [reducedMotion]);

  // 2. Scroll to top + IntersectionObserver + MutationObserver for async `[data-reveal]` nodes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    const prefersReduced =
      reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const observed = new WeakSet<Element>();

    const io = prefersReduced
      ? null
      : new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add('in');
                io?.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.08, rootMargin: '0px 0px -4% 0px' }
        );

    const scanReveals = () => {
      const els = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.in)');
      els.forEach((el) => {
        if (prefersReduced) {
          el.classList.add('in');
          return;
        }
        if (!observed.has(el)) {
          observed.add(el);
          io?.observe(el);
        }
      });
    };

    scanReveals();

    const mo = new MutationObserver(() => {
      scanReveals();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io?.disconnect();
    };
  }, [location.pathname, reducedMotion]);
}
