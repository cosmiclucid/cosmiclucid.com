import { projectPhoto, PHOTO_GLOBE_RADIUS } from './photoOrbitGeometry';
import { photoFootprint, regionFrame } from './photoOrbitFootprint';
import { createPhotoSurface, photoSurfaceDensity, type PhotoPatch } from './photoOrbitSurface';
import { photographyAtlas } from './photoOrbitRegions';
import { type PhotoRegion } from './photoOrbitWorks';

const unit = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => { const t = unit(value); return t * t * (3 - 2 * t); };
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const fit = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const shellRadius = PHOTO_GLOBE_RADIUS * 1.105;
const galleryScale = 1.72;
const hoverFrequency = .016; // Per millisecond, for a critically damped lift and return.
const thumbnailLongEdge = 416;
const maxDetailedPrints = 4;
const emptyBounds = () => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
type Bounds = ReturnType<typeof emptyBounds>;
function include(a: Bounds, b: Bounds) {
  a.left = Math.min(a.left, b.left); a.top = Math.min(a.top, b.top);
  a.right = Math.max(a.right, b.right); a.bottom = Math.max(a.bottom, b.bottom);
}
type Frame = {
  x: number; y: number; radius: number; yaw: number; pitch: number; zoom: number;
  width: number; height: number; top: number; bottom: number; approach: number; gather: number;
};
type VisiblePrint = {
  patch: PhotoPatch; button: HTMLButtonElement; index: number; order: number;
  detailPriority: number; pixelSize: number;
};

export function createPhotoClusters(stage: HTMLElement, still: boolean, invalidate: () => void, atlas = photographyAtlas) {
  const { works: photoOrbitWorks, regions: photoRegions, positions: photoPositions } = atlas;
  const renderer = createPhotoSurface(stage.querySelector<HTMLCanvasElement>('.photo-orbit__surface')!, invalidate);
  const regions = photoRegions.map(region => {
    const heading = stage.querySelector<HTMLElement>(`.photo-orbit__region-heading[data-region="${region.id}"]`)!;
    const button = heading.querySelector('button')!;
    button.setAttribute('aria-expanded', 'false');
    const cards = Array.from(stage.querySelectorAll<HTMLButtonElement>(`.photo-orbit__print[data-region="${region.id}"]`), el => {
      const index = Number(el.dataset.workIndex);
      const site = photoPositions[index];
      const work = photoOrbitWorks[index];
      const local = projectPhoto(site.longitude, site.latitude, region.longitude, region.latitude);
      const stack = projectPhoto(site.stack.longitude, site.stack.latitude, region.longitude, region.latitude);
      const aspect = work.width / work.height;
      const side = site.size * .34;
      const light = stage.querySelector<HTMLElement>(`[data-card-light="${index}"]`);
      return { el, light, image: el.querySelector('img')!, index, hover: 0, hoverSpeed: 0, site, work, local, aspect,
        stackX: stack.x / stack.z, stackY: stack.y / stack.z,
        width: side * Math.sqrt(aspect), height: side / Math.sqrt(aspect) };
    });
    const halfWidth = Math.max(...cards.map(c => Math.abs(c.local.x) + c.width / 2)) * galleryScale;
    const halfHeight = Math.max(...cards.map(c => Math.abs(c.local.y) + c.height / 2)) * galleryScale;
    const cover = cards.find(c => c.site.stack.layer === 3)!;
    return { region, heading, button, cards, cover, halfWidth, halfHeight, amount: 0 };
  });
  let active: PhotoRegion | undefined;
  let nearest: PhotoRegion = 'weddings';
  let highlighted: number | undefined;
  const details = new Map<number, { image: HTMLImageElement; ready: boolean }>();
  const failedDetails = new Set<number>();

  function releaseDetail(index: number, image: HTMLImageElement) {
    image.remove();
    image.removeAttribute('src');
    renderer?.releaseTexture(image);
    details.delete(index);
  }

  function loadDetail(index: number) {
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.draggable = false;
    const detail = { image, ready: false };
    details.set(index, detail);
    image.src = photoOrbitWorks[index].src;
    image.decode().then(() => {
      if (details.get(index) !== detail) return;
      detail.ready = true;
      invalidate();
    }, () => {
      if (details.get(index) !== detail) return;
      failedDetails.add(index);
      releaseDetail(index, image);
      invalidate();
    });
    return detail;
  }

  function updateDetails(visible: VisiblePrint[]) {
    const wanted = visible.filter(tile => tile.detailPriority > 0 && !failedDetails.has(tile.index))
      .sort((a, b) => b.detailPriority - a.detailPriority).slice(0, maxDetailedPrints);
    for (const [index, detail] of details) {
      // Let an in-flight request finish once, even if a drag takes it offscreen.
      if (detail.ready && !wanted.some(tile => tile.index === index)) releaseDetail(index, detail.image);
    }
    for (const tile of wanted) {
      let detail = details.get(tile.index);
      if (!detail) {
        if (details.size >= maxDetailedPrints) continue;
        detail = loadDetail(tile.index);
      }
      if (!detail.ready) continue;
      // Both renderers keep the thumbnail until the larger source is ready.
      if (!detail.image.parentNode) tile.patch.image.after(detail.image);
      tile.patch.image = detail.image;
      tile.patch.textureSize = tile.pixelSize;
    }
  }

  function highlight(index?: number) {
    if (highlighted === index) return false;
    highlighted = index;
    return true;
  }

  function activate(id?: PhotoRegion) {
    if (active === id) return;
    active = id;
    highlight();
    for (const group of regions) {
      const selected = group.region.id === id;
      group.button.setAttribute('aria-expanded', String(selected));
      for (const card of group.cards) {
        card.el.tabIndex = selected ? 0 : -1;
        if (selected) card.el.hidden = false;
      }
    }
  }

  function advance(dt: number) {
    let moving = false;
    const decay = Math.exp(-hoverFrequency * dt);
    for (const group of regions) {
      const goal = group.region.id === active ? 1 : 0;
      if (group.amount !== goal) {
        group.amount = still ? goal : unit(group.amount + (goal ? dt / 460 : -dt / 380));
        moving ||= group.amount !== goal;
      }
      for (const card of group.cards) {
        const target = card.index === highlighted ? 1 : 0;
        if (card.hover === target && card.hoverSpeed === 0) continue;
        // Carry velocity through an interrupted hover so reversing mid-lift stays smooth.
        const offset = card.hover - target;
        const slope = card.hoverSpeed + hoverFrequency * offset;
        card.hover = target + (offset + slope * dt) * decay;
        card.hoverSpeed = (card.hoverSpeed - hoverFrequency * slope * dt) * decay;
        if (still || (Math.abs(card.hover - target) < .001 && Math.abs(card.hoverSpeed) < .00002)) {
          card.hover = target;
          card.hoverSpeed = 0;
        } else moving = true;
      }
    }
    return moving;
  }

  function paint(f: Frame) {
    let front = -2;
    const mostOpen = Math.max(...regions.map(group => group.amount));
    const visible: VisiblePrint[] = [];
    const density = photoSurfaceDensity(f.width, f.height);
    for (const g of regions) {
      const { normal: n, across: e, down: d } = regionFrame(g.region.longitude, g.region.latitude, f.yaw, f.pitch);
      if (n.z > front) { front = n.z; nearest = g.region.id; }
      const selected = g.region.id === active;
      const background = smooth(mostOpen - g.amount);
      const bounds = emptyBounds();
      for (const c of g.cards) {
        const { el, site } = c;
        el.toggleAttribute('data-highlighted', highlighted === c.index);
        const stack = site.stack;
        const lag = site.order / Math.max(1, g.cards.length - 1) * .13;
        const unfold = smooth((g.amount - lag) / (1 - lag));
        if (!stack.layer && !selected && unfold <= .012) {
          if (c.light) c.light.hidden = true;
          el.hidden = true; el.dataset.visible = 'false'; el.tabIndex = -1; continue;
        }

        // Every photo is a rectangular UV window on the same geographic chart.
        // On opening, the windows fan out along the curved shell, including at the poles.
        // The lead print catches the light first; the backing prints follow during approach.
        const emergenceDelay = (3 - stack.layer) * .065 + lag * .35;
        const reveal = smooth((f.approach - emergenceDelay) / .70);
        const east = mix(c.stackX + f.gather * c.local.x * .58, c.local.x * galleryScale, unfold);
        const south = mix(c.stackY + f.gather * c.local.y * .58, c.local.y * galleryScale, unfold);
        const normal = { x: n.x + e.x * east + d.x * south, y: n.y + e.y * east + d.y * south,
          z: n.z + e.z * east + d.z * south };
        const roll = stack.rotation * (1 - unfold) * Math.PI / 180;
        const cos = Math.cos(roll), sin = Math.sin(roll);
        const depth = normal.z / Math.hypot(normal.x, normal.y, normal.z);
        const size = .40 * stack.size;
        const growth = (.08 + .92 * reveal) / 2;
        const halfWidth = growth * mix(size * Math.sqrt(stack.aspect), galleryScale * c.width, unfold);
        const halfHeight = growth * mix(size / Math.sqrt(stack.aspect), galleryScale * c.height, unfold);
        const lift = shellRadius * mix(1 + .012 * stack.layer, site.altitude, unfold);
        const opacity = reveal * (stack.layer ? 1 : smooth(unfold / .55)) * (1 - .63 * background);
        const hover = c.hover * unfold;
        const patch: PhotoPatch = {
          normal, across: { x: e.x * cos + d.x * sin, y: e.y * cos + d.y * sin, z: e.z * cos + d.z * sin },
          down: { x: d.x * cos - e.x * sin, y: d.y * cos - e.y * sin, z: d.z * cos - e.z * sin },
          radius: f.radius * mix(PHOTO_GLOBE_RADIUS, lift, reveal), halfWidth, halfHeight, image: c.image,
          opacity, brightness: .72 + .28 * Math.sqrt(unit(depth)) + .045 * hover, aspect: halfWidth / halfHeight,
        };
        const restingBox = photoFootprint(patch, f.x, f.y);
        patch.hover = hover;
        // The entire lifted print, including the newly revealed edges, receives clicks.
        const box = hover > 0 ? photoFootprint(patch, f.x, f.y) : restingBox;
        if (!box || box.right < 0 || box.left > f.width || box.bottom < 0 || box.top > f.height) {
          if (c.light) c.light.hidden = true;
          el.hidden = true; el.dataset.visible = 'false'; el.tabIndex = -1; continue;
        }
        el.hidden = false; el.dataset.visible = 'true';
        if (!c.image.hasAttribute('src')) c.image.src = c.work.thumb;
        const readable = selected && g.amount >= .45;
        el.tabIndex = selected ? 0 : -1;
        el.toggleAttribute('data-open', readable);
        el.style.pointerEvents = (!stack.layer && unfold < .06) || opacity < .04 ? 'none' : '';
        el.style.opacity = String(opacity);
        const order = (selected ? 100 : g.amount > 0 ? 60 : 20) + stack.layer * 7 + Math.round(6 * depth)
          + (hover > .001 ? 30 : 0) + (highlighted === c.index ? 30 : 0);
        el.style.zIndex = String(order);
        el.style.setProperty('--print-light', String(patch.brightness));
        el.style.width = (box.right - box.left) + 'px'; el.style.height = (box.bottom - box.top) + 'px';
        el.style.transform = `translate3d(${box.left}px,${box.top}px,0)`;
        el.style.clipPath = box.clip;
        if (c.light) {
          c.light.hidden = false;
          c.light.style.left = (box.left + box.right) / 2 + 'px';
          c.light.style.top = (box.top + box.bottom) / 2 + 'px';
          c.light.style.width = (box.right - box.left) * 1.65 + 'px';
          c.light.style.height = (box.bottom - box.top) * 1.85 + 'px';
          c.light.style.opacity = String(opacity * (hover ? .8 : .55));
        }
        const pixelSize = Math.max(box.right - box.left, box.bottom - box.top) * density;
        const threshold = thumbnailLongEdge * (details.has(c.index) ? .95 : 1.12);
        const visibleArea = (Math.min(box.right, f.width) - Math.max(box.left, 0))
          * (Math.min(box.bottom, f.height) - Math.max(box.top, 0));
        // Keep the overview and the mostly occluded backs of stacks inexpensive.
        const needsDetail = f.zoom > 1.01 && (stack.layer === 3 || unfold > .8) && opacity > .25
          && pixelSize > threshold && Math.max(c.work.width, c.work.height) > thumbnailLongEdge;
        const detailPriority = needsDetail ? visibleArea * (highlighted === c.index ? 2 : 1) : 0;
        visible.push({ patch, button: el, index: c.index, order, detailPriority, pixelSize });
        if (opacity > .02 && restingBox) include(bounds, restingBox);
      }

      const centerX = (bounds.left + bounds.right) / 2;
      // In landscape, short stages pack the two side stacks close together.
      const separation = f.height < 500 && f.width > f.height ? 1.55 : 1;
      const labelX = fit(f.x + (centerX - f.x) * separation, 60, f.width - 60);
      const labelY = fit(bounds.top - 20, f.top + 13, f.bottom - 15);
      const stack = g.cover.site.stack;
      const stackDepth = projectPhoto(stack.longitude, stack.latitude, f.yaw, f.pitch).z;
      g.heading.hidden = !Number.isFinite(bounds.top) || f.approach < .35 || stackDepth < -.055 ||
        bounds.top > f.bottom || bounds.bottom < f.top;
      if (!g.heading.hidden) {
        // A long label can exceed the old 60px margin. Its own width is
        // available to CSS transforms without a layout read on every orbit frame.
        g.heading.style.transform = `translate(clamp(8px, calc(${labelX}px - 50%), calc(${f.width - 8}px - 100%)), -50%)`;
        g.heading.style.top = labelY + 'px';
        g.heading.style.opacity = String(smooth((f.approach - .35) / .48) * smooth((stackDepth + .055) / .24) * (1 - .52 * background));
        g.heading.style.zIndex = selected ? '140' : '48';
      }
    }
    updateDetails(visible);
    visible.sort((a, b) => a.order - b.order);
    const mapped = renderer?.draw(f.width, f.height, f.x, f.y, visible.map(tile => tile.patch));
    for (const tile of visible) {
      tile.button.toggleAttribute('data-mapped', !!mapped && renderer!.hasTexture(tile.patch.image));
    }
  }

  function focusZoom(id: PhotoRegion, width: number, height: number, radius: number) {
    const group = regions.find(g => g.region.id === id)!;
    const projectedSpan = (half: number) => 2 * shellRadius * radius * half / Math.hypot(1, half);
    return Math.min(2.45, width * .9 / projectedSpan(group.halfWidth), (height - 60) * .91 / projectedSpan(group.halfHeight));
  }
  function dispose() {
    for (const [index, detail] of details) releaseDetail(index, detail.image);
    renderer?.dispose();
  }
  return { activate, highlight, advance, paint, focusZoom, dispose,
    get active() { return active; }, get nearest() { return nearest; } };
}
