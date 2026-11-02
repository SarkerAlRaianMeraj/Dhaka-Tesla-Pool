"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const SLIDES = [
  {
    id: 1,
    src: "/landing/01-signup-login.mp4",
    poster: "/landing/01-signup-login-poster.jpg",
    title: "1) Sign in or create account",
    body: "Sign up as a passenger or driver to get started in seconds.",
  },
  {
    id: 2,
    src: "/landing/02-request-ride.mp4",
    poster: "/landing/02-request-ride-poster.jpg",
    title: "2) Request your ride",
    body: "Pick pickup and drop-off, choose seats, and see your upfront pooled fare before confirming.",
  },
  {
    id: 3,
    src: "/landing/03-pool-share-fare.mp4",
    poster: "/landing/03-pool-share-fare-poster.jpg",
    title: "3) Share & split the fare",
    body: "Get matched with others on compatible routes. Share one Tesla and split the fare fairly.",
  },
] as const;

export function HeroSlideshow() {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || isPaused) return;
    const interval = setInterval(() => {
      setCurrent((prev) => (prev + 1) % SLIDES.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [prefersReducedMotion, isPaused]);

  useEffect(() => {
    videoRefs.current.forEach((video, index) => {
      if (!video) return;
      if (index === current && !prefersReducedMotion) {
        video.currentTime = 0;
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, [current, prefersReducedMotion]);

  const goTo = (index: number) => setCurrent(index);
  const next = () => setCurrent((prev) => (prev + 1) % SLIDES.length);
  const prev = () => setCurrent((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);

  return (
    <div
      className="hero-slideshow"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      aria-label="How to book a ride and how pooling works"
    >
      <div className="hero-slideshow-frame">
        {SLIDES.map((slide, index) => (
          <div
            key={slide.id}
            className={`hero-slideshow-slide ${index === current ? "is-active" : ""}`}
            aria-hidden={index !== current}
          >
            <video
              ref={(el) => {
                videoRefs.current[index] = el;
              }}
              className="hero-slideshow-video"
              src={slide.src}
              poster={slide.poster}
              muted
              loop
              playsInline
              autoPlay={!prefersReducedMotion && index === current}
              aria-label={slide.title}
            />
            <div className="hero-slideshow-overlay">
              <div className="hero-slideshow-caption">
                <p className="hero-slideshow-step">{slide.title}</p>
                <p className="hero-slideshow-text">{slide.body}</p>
              </div>
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={prev}
          className="hero-slideshow-nav hero-slideshow-nav-prev"
          aria-label="Previous slide"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          onClick={next}
          className="hero-slideshow-nav hero-slideshow-nav-next"
          aria-label="Next slide"
        >
          <ChevronRight size={18} />
        </button>

        <div className="hero-slideshow-dots">
          {SLIDES.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => goTo(index)}
              className={`hero-slideshow-dot ${index === current ? "is-active" : ""}`}
              aria-label={`Go to slide ${index + 1}: ${slide.title}`}
              aria-current={index === current ? "step" : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
