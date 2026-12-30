/**
 * Progressive scroll reveal module.
 * Content remains visible by default if JavaScript fails or reduced motion is enabled.
 */

export function initReveal(): void {
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
  if (targets.length === 0) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (reducedMotion || !("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  document.documentElement.classList.add("js-motion");

  const observer = new IntersectionObserver(
    (entries) => {
      let visibleIndex = 0;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        el.style.transitionDelay = `${Math.min(visibleIndex * 60, 180)}ms`;
        el.classList.add("is-visible");
        observer.unobserve(el);
        visibleIndex += 1;
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -32px 0px" },
  );

  const viewportHeight = window.innerHeight;
  targets.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < viewportHeight * 0.92) {
      el.classList.add("is-visible");
    } else {
      observer.observe(el);
    }
  });
}
