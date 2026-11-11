import { useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import AutoScroll from "embla-carousel-auto-scroll";
import { Pause, Play } from "lucide-react";
import useCarouselMotion from "../../hooks/useCarouselMotion";

export default function AutoScrollRail({ label, children, className = "" }) {
  const [plugin] = useState(() =>
    AutoScroll({
      speed: 0.55,
      playOnInit: false,
      stopOnInteraction: true,
      startDelay: 500,
    }),
  );
  const [viewport, api] = useEmblaCarousel(
    { loop: true, dragFree: true, align: "start" },
    [plugin],
  );
  const [paused, setPaused] = useState(false);
  const reduced = useCarouselMotion(api, "autoScroll", paused);
  return (
    <div className={`rail-shell ${className}`} data-carousel>
      <div
        className="rail-viewport"
        ref={viewport}
        role="region"
        aria-label={`${label}; drag or use left and right arrow keys to browse`}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "ArrowRight") {
            event.preventDefault();
            api?.scrollNext(reduced);
          }
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            api?.scrollPrev(reduced);
          }
        }}
      >
        <div className="rail-track">{children}</div>
      </div>
      <div className="rail-hint">
        <span>Drag to explore</span>
        <button
          className="motion-control"
          disabled={reduced}
          aria-label={`${paused ? "Resume" : "Pause"} ${label.toLowerCase()} automatic scrolling`}
          onClick={() => setPaused(!paused)}
        >
          {paused || reduced ? <Play size={11} /> : <Pause size={11} />}
          {reduced ? "Reduced motion" : paused ? "Resume" : "Pause"}
        </button>
      </div>
    </div>
  );
}
