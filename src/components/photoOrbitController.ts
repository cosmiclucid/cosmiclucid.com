import { projectTrack, studioTracks, studioView } from './studioOrbits';
import { playOrbitCue } from './experienceSound';
import { attachPhotoGlobe, createSectorLights, PHOTO_GLOBE_RADIUS, projectPhoto } from './photoOrbitGeometry';
import type { PhotoRegion } from './photoOrbitWorks';
import { photographyAtlas } from './photoOrbitRegions';
import { createPhotoClusters } from './photoOrbitClusters';
import type { PhotoOrbitArrival } from './photoOrbitArrival';

const minimumZoom = .44;
const maximumZoom = 6;
const home = { yaw: -.12, pitch: 0, zoom: 1 };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;

export function createPhotoOrbit(
  stage: HTMLElement, planet: HTMLElement, meter: { readonly current: HTMLElement | null }, lessMotion: boolean,
  intensity: number, arrival?: PhotoOrbitArrival, atlas = photographyAtlas, world: 'audio' | 'film' | 'photography' = 'photography',
  onRegionChange?: (id?: PhotoRegion) => void,
) {
  const section = stage.parentElement!;
  const title = section.querySelector<HTMLElement>('#photo-orbit-title')!;
  const canvas = planet.querySelector('canvas')!;
  const photoRegions = atlas.regions;
  const globe = attachPhotoGlobe(canvas, world);
  const setLightView = createSectorLights(planet, photoRegions);
  const marker = stage.querySelector<HTMLButtonElement>('.photo-orbit__marker');
  const clusters = createPhotoClusters(stage, lessMotion, schedule, atlas);
  let pinned: PhotoRegion | undefined;
  let downRegion: PhotoRegion | undefined;
  let pendingRegion: PhotoRegion | undefined;
  let hoverTimer = 0;
  const current = { ...home }, target = { ...home };
  type Point = { x: number; y: number };
  let hoverPoint: Point | undefined;
  let checkAfterUnfold = false;
  const pointers = new Map<number, Point>();
  let nativePinchScale: number | undefined;
  let origin: Point | undefined;
  let dragging = false, suppressClick = false;
  let width = 0, height = 0, baseRadius = 1, frame = 0, previousTime = 0;
  let stageTop = 0, stageLeft = 0;
  let mapY = 0, mapTop = 0, mapBottom = 0;
  let approach = lessMotion ? undefined : arrival;
  let progress = approach ? 0 : 1;
  const start = performance.now();
  let gather = lessMotion ? 0 : 1;
  const gatherDuration = approach ? 1550 : 680;
  // Carry the actual departing planet across the route boundary while its atlas warms.
  let previousSurface: HTMLCanvasElement | undefined;
  if (approach?.surface) {
    const source = approach.surface;
    previousSurface = document.createElement('canvas');
    previousSurface.width = source.width;
    previousSurface.height = source.height;
    previousSurface.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    previousSurface.getContext('2d')?.drawImage(source, 0, 0);
    planet.append(previousSurface);
  }

  function finishApproach() {
    approach = undefined;
    progress = 1;
    previousSurface?.remove();
    previousSurface = undefined;
    section.style.removeProperty('--photo-hud-opacity');
    planet.style.removeProperty('filter');
    stage.removeAttribute('data-approaching');
  }

  const nearby = stage.querySelector<HTMLElement>('.nearby-planets');
  const neighbours = Array.from(nearby?.querySelectorAll<HTMLAnchorElement>('a[data-body]') ?? []);
  function paint() {
    const camera = 1 - (1 - progress) ** 2;
    const remaining = 1 - camera;
    if (nearby) {
      const retreat = clamp((.67 - current.zoom) / (.67 - minimumZoom), 0, 1);
      const reveal = retreat * retreat * (3 - 2 * retreat);
      const distantVisibility = reveal;
      const visibility = approach?.neighbours ? remaining + distantVisibility*camera : distantVisibility;
      nearby.hidden = false;
      nearby.style.setProperty('--neighbor-reveal', String(approach?.focus ? 1 : visibility));
      nearby.style.visibility = visibility === 0 ? 'hidden' : 'visible';
      nearby.style.setProperty('--neighbor-blur', (4*(1-visibility)).toFixed(2)+'px');
      nearby.style.setProperty('--label-reveal', String(distantVisibility));
      const view = { yaw:studioView.yaw + (current.yaw-home.yaw)*.55,
        pitch:studioView.pitch + current.pitch*.45, distance:1 };
      const positions = studioTracks.map(track => projectTrack(track,track.phase+studioView.time*track.speed,view));
      const focus = positions[studioTracks.findIndex(track => track.id===world)];
      neighbours.forEach(link => {
        const index = studioTracks.findIndex(track => track.id===link.dataset.body);
        const point = positions[index] ?? {x:50,y:50,depth:0};
        const depth = clamp(.56 + .18*(point.depth-focus.depth),.32,.82);
        const spread = 1.15 - .32*reveal;
        let x = width*(.5 + .47*Math.tanh((point.x-focus.x)*spread/38));
        let y = height*(.48 + .34*Math.tanh((point.y-focus.y)*spread/30));
        let scale = depth*(.72+.65*reveal);
        const entryFocus = approach?.focus?.get(link.dataset.body!);
        if (entryFocus) {
          link.style.opacity = String(entryFocus.opacity*remaining + distantVisibility*camera);
          link.style.filter = `blur(${entryFocus.blur*remaining + 4*(1-distantVisibility)*camera}px)`;
        } else {
          link.style.removeProperty('opacity');
          link.style.removeProperty('filter');
        }
        const previous = approach?.neighbours?.get(link.dataset.body!);
        if (previous) {
          x = x*camera + (previous.left+previous.width/2-stageLeft)*remaining;
          y = y*camera + (previous.top+previous.height/2-stageTop)*remaining;
          scale = scale*camera + previous.width/Math.max(1,link.offsetWidth)*remaining;
        }
        link.style.left = x+'px';
        link.style.top = y+'px';
        link.style.transform = `translate(-50%,-50%) scale(${scale})`;
        link.inert = reveal < .18 || !!approach;
      });
    }
    const centerX = width / 2 * camera + ((approach?.x ?? 0) - stageLeft) * remaining;
    const centerY = mapY * camera + ((approach?.y ?? 0) - stageTop) * remaining;
    const radius = baseRadius * current.zoom * camera + (approach?.diameter ?? 0) / (2 * PHOTO_GLOBE_RADIUS) * remaining;
    if (approach) {
      stage.dataset.approaching = '';
      section.style.setProperty('--photo-hud-opacity', String(easeOut((progress - .38) / .62)));
      const shade = easeOut((progress - .12) / .88);
      planet.style.filter = `brightness(${1 - (world === 'photography' ? .09 : .45) * shade}) saturate(${1 - .18 * shade})`;
      if (previousSurface) previousSurface.style.opacity = String(1 - shade);
    }
    const diameter = 2 * PHOTO_GLOBE_RADIUS * radius;
    planet.style.width = diameter + 'px';
    planet.style.transform = `translate3d(${centerX - diameter / 2}px,${centerY - diameter / 2}px,0)`;
    globe?.setView(current.yaw, current.pitch);
    setLightView(current.yaw, current.pitch);
    if (marker) {
      // Pin the action to the same globe as the artwork, without activating a preview region.
      const { x, y, z } = projectPhoto(Number(marker.dataset.longitude) * Math.PI / 180,
        Number(marker.dataset.latitude) * Math.PI / 180, current.yaw, current.pitch);
      const left = centerX + x * diameter * .52;
      const top = centerY + y * diameter * .52;
      const size = clamp(diameter * .18, 48, 96);
      marker.hidden = z <= .1 || progress < .35 || left < 0 || left > width || top < mapTop || top > height;
      if (!marker.hidden) {
        const angle = Math.atan2(y, x);
        marker.style.width = size + 'px';
        marker.style.opacity = String(clamp((z - .1) / .3, 0, 1) * easeOut((progress - .35) / .65));
        marker.style.transform = `translate3d(${left}px,${top}px,0) translate(-50%,-50%) rotate(${angle}rad) scaleX(${.38 + z * .62}) rotate(${-angle}rad)`;
      }
    }
    clusters.paint({ x: centerX, y: centerY, radius, zoom: current.zoom, yaw: current.yaw, pitch: current.pitch,
      width, height, top: mapTop, bottom: mapBottom, approach: progress, gather });
    const percentage = Math.round(current.zoom * 100) + '%';
    if (meter.current && meter.current.textContent !== percentage) meter.current.textContent = percentage;
    stage.dataset.zoom = current.zoom.toFixed(3);
    stage.dataset.yaw = current.yaw.toFixed(4);
    stage.dataset.pitch = current.pitch.toFixed(4);
  }

  function focusRegion(id: PhotoRegion) {
    const region = photoRegions.find(item => item.id === id);
    if (!region) return;
    cancelMomentum();
    pinned = id;
    clearHover();
    showGroup(id);
    target.yaw = region.longitude + Math.round((current.yaw - region.longitude) / (Math.PI * 2)) * Math.PI * 2;
    target.pitch = region.latitude;
    target.zoom = clamp(clusters.focusZoom(id, width, mapBottom - mapTop, baseRadius), minimumZoom, maximumZoom);
    schedule();
  }

  function groupOf(node: EventTarget | null) {
    return node instanceof Element ? node.closest<HTMLElement>('[data-region]')?.dataset.region as PhotoRegion | undefined : undefined;
  }
  function showGroup(id?: PhotoRegion) {
    if (clusters.active === id) return;
    clusters.activate(id);
    playOrbitCue(id ? 'unfold' : 'fold');
    onRegionChange?.(id);
    checkAfterUnfold = !!id && !!hoverPoint;
    schedule();
  }
  function closeGroup() {
    pinned = undefined;
    clearHover();
    showGroup();
  }
  function cancelHoverIntent() {
    window.clearTimeout(hoverTimer);
    pendingRegion = undefined;
  }
  function highlight(node: EventTarget | null, keyboard = false) {
    const card = node instanceof Element ? node.closest<HTMLElement>('.photo-orbit__print:not([hidden])') : null;
    const index = card && card.dataset.region === clusters.active && (keyboard || card.hasAttribute('data-open'))
      ? Number(card.dataset.workIndex) : undefined;
    if (clusters.highlight(index)) {
      if (index !== undefined) playOrbitCue('pop');
      schedule();
    }
    if (index !== undefined) checkAfterUnfold = false;
  }
  function clearHover() {
    cancelHoverIntent();
    hoverPoint = undefined;
    checkAfterUnfold = false;
    highlight(null);
  }
  function hover(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.buttons || pointers.size || dragging || coasting) return;
    if (hoverPoint?.x === e.clientX && hoverPoint.y === e.clientY) return;
    hoverPoint = { x: e.clientX, y: e.clientY };
    if (e.target === marker) { closeGroup(); return; }
    const id = groupOf(e.target);
    if (!id || id === clusters.active) {
      cancelHoverIntent();
    } else if (!clusters.active) {
      showGroup(id);
    } else if (id !== pendingRegion) {
      // Passing another stack on the way to a drag should leave the current gallery open.
      cancelHoverIntent();
      pendingRegion = id;
      hoverTimer = window.setTimeout(() => {
        pendingRegion = undefined;
        if (!hoverPoint || groupOf(document.elementFromPoint(hoverPoint.x, hoverPoint.y)) !== id) return;
        pinned = undefined;
        showGroup(id);
      }, 240);
    }
    highlight(e.target);
  }
  function focusIn(e: FocusEvent) {
    if (!(e.target instanceof HTMLElement) || !e.target.matches(':focus-visible')) return;
    if (e.target === marker) { closeGroup(); return; }
    clearHover();
    const id = groupOf(e.target);
    if (id) { if (pinned !== id) pinned = undefined; showGroup(id); }
    highlight(e.target, true);
  }
  function focusOut() {
    if (!pointers.size) clearHover();
  }
  function allowPhotoOpen(id: PhotoRegion, detail: number) {
    if (clusters.active !== id || (detail > 0 && downRegion !== id)) {
      focusRegion(id);
      return false;
    }
    // Keep the frame the visitor clicked when the full-size photograph closes.
    cancelMomentum();
    Object.assign(target, current);
    pinned = id;
    clearHover();
    showGroup(id);
    return true;
  }

  const nearTap = stage.querySelector<SVGFEOffsetElement>('[data-orbit-tap="1"]');
  const farTap = stage.querySelector<SVGFEOffsetElement>('[data-orbit-tap="2"]');
  const velocity = { x: 0, y: 0 }; // Screen pixels per millisecond at the front of the sphere.
  let lastMoveTime = 0, coasting = false, pinchGesture = false, dragEffects = false;

  function cancelMomentum() {
    if (approach) { finishApproach(); schedule(); }
    if (coasting) {
      target.yaw = current.yaw;
      target.pitch = current.pitch;
    }
    velocity.x = velocity.y = 0;
    coasting = dragEffects = false;
    stage.removeAttribute('data-smear');
  }

  function updateSmear(dx: number, dy: number) {
    const speed = Math.hypot(dx, dy);
    if (!dragEffects || lessMotion || !intensity || speed < .095 || !nearTap || !farTap) {
      stage.removeAttribute('data-smear');
      return;
    }
    // Two shifted averages make four evenly spaced exposure samples along the motion vector.
    const step = -Math.min(3.6, (speed - .08) * 1.95) * intensity / speed;
    nearTap.setAttribute('dx', String(dx * step));
    nearTap.setAttribute('dy', String(dy * step));
    farTap.setAttribute('dx', String(dx * step * 2));
    farTap.setAttribute('dy', String(dy * step * 2));
    stage.toggleAttribute('data-smear', true);
  }

  function tick(time: number) {
    frame = 0;
    if (approach) {
      progress = clamp((time - start) / 1550, 0, 1);
      if (progress === 1) finishApproach();
    }
    const dt = previousTime ? clamp(time - previousTime, 1, 64) : 16;
    previousTime = time;
    gather = lessMotion ? 0 : (1 - clamp((time - start) / gatherDuration, 0, 1)) ** 2;
    const unfolding = clusters.advance(dt);
    if (coasting) {
      const decay = Math.exp(-dt / 145);
      const distance = 145 * (1 - decay);
      rotateTarget(velocity.x * distance, velocity.y * distance);
      velocity.x *= decay;
      velocity.y *= decay;
      coasting = Math.hypot(velocity.x, velocity.y) > .035;
    }
    const oldYaw = current.yaw, oldPitch = current.pitch;
    const weight = lessMotion ? 1 : 1 - Math.exp(-dt / (dragging ? 20 : coasting ? 34 : 75));
    for (const key of ['yaw', 'pitch', 'zoom'] as const) {
      const delta = target[key] - current[key];
      current[key] += Math.abs(delta) < .00024 ? delta : delta * weight;
    }
    const rate = baseRadius * current.zoom / dt;
    updateSmear((oldYaw - current.yaw) * rate, (current.pitch - oldPitch) * rate);
    paint();
    if (approach || gather > 0 || unfolding || coasting || current.yaw !== target.yaw || current.pitch !== target.pitch || current.zoom !== target.zoom) schedule();
    else {
      previousTime = 0;
      // Resolve an initial stack hover once its cards have settled. A card's
      // own lift must never retrigger hover while the physical pointer is still.
      if (checkAfterUnfold && hoverPoint) {
        checkAfterUnfold = false;
        highlight(document.elementFromPoint(hoverPoint.x, hoverPoint.y));
      }
    }
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(tick); }
  function resize() {
    width = stage.clientWidth; height = stage.clientHeight;
    const bounds = stage.getBoundingClientRect();
    stageTop = bounds.top; stageLeft = bounds.left;
    mapTop = title.getBoundingClientRect().bottom - stageTop + 18;
    mapBottom = height - 60;
    mapY = (mapTop + mapBottom) / 2 + 4;
    const fit = height < 500 ? .60 : .55;
    baseRadius = Math.max(1, Math.min((mapBottom - mapTop) * fit, width * .61));
    paint();
  }
  function zoomBy(factor: number, anchor?: Point) {
    cancelMomentum();
    clearHover();
    const nextZoom = clamp(target.zoom * factor, minimumZoom, maximumZoom);
    if (anchor && nextZoom !== target.zoom) {
      const box = stage.getBoundingClientRect();
      const x = anchor.x - box.left - width / 2;
      const y = anchor.y - box.top - mapY;
      // Move toward the pinch point as the shell grows, and retrace on zoom-out.
      const travel = (1 - target.zoom / nextZoom) / PHOTO_GLOBE_RADIUS;
      rotateTarget(-x * travel, -y * travel);
    }
    target.zoom = nextZoom;
    schedule();
  }
  function rotateTarget(dx: number, dy: number) {
    target.yaw -= dx / (baseRadius * target.zoom);
    target.pitch = clamp(target.pitch + dy / (baseRadius * target.zoom), -Math.PI / 2, Math.PI / 2);
  }
  function reset() {
    cancelMomentum();
    closeGroup();
    // Use the nearest equivalent home longitude after any number of full turns.
    target.yaw = home.yaw + Math.round((current.yaw - home.yaw) / (Math.PI * 2)) * Math.PI * 2;
    target.pitch = home.pitch; target.zoom = home.zoom;
    schedule();
  }

  function wheel(e: WheelEvent) {
    const mode = e.deltaMode;
    const dy = e.deltaY * (mode === 1 ? 16 : mode === 2 ? height : 1);
    if (e.ctrlKey) {
      e.preventDefault();
      if (nativePinchScale === undefined && !pointers.size) {
        zoomBy(Math.exp(-clamp(dy, -250, 250) * .009), { x: e.clientX, y: e.clientY });
      }
      return;
    }
    const box = stage.getBoundingClientRect();
    const overGlobe = Math.hypot(e.clientX - box.left - width / 2, e.clientY - box.top - mapY) <= baseRadius * current.zoom * PHOTO_GLOBE_RADIUS;
    if (!overGlobe && !groupOf(e.target)) return;
    e.preventDefault();
    if (nativePinchScale !== undefined || pointers.size) return;
    cancelMomentum();
    clearHover();
    const dx = e.deltaX * (mode === 1 ? 16 : mode === 2 ? width : 1);
    // Trackpads already supply both axes and their own inertial tail.
    // Keep diagonals intact and match screen-space speed even at close zoom.
    const limit = Math.max(1, Math.hypot(dx, dy) / 300);
    if (e.shiftKey && dx === 0) rotateTarget(-dy / limit, 0);
    else rotateTarget(-dx / limit, -dy / limit);
    dragEffects = !lessMotion;
    schedule();
  }
  // WebKit can deliver trackpad magnification as a cumulative scale from gesturestart.
  type PinchEvent = UIEvent & { scale: number; clientX?: number; clientY?: number };
  function nativePinch(e: Event) {
    const { scale, clientX, clientY } = e as PinchEvent;
    if (e.type === 'gesturestart') {
      if (pointers.size) return;
      e.preventDefault();
      nativePinchScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
      return;
    }
    if (nativePinchScale === undefined) return;
    e.preventDefault();
    if (e.type === 'gestureend') { nativePinchScale = undefined; return; }
    if (pointers.size || !Number.isFinite(scale) || scale <= 0) return;
    const point = clientX !== undefined && clientY !== undefined ? { x: clientX, y: clientY } : undefined;
    zoomBy(scale / nativePinchScale, point);
    nativePinchScale = scale;
  }
  function abortGesture() {
    nativePinchScale = undefined;
    if (!pointers.size) return;
    for (const id of pointers.keys()) {
      if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    }
    pointers.clear();
    dragging = pinchGesture = false;
    origin = undefined;
    suppressClick = true;
    delete stage.dataset.dragging;
    cancelMomentum();
    clearHover();
  }
  function lostCapture(e: PointerEvent) {
    // Implicit touch capture can transfer from a photo to the stage.
    if (e.target === stage && dragging && pointers.has(e.pointerId)) abortGesture();
  }
  function down(e: PointerEvent) {
    if (e.button === 0 && (pointers.has(e.pointerId) || e.isPrimary && pointers.size)) abortGesture();
    if (e.button !== 0 || pointers.size >= 2) return;
    // Let a mouse press on an enlarged edge finish on the same projected photo.
    // Clear the hover only once the press becomes a drag or opens the viewer.
    if (e.pointerType === 'mouse' && e.target instanceof Element && e.target.closest('.photo-orbit__print[data-open]')) {
      cancelHoverIntent();
      checkAfterUnfold = false;
    } else clearHover();
    if (e.pointerType === 'touch' && !pointers.size && e.target === stage) {
      suppressClick = false;
      return;
    }
    if (!pointers.size) {
      downRegion = clusters.active;
      cancelMomentum();
      suppressClick = false; dragging = false;
      pinchGesture = false;
      lastMoveTime = e.timeStamp;
      origin = { x: e.clientX, y: e.clientY };
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      nativePinchScale = undefined;
      cancelMomentum();
      clearHover();
      pinchGesture = true;
      suppressClick = dragging = true;
      for (const id of pointers.keys()) stage.setPointerCapture(id);
      stage.dataset.dragging = '';
    }
  }
  function move(e: PointerEvent) {
    const last = pointers.get(e.pointerId);
    if (!last || !origin) return;
    if (!(e.buttons & 1) || (dragging && !stage.hasPointerCapture(e.pointerId))) {
      abortGesture();
      return;
    }
    const next = { x: e.clientX, y: e.clientY };
    if (!dragging && Math.hypot(next.x - origin.x, next.y - origin.y) < 5) return;
    if (!dragging) {
      clearHover();
      dragging = suppressClick = true;
      stage.setPointerCapture(e.pointerId);
      stage.dataset.dragging = '';
    }
    if (pointers.size === 2) {
      const other = Array.from(pointers.entries()).find(([id]) => id !== e.pointerId)![1];
      const from = Math.hypot(last.x - other.x, last.y - other.y);
      const to = Math.hypot(next.x - other.x, next.y - other.y);
      if (from > 3 && to > 3) zoomBy(to / from, { x: (other.x + last.x) / 2, y: (other.y + last.y) / 2 });
      rotateTarget((next.x - last.x) / 2, (next.y - last.y) / 2);
    } else {
      const dx = next.x - last.x, dy = next.y - last.y;
      rotateTarget(dx, dy);
      if (!lessMotion && !pinchGesture) {
        const dt = Math.max(4, e.timeStamp - lastMoveTime);
        const weight = 1 - Math.exp(-dt / 27);
        velocity.x += (dx / dt - velocity.x) * weight;
        velocity.y += (dy / dt - velocity.y) * weight;
        dragEffects = true;
      }
    }
    lastMoveTime = e.timeStamp;
    pointers.set(e.pointerId, next);
    schedule();
  }
  function end(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    if (e.type === 'pointercancel') return abortGesture();
    pointers.delete(e.pointerId);
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    if (!pointers.size) {
      const speed = Math.hypot(velocity.x, velocity.y);
      const freshness = clamp(1 - (e.timeStamp - lastMoveTime) / 88, 0, 1);
      if (dragging && !pinchGesture && !lessMotion && e.type === 'pointerup' && speed * freshness > .09) {
        const gain = Math.min(1, 1.9 / speed) * freshness * intensity;
        velocity.x *= gain; velocity.y *= gain;
        coasting = Math.hypot(velocity.x, velocity.y) > .035;
        schedule();
      } else cancelMomentum();
      dragging = false; origin = undefined; delete stage.dataset.dragging;
    }
  }
  function guardClick(e: MouseEvent) {
    if (e.detail && suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.detail && !groupOf(e.target)) closeGroup();
  }
  function keys(e: KeyboardEvent) {
    const step = Math.min(width, height) * .17;
    switch (e.key) {
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown':
        cancelMomentum();
        clearHover();
        rotateTarget(e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0,
          e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0);
        schedule();
        break;
      case '+': case '=': zoomBy(1.25); break;
      case '-': zoomBy(.8); break;
      case 'Home': case '0': reset(); break;
      case 'Escape':
        if (!clusters.active) return;
        stage.focus({ preventScroll: true });
        if (pinned) reset(); else closeGroup();
        break;
      case 'Enter':
        if (e.target !== stage) return;
        focusRegion(clusters.nearest);
        stage.querySelector<HTMLButtonElement>(`.photo-orbit__region-heading[data-region="${clusters.nearest}"] button`)?.focus({ preventScroll: true });
        break;
      default: return;
    }
    e.preventDefault();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  observer.observe(title);
  stage.addEventListener('wheel', wheel, { passive: false });
  const nativePinchEvents = ['gesturestart', 'gesturechange', 'gestureend'] as const;
  for (const type of nativePinchEvents) stage.addEventListener(type, nativePinch, { passive: false });
  stage.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  stage.addEventListener('lostpointercapture', lostCapture);
  window.addEventListener('blur', abortGesture);
  document.addEventListener('visibilitychange', abortGesture);
  stage.addEventListener('click', guardClick, true);
  stage.addEventListener('keydown', keys);
  stage.addEventListener('pointermove', hover);
  stage.addEventListener('pointerleave', clearHover);
  stage.addEventListener('focusin', focusIn);
  stage.addEventListener('focusout', focusOut);
  resize();
  if (approach || gather) schedule();
  if (arrival?.keyboard) stage.focus({ preventScroll: true });
  return { zoomBy, reset, focusRegion, allowPhotoOpen, dispose() {
    abortGesture();
    finishApproach();
    cancelHoverIntent();
    cancelMomentum();
    cancelAnimationFrame(frame); observer.disconnect(); clusters.dispose(); globe?.dispose();
    stage.removeEventListener('wheel', wheel); stage.removeEventListener('pointerdown', down);
    for (const type of nativePinchEvents) stage.removeEventListener(type, nativePinch);
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
    stage.removeEventListener('lostpointercapture', lostCapture);
    window.removeEventListener('blur', abortGesture);
    document.removeEventListener('visibilitychange', abortGesture);
    stage.removeEventListener('pointermove', hover); stage.removeEventListener('pointerleave', clearHover);
    stage.removeEventListener('focusin', focusIn); stage.removeEventListener('focusout', focusOut);
    stage.removeEventListener('click', guardClick, true); stage.removeEventListener('keydown', keys);
  } };
}
