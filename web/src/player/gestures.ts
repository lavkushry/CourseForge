import { svgIcon, type IconName } from '../icons';

/** Android Chrome only (no iOS Safari support at all) — a no-op everywhere else, deliberately silent. */
function haptic(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Some embedders throw on vibrate() instead of returning false; never let a haptic nicety break a gesture.
  }
}

/** Vertical drag indicator (brightness/volume), positioned on the side being adjusted. */
function buildAdjustIndicator(wrap: HTMLElement) {
  const node = document.createElement('div');
  node.className = 'cinema-adjust-indicator';
  node.hidden = true;
  node.setAttribute('aria-hidden', 'true');
  const iconSlot = document.createElement('span');
  iconSlot.className = 'cinema-adjust-icon';
  const track = document.createElement('div');
  track.className = 'cinema-adjust-track';
  const fill = document.createElement('div');
  fill.className = 'cinema-adjust-fill';
  track.append(fill);
  node.append(iconSlot, track);
  wrap.append(node);
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  return {
    show(side: 'left' | 'right') {
      clearTimeout(hideTimer);
      node.classList.toggle('side-left', side === 'left');
      node.classList.toggle('side-right', side === 'right');
      node.hidden = false;
    },
    update(value: number, icon: IconName) {
      fill.style.height = `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
      iconSlot.replaceChildren(svgIcon(icon));
    },
    hide() {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        node.hidden = true;
      }, 220);
    },
    destroy() {
      clearTimeout(hideTimer);
      node.remove();
    },
  };
}

function volumeIcon(volume: number, muted: boolean): IconName {
  if (muted || volume < 0.01) return 'volume-mute';
  return volume < 0.5 ? 'volume' : 'volume-boost';
}

/** Touch: tap play/pause, double-tap seek, swipe-up notes; tap video dismisses open study (lease-safe). */
export function mountPlayerGestures(
  wrap: HTMLElement,
  video: HTMLVideoElement,
  actions: {
    togglePlay(): void;
    seek(position: number): void;
    openNotes?: () => void;
    /** Return true when a study sheet was open and is now closed. */
    closeStudy?: () => boolean;
  },
  signal: AbortSignal,
): void {
  let lastTapAt = 0;
  let lastX = 0;
  let swipeStartY = 0;
  let swipeStartX = 0;
  let swipeTracking = false;

  // Vertical drag-to-adjust (left half = brightness via a CSS filter — the
  // browser cannot touch real screen brightness; right half = volume) and
  // long-press-for-2x, both touch-only OTT conventions. They only arm
  // outside the bottom-fifth notes-swipe zone, same as taps/double-taps.
  const indicator = buildAdjustIndicator(wrap);
  let adjustMode: 'none' | 'pending' | 'active' = 'none';
  let adjustSide: 'left' | 'right' = 'right';
  let adjustStartY = 0;
  let adjustStartValue = 0;
  let brightness = 1;
  let longPressTimer: ReturnType<typeof setTimeout> | undefined;
  let longPressActive = false;
  let preLongPressRate = 1;
  let speedBadge: HTMLElement | undefined;

  const clearLongPress = () => {
    clearTimeout(longPressTimer);
    longPressTimer = undefined;
  };

  const endLongPress = () => {
    if (!longPressActive) return;
    longPressActive = false;
    video.playbackRate = preLongPressRate;
    if (speedBadge) speedBadge.hidden = true;
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || event.button !== 0) return;
    if (wrap.classList.contains('controls-locked')) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, media-control-bar, input, select, a, [role="slider"]')) return;
    const rect = wrap.getBoundingClientRect();
    const y = event.clientY - rect.top;
    // Only treat swipes that start in the lower fifth as the tools gesture.
    if (y < rect.height * 0.8) {
      swipeTracking = false;
      adjustMode = 'pending';
      adjustStartY = event.clientY;
      adjustSide = event.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
      adjustStartValue = adjustSide === 'right' ? video.volume : brightness;
      preLongPressRate = video.playbackRate;
      clearLongPress();
      longPressTimer = setTimeout(() => {
        if (adjustMode !== 'pending') return; // already became a drag — not a hold
        longPressActive = true;
        haptic(35);
        video.playbackRate = 2;
        if (!speedBadge) {
          speedBadge = document.createElement('div');
          speedBadge.className = 'cinema-speed-badge';
          speedBadge.setAttribute('aria-hidden', 'true');
          speedBadge.textContent = '2×';
          wrap.append(speedBadge);
        }
        speedBadge.hidden = false;
      }, 500);
      return;
    }
    swipeTracking = true;
    swipeStartY = event.clientY;
    swipeStartX = event.clientX;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || adjustMode === 'none') return;
    const dy = adjustStartY - event.clientY;
    if (adjustMode === 'pending') {
      if (Math.abs(dy) < 12) return;
      clearLongPress();
      if (longPressActive) return; // committed to 2x for this touch already
      adjustMode = 'active';
      indicator.show(adjustSide);
    }
    const rect = wrap.getBoundingClientRect();
    const next = Math.max(0, Math.min(1, adjustStartValue + dy / Math.max(rect.height, 1)));
    if (adjustSide === 'right') {
      video.volume = next;
      if (next > 0 && video.muted) video.muted = false;
      indicator.update(next, volumeIcon(next, video.muted));
    } else {
      brightness = next;
      video.style.filter = `brightness(${0.4 + next * 1.1})`;
      indicator.update(next, 'bulb');
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || event.button !== 0) return;
    if (wrap.classList.contains('controls-locked')) return;
    clearLongPress();
    if (longPressActive) {
      endLongPress();
      adjustMode = 'none';
      return;
    }
    if (adjustMode === 'active') {
      adjustMode = 'none';
      indicator.hide();
      return;
    }
    adjustMode = 'none';
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, media-control-bar, input, select, a, [role="slider"]')) {
      swipeTracking = false;
      return;
    }

    if (swipeTracking) {
      const dy = swipeStartY - event.clientY;
      const dx = Math.abs(event.clientX - swipeStartX);
      swipeTracking = false;
      if (dy > 64 && dy > dx * 1.2) {
        event.preventDefault();
        event.stopPropagation();
        haptic(15);
        actions.openNotes?.();
        lastTapAt = 0;
        return;
      }
    }

    const now = performance.now();
    const rect = wrap.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const doubleTap = now - lastTapAt < 280 && Math.abs(x - lastX) < rect.width * 0.35;
    if (doubleTap) {
      event.preventDefault();
      event.stopPropagation();
      haptic(15);
      const delta = x < rect.width / 2 ? -10 : 10;
      actions.seek(Math.max(0, video.currentTime + delta));
      lastTapAt = 0;
      return;
    }
    lastTapAt = now;
    lastX = x;
    window.setTimeout(() => {
      if (lastTapAt !== now) return;
      // Prefer returning to the lesson over toggling play when a sheet is open.
      if (actions.closeStudy?.()) return;
      actions.togglePlay();
    }, 260);
  };

  wrap.addEventListener('pointerdown', onPointerDown, { signal, passive: true });
  wrap.addEventListener('pointermove', onPointerMove, { signal, passive: true });
  wrap.addEventListener('pointerup', onPointerUp, { signal, passive: false });
  wrap.addEventListener(
    'pointercancel',
    () => {
      swipeTracking = false;
      clearLongPress();
      endLongPress();
      adjustMode = 'none';
      indicator.hide();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      clearLongPress();
      video.style.filter = '';
      indicator.destroy();
      speedBadge?.remove();
    },
    { once: true },
  );
}
