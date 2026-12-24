"use client";

import { useEffect } from "react";

/**
 * Progressive enhancement for the public landing page:
 * - reveals sections with a staggered fade-up as they scroll into view
 * - updates the thin reading-progress bar in the sticky header
 * - adds a subtle pointer-driven tilt to the hero product preview
 * Everything degrades gracefully when JavaScript or motion is unavailable.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealItems = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const cleanups: Array<() => void> = [];
    let observer: IntersectionObserver | null = null;

    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
    } else {
      root.classList.add("landing-reveal-ready");
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer?.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
      );
      revealItems.forEach((item) => observer?.observe(item));
    }

    // Reading progress bar in the header.
    const progress = document.querySelector<HTMLElement>("[data-scroll-progress]");
    let frame = 0;
    const updateProgress = () => {
      frame = 0;
      if (!progress) return;
      const max = root.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progress.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(updateProgress);
    };
    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    });

    // Gentle 3D tilt for the hero preview on mouse devices.
    if (!reduceMotion) {
      document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((card) => {
        let tiltFrame = 0;
        const handleMove = (event: PointerEvent) => {
          if (event.pointerType !== "mouse") return;
          const rect = card.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = (event.clientX - rect.left) / rect.width - 0.5;
          const y = (event.clientY - rect.top) / rect.height - 0.5;
          window.cancelAnimationFrame(tiltFrame);
          tiltFrame = window.requestAnimationFrame(() => {
            card.style.setProperty("--tilt-y", `${(x * 9).toFixed(2)}deg`);
            card.style.setProperty("--tilt-x", `${(-y * 7).toFixed(2)}deg`);
          });
        };
        const handleLeave = () => {
          window.cancelAnimationFrame(tiltFrame);
          card.style.setProperty("--tilt-x", "0deg");
          card.style.setProperty("--tilt-y", "0deg");
        };
        card.addEventListener("pointermove", handleMove);
        card.addEventListener("pointerleave", handleLeave);
        cleanups.push(() => {
          window.cancelAnimationFrame(tiltFrame);
          card.removeEventListener("pointermove", handleMove);
          card.removeEventListener("pointerleave", handleLeave);
        });
      });
    }

    return () => {
      observer?.disconnect();
      root.classList.remove("landing-reveal-ready");
      cleanups.forEach((cleanup) => cleanup());
    };
  }, []);

  return null;
}
