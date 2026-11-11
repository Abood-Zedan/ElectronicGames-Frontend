import { useEffect } from "react";
import useReducedMotion from "./useReducedMotion";

// One source of truth for all automatic movement. Dragging never depends on motion.
export default function useCarouselMotion(api, pluginName, paused = false) {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!api) return;
    const plugin = api.plugins()[pluginName];
    if (!plugin) return;
    const root = api.rootNode();
    const interactionRoot = root.closest("[data-carousel]") || root;
    const blocked = new Set();
    let resumeTimer;
    if (paused || reduced) blocked.add("preference");
    if (document.hidden) blocked.add("hidden");
    if (interactionRoot.matches(":hover")) blocked.add("hover");
    if (interactionRoot.contains(document.activeElement)) blocked.add("focus");
    function sync() {
      if (blocked.size || api.scrollSnapList().length <= 1) plugin.stop();
      else if (!plugin.isPlaying()) plugin.play();
    }
    function block(key) {
      blocked.add(key);
      sync();
    }
    function unblock(key) {
      blocked.delete(key);
      sync();
    }
    const enter = () => block("hover");
    const leave = () => unblock("hover");
    const focus = () => block("focus");
    const blur = (event) => {
      if (!interactionRoot.contains(event.relatedTarget)) unblock("focus");
    };
    const down = () => {
      clearTimeout(resumeTimer);
      block("pointer");
    };
    const up = () => {
      resumeTimer = setTimeout(() => unblock("pointer"), 900);
    };
    const visibility = () =>
      document.hidden ? block("hidden") : unblock("hidden");
    const observer = new IntersectionObserver(
      ([entry]) =>
        entry.isIntersecting ? unblock("offscreen") : block("offscreen"),
      { threshold: 0.1 },
    );
    observer.observe(root);
    interactionRoot.addEventListener("mouseenter", enter);
    interactionRoot.addEventListener("mouseleave", leave);
    interactionRoot.addEventListener("focusin", focus);
    interactionRoot.addEventListener("focusout", blur);
    document.addEventListener("visibilitychange", visibility);
    api.on("pointerDown", down).on("pointerUp", up).on("reInit", sync);
    sync();
    return () => {
      clearTimeout(resumeTimer);
      observer.disconnect();
      plugin.stop();
      interactionRoot.removeEventListener("mouseenter", enter);
      interactionRoot.removeEventListener("mouseleave", leave);
      interactionRoot.removeEventListener("focusin", focus);
      interactionRoot.removeEventListener("focusout", blur);
      document.removeEventListener("visibilitychange", visibility);
      api.off("pointerDown", down).off("pointerUp", up).off("reInit", sync);
    };
  }, [api, pluginName, paused, reduced]);
  return reduced;
}
