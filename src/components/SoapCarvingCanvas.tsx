import { useCallback, useEffect, useRef, useState } from 'react';
import { asmrAudio, triggerHaptic } from '../engine/asmrAudio';
import type { CarveMode, SoapItem } from '../types/soap';

interface SoapCarvingCanvasProps {
  soap: SoapItem;
  mode: CarveMode;
  soundEnabled: boolean;
  hapticEnabled: boolean;
  resetToken: number;
  onProgressChange: (percent: number, slicesCount: number) => void;
  onBarComplete: (slicesCount: number, durationSeconds: number) => void;
}

const COLS = 6;
const ROWS = 8;
const MAX_LAYERS = 3;
const TOTAL_UNITS = COLS * ROWS * MAX_LAYERS;

interface ShavingParticle {
  kind: 'ribbon' | 'cube' | 'crumb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  curl: number;
  color: string;
  sideColor: string;
  bornAt: number;
  lifeMs: number;
}

interface FleckSeed {
  col: number;
  row: number;
  ox: number;
  oy: number;
  r: number;
}

function createFleckSeeds(): FleckSeed[] {
  const seeds: FleckSeed[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // 2 deterministic botanical flecks per cell
      const h1 = ((r * 13 + c * 7) % 10) / 10;
      const h2 = ((r * 5 + c * 17) % 10) / 10;
      seeds.push({
        col: c,
        row: r,
        ox: 0.2 + h1 * 0.6,
        oy: 0.2 + h2 * 0.6,
        r: 1.4 + ((r + c) % 3) * 0.55,
      });
    }
  }
  return seeds;
}

const FLECK_SEEDS = createFleckSeeds();

function drawRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function SoapCarvingCanvas({
  soap,
  mode,
  soundEnabled,
  hapticEnabled,
  resetToken,
  onProgressChange,
  onBarComplete,
}: SoapCarvingCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Mutable high-frequency physics state stored in refs for silky 60fps
  const gridRef = useRef<number[][]>([]);
  const particlesRef = useRef<ShavingParticle[]>([]);
  const draggingRef = useRef(false);
  const pointerRef = useRef<{ x: number; y: number; prevX: number; prevY: number }>({
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
  });
  const carvedThisStrokeRef = useRef<Set<string>>(new Set());
  const slicesCountRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const soapRectRef = useRef({ x: 0, y: 0, w: 0, h: 0, cellW: 0, cellH: 0 });
  const shakeTimerRef = useRef<number | null>(null);

  const [isShaking, setIsShaking] = useState(false);
  const [hasTouched, setHasTouched] = useState(false);

  const initGrid = useCallback(() => {
    const next: number[][] = [];
    for (let r = 0; r < ROWS; r++) {
      const row: number[] = [];
      for (let c = 0; c < COLS; c++) {
        row.push(MAX_LAYERS);
      }
      next.push(row);
    }
    gridRef.current = next;
    particlesRef.current = [];
    slicesCountRef.current = 0;
    startedAtRef.current = null;
    completedRef.current = false;
    carvedThisStrokeRef.current.clear();
    setHasTouched(false);
    onProgressChange(0, 0);
  }, [onProgressChange]);

  // Reset soap block whenever soap flavor or resetToken changes
  useEffect(() => {
    initGrid();
  }, [soap.id, resetToken, initGrid]);

  const triggerMicroShake = useCallback(() => {
    if (!hapticEnabled) return;
    setIsShaking(true);
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
    }
    shakeTimerRef.current = window.setTimeout(() => {
      setIsShaking(false);
    }, 100);
  }, [hapticEnabled]);

  const computeProgress = useCallback(() => {
    let remaining = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        remaining += gridRef.current[r]?.[c] ?? 0;
      }
    }
    const carved = TOTAL_UNITS - remaining;
    return Math.min(100, Math.round((carved / TOTAL_UNITS) * 100));
  }, []);

  const spawnParticles = useCallback(
    (x: number, y: number, vxDir: number, vyDir: number, kind: CarveMode) => {
      const now = performance.now();
      if (kind === 'ribbon') {
        // 1 curling ribbon + 2 fine crumbs
        particlesRef.current.push({
          kind: 'ribbon',
          x,
          y,
          vx: vxDir * 45 + (Math.random() - 0.5) * 70,
          vy: -75 - Math.random() * 55 + vyDir * 20,
          angle: (Math.random() - 0.5) * 1.4,
          vAngle: (Math.random() > 0.5 ? 1 : -1) * (2.6 + Math.random() * 2.4),
          size: 13 + Math.random() * 7,
          curl: 0.8 + Math.random() * 0.65,
          color: soap.shavingColor,
          sideColor: soap.sideColor,
          bornAt: now,
          lifeMs: 1750,
        });
        for (let i = 0; i < 2; i++) {
          particlesRef.current.push({
            kind: 'crumb',
            x: x + (Math.random() - 0.5) * 14,
            y: y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 95,
            vy: -45 - Math.random() * 50,
            angle: Math.random() * Math.PI,
            vAngle: (Math.random() - 0.5) * 6,
            size: 3 + Math.random() * 2.5,
            curl: 0,
            color: soap.topHighlight,
            sideColor: soap.sideColor,
            bornAt: now,
            lifeMs: 1100,
          });
        }
      } else {
        // 3 crisp isometric mini soap cubes bursting off cleanly!
        for (let i = 0; i < 3; i++) {
          particlesRef.current.push({
            kind: 'cube',
            x: x + (Math.random() - 0.5) * 18,
            y: y + (Math.random() - 0.5) * 14,
            vx: vxDir * 35 + (Math.random() - 0.5) * 130,
            vy: -95 - Math.random() * 85,
            angle: (Math.random() - 0.5) * 0.8,
            vAngle: (Math.random() - 0.5) * 7,
            size: 11 + Math.random() * 4.5,
            curl: 0,
            color: i === 0 ? soap.topHighlight : soap.baseColor,
            sideColor: soap.sideColor,
            bornAt: now,
            lifeMs: 1650,
          });
        }
      }

      // Cap total particles for guaranteed 60fps on low-end phones
      if (particlesRef.current.length > 90) {
        particlesRef.current.splice(0, particlesRef.current.length - 90);
      }
    },
    [soap]
  );

  const carveAtPoint = useCallback(
    (x: number, y: number, dx: number, dy: number) => {
      if (completedRef.current) return;
      const rect = soapRectRef.current;
      if (rect.w <= 0) return;

      const relX = x - rect.x;
      const relY = y - rect.y;
      if (relX < -10 || relX > rect.w + 10 || relY < -14 || relY > rect.h + 18) {
        return;
      }

      const centerCol = Math.floor(relX / rect.cellW);
      const centerRow = Math.floor(relY / rect.cellH);
      const speed = Math.hypot(dx, dy) / 14;

      // Carve a slightly generous blade footprint (1 cell + horizontal neighbor in ribbon mode)
      const targets: [number, number][] = [[centerRow, centerCol]];
      if (mode === 'ribbon') {
        if (centerCol + 1 < COLS && (relX % rect.cellW) > rect.cellW * 0.45) {
          targets.push([centerRow, centerCol + 1]);
        } else if (centerCol - 1 >= 0 && (relX % rect.cellW) < rect.cellW * 0.55) {
          targets.push([centerRow, centerCol - 1]);
        }
      }

      let carvedAny = false;
      for (const [r, c] of targets) {
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
        const key = `${r},${c}`;
        if (carvedThisStrokeRef.current.has(key)) continue;

        const currentLayer = gridRef.current[r][c];
        if (currentLayer <= 0) continue;

        // Cube mode pops deeper crisp chunks (1-2 layers), ribbon shaves sleek 1 layer
        const shaveAmount = mode === 'cube' ? Math.min(currentLayer, 2) : 1;
        gridRef.current[r][c] = Math.max(0, currentLayer - shaveAmount);
        carvedThisStrokeRef.current.add(key);
        carvedAny = true;

        const cx = rect.x + (c + 0.5) * rect.cellW;
        const cy = rect.y + (r + 0.5) * rect.cellH - currentLayer * 5;
        const normLen = Math.max(1, Math.hypot(dx, dy));
        spawnParticles(cx, cy, dx / normLen, dy / normLen, mode);
      }

      if (carvedAny) {
        if (!startedAtRef.current) {
          startedAtRef.current = Date.now();
        }
        setHasTouched(true);
        slicesCountRef.current += 1;

        if (soundEnabled) {
          if (mode === 'ribbon') {
            asmrAudio.playRibbonShave(speed, soap.crispness);
          } else {
            asmrAudio.playCubeCrunch(soap.crispness, 3);
          }
        }
        triggerHaptic(mode === 'cube' ? 'cube' : 'light', hapticEnabled);
        triggerMicroShake();

        const pct = computeProgress();
        onProgressChange(pct, slicesCountRef.current);

        // Complete cleanly when >= 88% carved so users never hunt tiny leftover corners
        if (pct >= 88 && !completedRef.current) {
          completedRef.current = true;
          // Burst any remaining thin slivers dramatically
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              if (gridRef.current[r][c] > 0) {
                gridRef.current[r][c] = 0;
                const cx = rect.x + (c + 0.5) * rect.cellW;
                const cy = rect.y + (r + 0.5) * rect.cellH;
                spawnParticles(cx, cy, (Math.random() - 0.5) * 2, -0.6, mode);
              }
            }
          }
          onProgressChange(100, slicesCountRef.current);
          if (soundEnabled) {
            asmrAudio.playBarComplete();
          }
          triggerHaptic('complete', hapticEnabled);

          const durationSec = startedAtRef.current
            ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
            : 12;

          window.setTimeout(() => {
            onBarComplete(slicesCountRef.current, durationSec);
          }, 560);
        }
      }
    },
    [
      mode,
      soap.crispness,
      soundEnabled,
      hapticEnabled,
      computeProgress,
      onProgressChange,
      onBarComplete,
      spawnParticles,
      triggerMicroShake,
    ]
  );

  // Main 60fps canvas animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Compute centered soap bar bounds inside wooden cutting tray
      const w = rect.width;
      const h = rect.height;
      const barW = Math.min(w * 0.64, 232);
      const barH = Math.min(h * 0.64, 294);
      const bx = (w - barW) / 2;
      const by = (h - barH) / 2 - 12;

      soapRectRef.current = {
        x: bx,
        y: by,
        w: barW,
        h: barH,
        cellW: barW / COLS,
        cellH: barH / ROWS,
      };
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const w = container.clientWidth;
      const h = container.clientHeight;
      ctx.clearRect(0, 0, w, h);

      // 1. Warm handmade wooden / ceramic stationery tray surface
      const pad = 12;
      drawRoundRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, 22);
      ctx.fillStyle = '#EFE9DE';
      ctx.fill();
      ctx.strokeStyle = '#DFD5C6';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Subtle inner wood/linen border
      drawRoundRectPath(ctx, pad + 9, pad + 9, w - (pad + 9) * 2, h - (pad + 9) * 2, 16);
      ctx.strokeStyle = 'rgba(138, 123, 108, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const sRect = soapRectRef.current;

      // 2. Soft grounding shadow under remaining soap bar
      let intactCount = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if ((gridRef.current[r]?.[c] ?? 0) > 0) intactCount++;
        }
      }

      if (intactCount > 0) {
        ctx.fillStyle = 'rgba(72, 58, 44, 0.085)';
        drawRoundRectPath(ctx, sRect.x + 6, sRect.y + 18, sRect.w, sRect.h + 10, 18);
        ctx.fill();
      }

      // 3. Render 2.5D layered soap grid (back-to-front row order for true depth!)
      const layerStep = 8;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const layers = gridRef.current[r]?.[c] ?? 0;
          if (layers <= 0) continue;

          const cx = sRect.x + c * sRect.cellW;
          const cy = sRect.y + r * sRect.cellH;
          const cw = sRect.cellW + 0.6; // overlap subpixel cleanly
          const ch = sRect.cellH + 0.6;
          const liftY = layers * layerStep;
          const topY = cy - liftY + MAX_LAYERS * layerStep * 0.55;
          const sideH = liftY + 6;

          const isTopLeft = r === 0 && c === 0;
          const isTopRight = r === 0 && c === COLS - 1;
          const isBotLeft = r === ROWS - 1 && c === 0;
          const isBotRight = r === ROWS - 1 && c === COLS - 1;
          const cornerR = isTopLeft || isTopRight || isBotLeft || isBotRight ? 10 : 2;

          // Extruded 3D front face (thickness)
          ctx.fillStyle = layers === 1 ? soap.deepSideColor : soap.sideColor;
          drawRoundRectPath(ctx, cx, topY + ch - 4, cw, sideH, 3);
          ctx.fill();

          // Subtle right edge shadow if right neighbor is lower
          const rightLayers = gridRef.current[r]?.[c + 1] ?? 0;
          if (rightLayers < layers) {
            ctx.fillStyle = soap.deepSideColor;
            ctx.fillRect(cx + cw - 3, topY + 2, 3, ch + sideH - 5);
          }

          // Top soap face (fresher inner layers glow slightly brighter!)
          ctx.fillStyle =
            layers === MAX_LAYERS
              ? soap.baseColor
              : layers === 2
              ? soap.shavingColor
              : soap.topHighlight;
          drawRoundRectPath(ctx, cx, topY, cw, ch, cornerR);
          ctx.fill();

          // Marbled botanical swirl ribbon across cells
          if ((r + c) % 2 === 0) {
            ctx.save();
            drawRoundRectPath(ctx, cx, topY, cw, ch, cornerR);
            ctx.clip();
            ctx.strokeStyle = soap.swirlColor;
            ctx.globalAlpha = 0.6;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(cx - 4, topY + ch * 0.35);
            ctx.quadraticCurveTo(cx + cw * 0.5, topY + ch * 0.72, cx + cw + 4, topY + ch * 0.25);
            ctx.stroke();
            ctx.restore();
          }

          // Top specular lip highlight when upper neighbor is carved lower
          const upperLayers = gridRef.current[r - 1]?.[c] ?? 0;
          if (upperLayers < layers) {
            ctx.fillStyle = soap.topHighlight;
            ctx.fillRect(cx + 1, topY, cw - 2, 2.5);
          }

          // Cube mode crisp score lines on top surface
          if (mode === 'cube') {
            ctx.strokeStyle = 'rgba(58, 51, 44, 0.14)';
            ctx.lineWidth = 1;
            ctx.strokeRect(cx + 0.5, topY + 0.5, cw - 1, ch - 1);
          }
        }
      }

      // Botanical natural flecks on remaining soap cells
      FLECK_SEEDS.forEach((f) => {
        const layers = gridRef.current[f.row]?.[f.col] ?? 0;
        if (layers <= 0) return;
        const liftY = layers * layerStep;
        const fx = sRect.x + (f.col + f.ox) * sRect.cellW;
        const fy = sRect.y + (f.row + f.oy) * sRect.cellH - liftY + MAX_LAYERS * layerStep * 0.55;
        ctx.fillStyle = soap.fleckColor;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(fx, fy, f.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Subtle center debossed soap seal while center top cells remain uncut
      const centerIntact =
        (gridRef.current[3]?.[2] ?? 0) === MAX_LAYERS &&
        (gridRef.current[3]?.[3] ?? 0) === MAX_LAYERS &&
        (gridRef.current[4]?.[2] ?? 0) === MAX_LAYERS &&
        (gridRef.current[4]?.[3] ?? 0) === MAX_LAYERS;

      if (centerIntact) {
        const centerX = sRect.x + sRect.w / 2;
        const centerY = sRect.y + sRect.h / 2 - MAX_LAYERS * layerStep * 0.45;
        ctx.save();
        ctx.globalAlpha = 0.36;
        drawRoundRectPath(ctx, centerX - 30, centerY - 17, 60, 34, 7);
        ctx.strokeStyle = soap.deepSideColor;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = soap.deepSideColor;
        ctx.font = '600 15px "Noto Serif SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(soap.stampText, centerX, centerY + 1);
        ctx.restore();
      }

      // 4. Update & render physics soap shavings / curling ribbons / bouncing cubes
      const activeParticles: ShavingParticle[] = [];
      for (const p of particlesRef.current) {
        const age = now - p.bornAt;
        if (age > p.lifeMs) continue;
        activeParticles.push(p);

        p.vy += 420 * dt; // Gravity
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.vAngle * dt;

        // Soft floor bounce near bottom of tray
        const floorY = h - 30;
        if (p.y > floorY) {
          p.y = floorY;
          p.vy *= -0.26;
          p.vx *= 0.72;
          p.vAngle *= 0.6;
        }

        const alpha = age > p.lifeMs - 450 ? Math.max(0, (p.lifeMs - age) / 450) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        if (p.kind === 'ribbon') {
          // Delicate curling paper-thin soap ribbon arc
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(5, p.size * 0.48);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.75, 0.2, Math.PI * (0.9 + p.curl * 0.55));
          ctx.stroke();

          // Subtle shadow edge giving 3D curl definition
          ctx.strokeStyle = p.sideColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.75 + p.size * 0.22, 0.3, Math.PI * (0.85 + p.curl * 0.5));
          ctx.stroke();
        } else if (p.kind === 'cube') {
          // Crisp 3D mini soap cube
          const s = p.size;
          drawRoundRectPath(ctx, -s / 2, -s / 2 + 3, s, s, 2.5);
          ctx.fillStyle = p.sideColor;
          ctx.fill();
          drawRoundRectPath(ctx, -s / 2, -s / 2, s, s, 2.5);
          ctx.fillStyle = p.color;
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
      particlesRef.current = activeParticles;

      // 5. Minimalist wooden carving knife following active pointer
      if (draggingRef.current) {
        const { x, y, prevX, prevY } = pointerRef.current;
        const angle = Math.atan2(y - prevY, x - prevX);
        const tilt = Number.isFinite(angle) ? Math.max(-0.55, Math.min(0.55, (x - prevX) * 0.03)) : 0;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.42 + tilt);

        // Soft blade drop shadow
        ctx.fillStyle = 'rgba(58, 51, 44, 0.14)';
        drawRoundRectPath(ctx, -18, 4, 62, 10, 4);
        ctx.fill();

        // Steel carving blade
        ctx.fillStyle = '#E6E9EC';
        ctx.strokeStyle = '#9BA4AD';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(14, -5);
        ctx.lineTo(14, 6);
        ctx.lineTo(-16, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Crisp honed edge highlight
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-20, 0.5);
        ctx.lineTo(12, -3.5);
        ctx.stroke();

        // Warm walnut wood handle
        drawRoundRectPath(ctx, 13, -6, 38, 13, 5);
        ctx.fillStyle = '#8C6244';
        ctx.fill();
        ctx.fillStyle = '#A87C5B';
        drawRoundRectPath(ctx, 15, -4.5, 32, 4, 2);
        ctx.fill();

        // Brass ferrule pin
        ctx.fillStyle = '#D6B882';
        ctx.fillRect(13, -5.5, 4, 12);

        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [soap, mode]);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLocalCoords(e);
    draggingRef.current = true;
    pointerRef.current = { x: pt.x, y: pt.y, prevX: pt.x, prevY: pt.y };
    carvedThisStrokeRef.current.clear();
    carveAtPoint(pt.x, pt.y, 0, 8);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const pt = getLocalCoords(e);
    const prev = pointerRef.current;
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    const dist = Math.hypot(dx, dy);

    // Interpolate fast swipes so every soap cell along the path slices cleanly!
    const steps = Math.max(1, Math.ceil(dist / 12));
    for (let i = 1; i <= steps; i++) {
      const ix = prev.x + (dx * i) / steps;
      const iy = prev.y + (dy * i) / steps;
      carveAtPoint(ix, iy, dx, dy);
    }

    pointerRef.current = { x: pt.x, y: pt.y, prevX: prev.x, prevY: prev.y };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = false;
    carvedThisStrokeRef.current.clear();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-[380px] sm:h-[420px] select-none ${
        isShaking ? 'animate-tactile-shake' : ''
      }`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="application"
        aria-label={`${soap.name}手工皂雕刻区，单指滑动即可${mode === 'ribbon' ? '削薄片' : '切方块'}`}
        className="block w-full h-full touch-none cursor-crosshair"
      />

      {/* Quiet first-stroke invitation that vanishes immediately upon touching */}
      {!hasTouched && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
          <p className="px-3.5 py-1.5 rounded-lg bg-[#FFFDF9]/90 border border-[#E4DACE] text-xs text-[#6B6157]">
            {mode === 'ribbon'
              ? '单指在皂面轻滑，削出清脆卷曲薄片'
              : '单指划过网格，切出咔哒弹跳小方块'}
          </p>
        </div>
      )}
    </div>
  );
}
