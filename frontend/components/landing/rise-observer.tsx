"use client";

import { useEffect } from "react";

/**
 * Fades each `[data-rise]` card up as it scrolls into view, staggered within a
 * batch, as the reference does. Renders nothing; the cards stay server-rendered
 * and visible without JavaScript or with reduced motion.
 */
export const RiseObserver = () => {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = document.querySelectorAll<HTMLElement>(".landing [data-rise]");
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry, k) => {
            observer.unobserve(entry.target);
            entry.target.animate(
              [
                { opacity: 0, transform: "translateY(36px)" },
                { opacity: 1, transform: "none" },
              ],
              {
                duration: 650,
                delay: k * 110,
                easing: "cubic-bezier(.2,.8,.2,1)",
                fill: "backwards",
              },
            );
          });
      },
      { rootMargin: "0px 0px -4% 0px" },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  return null;
};
