import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shared, dependency-free control for pausing icon CSS animations that are not
 * worth running. A single `IntersectionObserver` (not one per card) plus the
 * page-visibility state decide when an icon's animations should pause; the global
 * `.icon-anim-paused` rule (see `app/styles/index.css`) freezes them via
 * `animation-play-state`. Pausing keeps the last painted frame, so scrolling an
 * icon back into view — or returning to the tab — resumes seamlessly.
 *
 * `prefers-reduced-motion` is handled separately in each icon's own stylesheet.
 */

const PAUSED_CLASS = 'icon-anim-paused';

const registered = new Set<Element>();
const isIntersecting = new WeakMap<Element, boolean>();

let observer: IntersectionObserver | null = null;
let visibilityBound = false;
let tabHidden = false;

function applyState(element: Element): void {
  // Default to visible until the observer reports otherwise, so a freshly
  // registered icon animates immediately rather than starting frozen.
  const visible = isIntersecting.get(element) ?? true;
  const shouldPause = tabHidden || !visible;
  element.classList.toggle(PAUSED_CLASS, shouldPause);
}

function handleVisibilityChange(): void {
  tabHidden = document.visibilityState === 'hidden';
  registered.forEach(applyState);
}

function ensureObserver(): IntersectionObserver | null {
  if (observer) {
    return observer;
  }

  if (typeof document === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }

  tabHidden = document.visibilityState === 'hidden';

  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        isIntersecting.set(entry.target, entry.isIntersecting);
        applyState(entry.target);
      }
    },
    // Resume slightly before the icon scrolls fully into view.
    { rootMargin: '120px' },
  );

  if (!visibilityBound) {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityBound = true;
  }

  return observer;
}

/**
 * Returns a stable ref callback. Attach it to the element that contains the
 * animated icon(s); its animations pause while it is off-screen or the tab is
 * hidden. If `IntersectionObserver` is unavailable the callback is inert and
 * animations simply keep running.
 */
export function useIconAnimationPause(): (element: HTMLElement | null) => void {
  const observedRef = useRef<HTMLElement | null>(null);

  return useCallback((element: HTMLElement | null) => {
    const activeObserver = ensureObserver();
    const previous = observedRef.current;

    if (previous && previous !== element) {
      activeObserver?.unobserve(previous);
      registered.delete(previous);
      isIntersecting.delete(previous);
      previous.classList.remove(PAUSED_CLASS);
    }

    observedRef.current = element;

    if (element && activeObserver) {
      registered.add(element);
      isIntersecting.set(element, true);
      activeObserver.observe(element);
      applyState(element);
    }
  }, []);
}

/**
 * Coordinates deferring animation start until after the first painted frame,
 * batched across every icon that asks in the same tick — e.g. a whole tab of
 * building cards mounting at once schedules a single pair of `rAF` callbacks,
 * not one per card. `null` scheduled state means no batch is in flight.
 */
let scheduledFrame: number | null = null;
const pendingBatch = new Set<() => void>();

function resolveBatch(): void {
  scheduledFrame = null;
  const notify = [...pendingBatch];
  pendingBatch.clear();
  notify.forEach((resolve) => resolve());
}

function scheduleFirstFrameBatch(): void {
  if (scheduledFrame !== null) {
    return;
  }

  // If `rAF` is unavailable there is nothing to defer past, so resolve
  // immediately rather than leaving icons stuck static forever (fails open,
  // same as `ensureObserver` above when `IntersectionObserver` is missing).
  if (typeof requestAnimationFrame === 'undefined') {
    resolveBatch();
    return;
  }

  // Two nested `rAF` calls: the first still runs before the browser paints the
  // current (static) frame; the second only runs before the *next* frame, so by
  // the time it fires the static frame is guaranteed to have actually painted.
  scheduledFrame = requestAnimationFrame(() => {
    scheduledFrame = requestAnimationFrame(resolveBatch);
  });
}

/**
 * `false` on first mount — render the icon's static pose so the browser paints a
 * cheap first frame — then flips to `true` once, right after that frame has
 * painted, via the shared batch above. Every icon that mounts while a batch is
 * still pending joins it instead of starting a new one; an icon mounting later
 * (once no batch is in flight) starts a fresh one, so a lazily-mounted tab still
 * gets its own deferred first frame.
 */
export function useDeferredIconAnimation(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready) {
      return;
    }

    const resolve = () => setReady(true);
    pendingBatch.add(resolve);
    scheduleFirstFrameBatch();

    return () => {
      pendingBatch.delete(resolve);
    };
  }, [ready]);

  return ready;
}
