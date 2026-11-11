import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import Fade from "embla-carousel-fade";
import { Link } from "react-router";
import { ArrowUpRight, Pause, Play, Sparkles } from "lucide-react";
import { promotions } from "../../mocks/catalog";
import useCarouselMotion from "../../hooks/useCarouselMotion";
import ProductImage from "../product/ProductImage";

export default function HeroCarousel() {
  const [autoplay] = useState(() =>
    Autoplay({ delay: 5500, playOnInit: false, stopOnInteraction: true }),
  );
  const [fade] = useState(() => Fade());
  const [viewport, api] = useEmblaCarousel({ loop: true, duration: 35 }, [
    autoplay,
    fade,
  ]);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useCarouselMotion(api, "autoplay", paused);
  useEffect(() => {
    if (api) api.reInit({ duration: reduced ? 0 : 35 });
  }, [api, reduced]);
  useEffect(() => {
    if (!api) return;
    const select = () => setActive(api.selectedScrollSnap());
    api.on("select", select).on("reInit", select);
    return () => {
      api.off("select", select).off("reInit", select);
    };
  }, [api]);
  return (
    <section
      className="hero-section"
      data-carousel
      aria-label="Featured gaming collections"
      aria-roledescription="carousel"
    >
      <div
        className="hero-viewport"
        ref={viewport}
        onKeyDown={(event) => {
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
        <div className="hero-track">
          {promotions.map((slide, index) => (
            <div
              className={`hero-slide ${slide.accent}`}
              key={slide.brand}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${promotions.length}`}
              aria-hidden={active !== index}
              inert={active !== index}
            >
              <div className="hero-copy" inert={active !== index}>
                <span className="eyebrow">
                  <span className="small-dot" />
                  {slide.eyebrow}
                </span>
                <h2>
                  {slide.title.map((line, i) => (
                    <span className={i === 2 ? "coral-text" : ""} key={line}>
                      {line}
                    </span>
                  ))}
                </h2>
                <p>{slide.description}</p>
                <Link
                  className="button button-navy"
                  to={`/shop?brand=${encodeURIComponent(slide.brand)}`}
                >
                  {slide.cta}
                  <ArrowUpRight size={18} />
                </Link>
                <span className="hero-footnote">
                  <Sparkles size={14} /> Good gear. Great possibilities.
                </span>
              </div>
              <div className="hero-art">
                <span className="hero-art-word" aria-hidden="true">
                  {index === 0 ? "PLAY" : index === 1 ? "PRO" : "GO"}
                </span>
                <div className="hero-orbit" />
                <ProductImage product={slide} eager={index === 0} />
                <div className="hero-product-label">
                  <span className="small-dot" />
                  <span>{slide.note}</span>
                  <ArrowUpRight size={16} />
                </div>
                <span className="hero-art-caption">{slide.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="hero-controls">
        <span className="hero-slide-number">
          0{active + 1}
          <span> / 0{promotions.length}</span>
        </span>
        <div className="hero-dots">
          {promotions.map((slide, index) => (
            <button
              key={slide.brand}
              className={active === index ? "active" : ""}
              aria-label={`Go to banner ${index + 1}: ${slide.cta}`}
              aria-current={active === index ? "true" : undefined}
              onClick={() => {
                api?.scrollTo(index, reduced);
                if (autoplay.isPlaying()) autoplay.reset();
              }}
            >
              <span />
            </button>
          ))}
        </div>
        <button
          className="motion-control"
          onClick={() => setPaused(!paused)}
          disabled={reduced}
          aria-label={
            reduced
              ? "Autoplay disabled by reduced motion preference"
              : paused
                ? "Play promotional banners"
                : "Pause promotional banners"
          }
        >
          {paused || reduced ? <Play size={13} /> : <Pause size={13} />}
          <span>{reduced ? "Reduced motion" : paused ? "Play" : "Pause"}</span>
        </button>
      </div>
    </section>
  );
}
