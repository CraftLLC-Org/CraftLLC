/**
 * Snow on page elements: controls, images, cards and other visible surfaces
 * each get their own thin drift and snow pile, with the
 * same Claude snowball and snowman physics as the main card.
 */
import { clamp } from './math.js';
import { ComposerDrift, SnowPile } from './snow-drift.js';
import { ballRadius, InteractiveSnowController, combineBoxSnowProfile } from './snowman-physics.js';
import {
  drawDriftCrumbs,
  drawPlopAccessories,
  drawSnowballsAndSnowmen,
  SnowSheetRenderer,
} from './render-2d.js';

const MAX_SURFACES = 14;
const RESCAN_MS = 600;
const SHEET_SCALE = 1;
const FLAKE_DEPOSIT_DEPTH = 1.4;
const FLAKE_DEPOSIT_PILE_STAGE = 0.55;
const FLAKE_DEPOSIT_RADIUS = 10;
const FLAKE_DEPOSIT_SPREAD = 5;
const FAR_POINT = { x: -9999, z: 1000 };
const CLIP_SELECTOR = 'header, noscript';

function elementPileTargetHeight(x, width, stageNorm) {
  const edgeFactor = clamp(Math.min(x, width - 1 - x) / 14, 0, 1);
  const softEdge = edgeFactor * edgeFactor * (3 - 2 * edgeFactor);
  return 40 * stageNorm ** 0.8 * softEdge;
}

const CANDIDATE_SELECTOR = [
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'img',
  '.card',
  'footer',
].join(',');

function weightOf(el) {
  const tag = el.tagName;
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return 5;
  if (el.classList.contains('card')) return 4;
  const rect = el.getBoundingClientRect();
  if (rect.width >= (el.ownerDocument.documentElement.clientWidth || 0) * 0.5 && rect.height >= 100) return 3;
  if (tag === 'IMG') return 2;
  return 1;
}

export class ElementSnowSurfaces {
  constructor({ doc, win, accumulation }) {
    this.doc = doc;
    this.win = win;
    this.accumulation = accumulation;
    this.surfaces = [];
    this.byEl = new Map();
    this.active = null;
    this.lastScan = -Infinity;
  }

  count() {
    return this.surfaces.length;
  }

  ballCount() {
    return this.surfaces.reduce((sum, s) => sum + s.controller.balls.all.length, 0);
  }

  hasBalls() {
    return this.surfaces.some((s) => s.controller.balls.all.length > 0);
  }

  hasChanged() {
    return this.surfaces.some((surface) =>
      surface.sheet.hasChanged(surface.profile, {
        boxFloor: surface.drift.floor,
        sheetScale: SHEET_SCALE,
      })
    );
  }

  isUnderOverlay(el) {
    const { doc, win } = this;
    for (let p = el.parentElement; p && p !== doc.body; p = p.parentElement) {
      const style = win.getComputedStyle(p);
      if (style.position === 'fixed' || style.position === 'absolute') {
        const z = parseInt(style.zIndex, 10);
        if (Number.isFinite(z) && z > 3) return true;
        if (style.position === 'fixed' && p.getBoundingClientRect().height >= win.innerHeight * 0.9) {
          return true;
        }
      }
    }
    return false;
  }

  computeHeadroom(rect, obstacles) {
    let ceiling = 0;
    for (const r of obstacles?.content ?? []) {
      if (r.bottom > rect.top + 1) continue;
      if (r.right <= rect.left + 4 || r.left >= rect.right - 4) continue;
      if (r.bottom > ceiling) ceiling = r.bottom;
    }
    return clamp(rect.top - ceiling - 2, 4, 120);
  }

  createSurface(el, rect, headroom) {
    const { win } = this;
    const widthPx = Math.max(40, Math.floor(rect.width));
    const cornerRadius = parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0;
    const drift = new ComposerDrift(widthPx, cornerRadius, 0);
    const baseFullDepth = drift.fullDepth.slice();
    const driftFactor = clamp((headroom - 2) / 10, 0.3, 1);
    for (let i = 0; i < drift.width; i++) {
      const full = baseFullDepth[i] * driftFactor;
      const depth = Math.min(drift.depth[i] * driftFactor, full);
      drift.fullDepth[i] = full;
      drift.depth[i] = depth;
      drift.mass[i] = depth;
    }

    const pile = new SnowPile(
      drift.width,
      (x, stage) => elementPileTargetHeight(x, drift.width, stage),
      null
    );
    const controller = new InteractiveSnowController(drift, pile);
    const room = Math.max(0, headroom - 6 - driftFactor * 10);
    pile.scaleToward(() => clamp(room / pile.peak(), 0, 1), 10, 10);

    const surface = {
      el,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      baseFullDepth,
      driftFactor,
      headroom,
      signature: `${Math.floor(rect.width)}`,
      drift,
      pile,
      controller,
      sheet: new SnowSheetRenderer(),
      profile: combineBoxSnowProfile(controller, pile),
      inView: true,
    };
    return surface;
  }

  applyDriftFactor(surface, headroom) {
    surface.headroom = headroom;
    const factor = clamp((headroom - 2) / 10, 0.3, 1);
    if (Math.abs(factor - surface.driftFactor) <= 0.06) return;
    surface.driftFactor = factor;
    const { drift } = surface;
    for (let i = 0; i < drift.width; i++) {
      const full = surface.baseFullDepth[i] * factor;
      drift.fullDepth[i] = full;
      if (drift.depth[i] > full) drift.depth[i] = full;
      if (drift.mass[i] > drift.depth[i]) drift.mass[i] = drift.depth[i];
    }
  }

  reshape(surface, rect, signature) {
    const { win } = this;
    const widthPx = Math.max(40, Math.floor(rect.width));
    const cornerRadius = parseFloat(win.getComputedStyle(surface.el).borderTopLeftRadius) || 0;
    const nextDrift = new ComposerDrift(widthPx, cornerRadius, 0);
    const baseFullDepth = nextDrift.fullDepth.slice();
    const factor = surface.driftFactor;
    for (let i = 0; i < nextDrift.width; i++) {
      const full = baseFullDepth[i] * factor;
      const depth = Math.min(nextDrift.depth[i], full);
      nextDrift.fullDepth[i] = full;
      nextDrift.depth[i] = depth;
      nextDrift.mass[i] = depth;
    }

    const nextPile = new SnowPile(
      nextDrift.width,
      (x, stage) => elementPileTargetHeight(x, nextDrift.width, stage),
      surface.pile
    );
    const prevBalls = surface.controller.balls;
    const nextController = new InteractiveSnowController(nextDrift, nextPile);
    nextController.balls.takeFrom(prevBalls);

    surface.drift = nextDrift;
    surface.pile = nextPile;
    surface.controller = nextController;
    surface.baseFullDepth = baseFullDepth;
    surface.signature = signature;
    surface.sheet = new SnowSheetRenderer();
    surface.profile = combineBoxSnowProfile(nextController, nextPile);
    if (this.active === surface) nextController.point(FAR_POINT, true);
  }

  rescan(obstacles, stageRect) {
    const { doc, win } = this;
    const vw = stageRect.width;
    const vh = stageRect.height;
    const vcy = vh / 2;
    const infos = [];

    for (const el of doc.querySelectorAll(CANDIDATE_SELECTOR)) {
      if (!(el instanceof win.Element)) continue;
      if (el.closest(CLIP_SELECTOR)) continue;
      const style = win.getComputedStyle(el);
      if (style.display === 'none' || style.visibility !== 'visible' || style.opacity === '0') {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 70 || rect.height < 16) continue;
      if (rect.bottom <= -160 || rect.top >= vh + 160) continue;
      if (rect.right <= 0 || rect.left >= vw) continue;
      if (this.isUnderOverlay(el)) continue;

      infos.push({
        el,
        rect,
        weight: weightOf(el),
        inView: rect.bottom > 0 && rect.top < vh,
        dist: Math.abs(rect.top + rect.height / 2 - vcy),
      });
    }

    infos.sort(
      (a, b) => Number(b.inView) - Number(a.inView) || b.weight - a.weight || a.dist - b.dist
    );
    const selected = infos.slice(0, MAX_SURFACES);
    const selectedEls = new Set(selected.map((info) => info.el));

    for (const surface of [...this.surfaces]) {
      if (selectedEls.has(surface.el)) continue;
      this.surfaces.splice(this.surfaces.indexOf(surface), 1);
      if (this.active === surface) this.active = null;
    }

    for (const [el, surface] of this.byEl) {
      const style = el.isConnected ? win.getComputedStyle(el) : null;
      if (
        !style ||
        style.display === 'none' ||
        style.visibility !== 'visible' ||
        this.isUnderOverlay(el)
      ) {
        this.byEl.delete(el);
        const index = this.surfaces.indexOf(surface);
        if (index !== -1) this.surfaces.splice(index, 1);
        if (this.active === surface) this.active = null;
      }
    }

    for (const info of selected) {
      const headroom = this.computeHeadroom(info.rect, obstacles);
      let surface = this.byEl.get(info.el);
      if (!surface) {
        surface = this.createSurface(info.el, info.rect, headroom);
        this.byEl.set(info.el, surface);
      }
      if (!this.surfaces.includes(surface)) {
        this.surfaces.push(surface);
      }
      this.applyDriftFactor(surface, headroom);
    }
    this.surfaces.sort((a, b) => a.top - b.top);
  }

  refreshRects() {
    const { win } = this;
    for (const surface of this.surfaces) {
      const rect = surface.el.getBoundingClientRect();
      surface.left = rect.left;
      surface.top = rect.top;
      surface.width = rect.width;
      surface.height = rect.height;
      surface.inView =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > -40 &&
        rect.top < win.innerHeight + 40 &&
        rect.right > 0 &&
        rect.left < win.innerWidth;
      if (rect.width < 40) continue;
      const signature = `${Math.floor(rect.width)}`;
      if (signature !== surface.signature) this.reshape(surface, rect, signature);
    }
  }

  step(dt, obstacles, stageRect, now) {
    if (now - this.lastScan > RESCAN_MS) {
      this.lastScan = now;
      this.rescan(obstacles, stageRect);
    }
    this.refreshRects();

    let activeMotion = false;
    const previousPositions = new Map();
    for (const surface of this.surfaces) {
      if (!surface.inView || surface.width < 40) continue;
      const { drift, pile, controller } = surface;
      for (const ball of controller.balls.all) {
        previousPositions.set(ball, {
          x: surface.left + 3 + ball.x,
          y: surface.top - ball.z,
        });
      }
      const room = Math.max(0, surface.headroom - 6 - surface.driftFactor * 10);
      pile.scaleToward(() => clamp(room / pile.peak(), 0, 1), dt, 10);
      const prevPile = pile.depth.slice();
      controller.balls.sinkWithPile(prevPile);
      pile.caveIn(Math.min(dt, 1 / 30), (x, dropped, topZ, span) => {
        this.accumulation.throwGrains(
          dropped,
          { x: surface.left + 3 + x, y: surface.top - 7 - topZ },
          span
        );
      });
      const moving = controller.step(dt, 0);
      activeMotion ||= moving;
      for (const ball of controller.balls.all) {
        this.resolveBallCollisions(surface, ball, previousPositions.get(ball));
      }
      surface.profile = combineBoxSnowProfile(controller, pile);
    }
    return activeMotion;
  }

  catchFlake(x, previousY, y) {
    let landedOn = null;
    let landingHeight = -Infinity;
    for (const surface of this.surfaces) {
      if (!surface.inView || surface.width < 40 || x < surface.left + 3 || x >= surface.left + 3 + surface.drift.width) {
        continue;
      }
      const localX = Math.round(x - surface.left - 3);
      const snowTop = surface.profile[localX] ?? 0;
      const collisionY = surface.top - snowTop;
      if (previousY <= collisionY && y >= collisionY && collisionY > landingHeight) {
        landedOn = { surface, localX };
        landingHeight = collisionY;
      }
    }
    if (!landedOn) return false;

    const { surface, localX } = landedOn;
    // Spread each impact across a broad patch so independent flakes build a
    // continuous layer instead of producing narrow peaks. Keep the deep pile
    // contribution moderate so it grows beyond the drift cap without spikes.
    for (let offset = -FLAKE_DEPOSIT_RADIUS; offset <= FLAKE_DEPOSIT_RADIUS; offset += 1) {
      const x = localX + offset;
      if (x < 0 || x >= surface.pile.width) continue;
      const weight = Math.exp(-0.5 * (offset / FLAKE_DEPOSIT_SPREAD) ** 2);
      const availableDepth = Math.max(0, surface.drift.fullDepth[x] - surface.drift.depth[x]);
      surface.drift.add(
        x,
        Math.min(availableDepth, FLAKE_DEPOSIT_DEPTH * weight),
        1.2
      );
      surface.pile.stage[x] = Math.min(
        32,
        surface.pile.stage[x] + FLAKE_DEPOSIT_PILE_STAGE * weight
      );
    }
    surface.pile.grow(0);
    surface.profile = combineBoxSnowProfile(surface.controller, surface.pile);
    return true;
  }

  hitTest(pt) {
    let ballOwner = null;
    let nearestBall = Infinity;
    for (const surface of this.surfaces) {
      if (!surface.inView) continue;
      for (const ball of surface.controller.balls.all) {
        if (!ball.mass) continue;
        const x = surface.left + 3 + ball.x;
        const y = surface.top - ball.z;
        const distance = Math.hypot(pt.x - x, pt.y - y);
        if (distance <= ballRadius(ball) + 14 && distance < nearestBall) {
          ballOwner = surface;
          nearestBall = distance;
        }
      }
    }
    if (ballOwner) return ballOwner;

    let best = null;
    let bestScore = Infinity;
    for (const surface of this.surfaces) {
      if (!surface.inView || surface.width < 40) continue;
      const lx = pt.x - (surface.left + 3);
      if (lx < -14 || lx > surface.drift.width + 14) continue;
      const lz = surface.top - pt.y;
      if (lz < -6 || lz > 140) continue;
      const idx = clamp(Math.round(lx), 0, surface.profile.length - 1);
      const snowTop = surface.profile[idx] ?? 0;
      if (snowTop < 0.3 && surface.controller.balls.all.length === 0) continue;
      const bandTop = Math.max(4, snowTop);
      if (lz > Math.max(24, bandTop + 30)) continue;
      const score =
        (lz >= -4 && lz <= bandTop + 6
          ? 0
          : Math.min(Math.abs(lz + 4), Math.abs(lz - bandTop - 6))) +
        Math.abs(lz - bandTop * 0.5) * 0.01;
      if (score < bestScore) {
        bestScore = score;
        best = surface;
      }
    }
    return best;
  }

  setActive(surface, pt, reset) {
    if (this.active !== surface) {
      if (this.active) this.active.controller.point(FAR_POINT, false);
      this.active = surface;
      reset = true;
    }
    surface.controller.point(
      { x: pt.x - (surface.left + 3), z: surface.top - pt.y },
      reset
    );
  }

  resolveBallCollisions(owner, ball, previous) {
    const radius = ballRadius(ball);
    let x = owner.left + 3 + ball.x;
    let y = owner.top - ball.z;
    const prevX = previous?.x ?? x;
    const prevY = previous?.y ?? y;

    for (const surface of this.surfaces) {
      if (!surface.inView || surface.width < 40 || surface.height < 1) continue;
      const left = surface.left - radius;
      const right = surface.left + surface.width + radius;
      const top = surface.top - radius - 0.5;
      const bottom = surface.top + surface.height + radius;
      if (x <= left || x >= right || y <= top || y >= bottom) continue;

      if (prevY <= top && y > top) {
        y = top;
        if (ball.vz < 0) ball.vz = 0;
        ball.grounded = true;
      } else if (prevY >= bottom && y < bottom) {
        y = bottom;
        if (ball.vz > 0) ball.vz = 0;
        ball.grounded = true;
      } else if (prevX <= left && x > left) {
        x = left;
        if (ball.vx > 0) ball.vx = 0;
        ball.grounded = false;
      } else if (prevX >= right && x < right) {
        x = right;
        if (ball.vx < 0) ball.vx = 0;
        ball.grounded = false;
      } else {
        const exits = [
          { distance: Math.abs(x - left), x: left, y, axis: 'x', sign: -1 },
          { distance: Math.abs(right - x), x: right, y, axis: 'x', sign: 1 },
          { distance: Math.abs(y - top), x, y: top, axis: 'y', sign: -1 },
          { distance: Math.abs(bottom - y), x, y: bottom, axis: 'y', sign: 1 },
        ].sort((a, b) => a.distance - b.distance);
        const exit = exits[0];
        x = exit.x;
        y = exit.y;
        if (exit.axis === 'x') ball.vx = 0;
        else ball.vz = 0;
        ball.grounded = exit.axis === 'y' && exit.sign === -1;
      }
    }

    ball.x = x - owner.left - 3;
    ball.z = owner.top - y;
  }

  clearActive() {
    if (!this.active) return;
    this.active.controller.point(FAR_POINT, true);
    this.active = null;
  }

  holdingSurface() {
    return this.surfaces.find((s) => s.controller.balls.held) ?? null;
  }

  canGrab() {
    return Boolean(this.active && this.active.inView && this.active.controller.canGrab());
  }

  grab() {
    if (this.active) this.active.controller.grab();
  }

  releaseGrab() {
    for (const surface of this.surfaces) {
      if (surface.controller.balls.held) surface.controller.balls.drop();
    }
  }

  holdBall(ball) {
    if (this.active) this.active.controller.balls.hold(ball);
  }

  ballUnderFinger() {
    return this.active ? this.active.controller.ballUnderFinger() : null;
  }

  digActive(prevScreenX, pt) {
    const surface = this.active;
    if (!surface) return;
    const originX = surface.left + 3;
    const curLocal = pt.x - originX;
    const prevLocal = prevScreenX - originX;
    const pushed = surface.controller.balls.pushed?.x;
    surface.pile.dig(
      Math.min(Math.min(prevLocal, curLocal), pushed ?? Infinity),
      Math.max(Math.max(prevLocal, curLocal), pushed ?? -Infinity),
      surface.top - pt.y + (pushed === undefined ? 0 : 14)
    );
  }

  draw(ctx, assets) {
    for (const surface of this.surfaces) {
      if (!surface.inView || surface.width < 40 || !surface.profile.length) continue;
      const opts = { boxFloor: surface.drift.floor, sheetScale: SHEET_SCALE };
      ctx.save();
      ctx.transform(1, 0, 0, -1, surface.left + 3, surface.top);
      drawDriftCrumbs(ctx, assets.look.spray, surface.controller);
      drawSnowballsAndSnowmen(ctx, assets, surface.controller);
      surface.sheet.draw(ctx, assets, surface.profile, opts);
      drawPlopAccessories(ctx, surface.controller.balls.plops);
      ctx.restore();
    }
  }

  addSnow(fraction = 0.35) {
    for (const surface of this.surfaces) {
      surface.drift.buildUp(120);
      surface.pile.grow(clamp(fraction, 0, 1));
    }
  }

  clearSnow() {
    this.releaseGrab();
    this.active = null;
    for (const surface of this.surfaces) {
      const { drift, pile, controller } = surface;
      drift.depth.fill(0);
      drift.mass.fill(0);
      drift.loose.fill(0);
      drift.crumbs = [];
      pile.stage.fill(0);
      pile.cutTo.fill(Infinity);
      pile.fallSpeed.fill(0);
      pile.grow(0);
      controller.bank.clear();
      controller.point(FAR_POINT, true);
      controller.balls.all = [];
      controller.balls.plops = [];
      surface.sheet = new SnowSheetRenderer();
    }
  }

  destroy() {
    this.clearActive();
    this.surfaces = [];
    this.byEl.clear();
  }
}
