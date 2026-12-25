import { getSoapById } from '../data/soaps';
import type { ReliefRecord } from '../types/soap';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapChineseText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Generates a high-DPI 750x1120 warm paper stationery healing card PNG data URL
 */
export function renderHealingPosterDataUrl(
  record: ReliefRecord,
  todayCount: number
): string {
  const W = 750;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const soap = getSoapById(record.soapId);
  const dateObj = new Date(record.createdAt);
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');

  // 1. Warm ivory linen paper background
  ctx.fillStyle = '#F7F3EC';
  ctx.fillRect(0, 0, W, H);

  // Delicate stationery paper dots
  ctx.fillStyle = 'rgba(122, 112, 101, 0.08)';
  for (let gx = 24; gx < W; gx += 24) {
    for (let gy = 24; gy < H; gy += 24) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  // 2. Inner stationery card frame
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 28);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.strokeStyle = '#E4DACE';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner fine double border
  drawRoundedRect(ctx, 60, 60, W - 120, H - 120, 20);
  ctx.strokeStyle = 'rgba(180, 123, 86, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 3. Top stationery header: date & red-brown hanko stamp
  ctx.fillStyle = '#7A7065';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText(`${y} · ${m} · ${d}   ${hh}:${mm}`, 96, 126);

  ctx.fillStyle = '#3A332C';
  ctx.font = '600 32px "Noto Serif SC", serif';
  ctx.fillText('切皂手账', 96, 174);

  // Subtle vertical terracotta hanko seal on top right
  drawRoundedRect(ctx, W - 166, 98, 70, 70, 10);
  ctx.strokeStyle = '#B47B56';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#B47B56';
  ctx.font = '600 26px "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText('解', W - 131, 128);
  ctx.fillText('压', W - 131, 157);
  ctx.textAlign = 'left';

  // Hairline divider
  ctx.strokeStyle = '#EAE2D7';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 208);
  ctx.lineTo(W - 96, 208);
  ctx.stroke();

  // 4. Illustrated handmade soap + curling shavings centerpiece
  const stageX = 96;
  const stageY = 244;
  const stageW = W - 192;
  const stageH = 380;

  drawRoundedRect(ctx, stageX, stageY, stageW, stageH, 24);
  ctx.fillStyle = '#F7F3EC';
  ctx.fill();

  // Soft tray shadow under soap
  ctx.fillStyle = 'rgba(58, 51, 44, 0.08)';
  ctx.beginPath();
  ctx.ellipse(W / 2, stageY + 266, 152, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Illustrated 2.5D handmade soap bar
  const bx = W / 2 - 120;
  const by = stageY + 92;
  const bw = 240;
  const bh = 140;

  // Soap lower thickness side
  drawRoundedRect(ctx, bx, by + 26, bw, bh, 24);
  ctx.fillStyle = soap.sideColor;
  ctx.fill();

  // Soap top face
  drawRoundedRect(ctx, bx, by, bw, bh, 24);
  ctx.fillStyle = soap.baseColor;
  ctx.fill();

  // Marbled swirl highlight clipped inside top face
  ctx.save();
  drawRoundedRect(ctx, bx, by, bw, bh, 24);
  ctx.clip();
  ctx.strokeStyle = soap.swirlColor;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx - 10, by + 40);
  ctx.bezierCurveTo(bx + 70, by + 10, bx + 150, by + 90, bx + bw + 10, by + 48);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(bx - 10, by + 105);
  ctx.bezierCurveTo(bx + 80, by + 76, bx + 160, by + 132, bx + bw + 10, by + 98);
  ctx.stroke();

  // Botanical flecks
  ctx.fillStyle = soap.fleckColor;
  const fleckPts = [
    [34, 34], [74, 96], [190, 38], [208, 102], [116, 26], [146, 114], [52, 68], [176, 72],
  ];
  fleckPts.forEach(([fx, fy]) => {
    ctx.beginPath();
    ctx.arc(bx + fx, by + fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Embossed soap center stamp
  drawRoundedRect(ctx, W / 2 - 42, by + 46, 84, 48, 10);
  ctx.strokeStyle = soap.deepSideColor;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = soap.deepSideColor;
  ctx.font = '600 22px "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText(soap.stampText, W / 2, by + 78);
  ctx.globalAlpha = 1;

  // Decorative curling shavings / mini cubes beside the soap
  if (record.mode === 'cube') {
    const cubes = [
      { x: bx - 46, y: by + 126, s: 22, r: -0.2 },
      { x: bx + bw + 26, y: by + 114, s: 20, r: 0.25 },
      { x: bx + bw + 44, y: by + 148, s: 17, r: -0.15 },
      { x: bx - 22, y: by + 158, s: 16, r: 0.3 },
    ];
    cubes.forEach((c) => {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.r);
      drawRoundedRect(ctx, -c.s / 2, -c.s / 2 + 4, c.s, c.s, 4);
      ctx.fillStyle = soap.sideColor;
      ctx.fill();
      drawRoundedRect(ctx, -c.s / 2, -c.s / 2, c.s, c.s, 4);
      ctx.fillStyle = soap.topHighlight;
      ctx.fill();
      ctx.restore();
    });
  } else {
    const curls = [
      { x: bx - 40, y: by + 140, r: -0.4 },
      { x: bx + bw + 34, y: by + 128, r: 0.5 },
      { x: bx + bw + 18, y: by + 168, r: -0.2 },
    ];
    curls.forEach((c) => {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.r);
      ctx.strokeStyle = soap.shavingColor;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.strokeStyle = soap.sideColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.restore();
    });
  }

  // Soap title caption inside showcase
  ctx.fillStyle = '#3A332C';
  ctx.font = '600 24px "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${soap.name}手工皂`, W / 2, stageY + 322);
  ctx.fillStyle = '#7A7065';
  ctx.font = '400 18px "Noto Sans SC", sans-serif';
  ctx.fillText(soap.scentNote, W / 2, stageY + 354);

  // 5. Calming Quote Block
  ctx.textAlign = 'left';
  ctx.fillStyle = '#B47B56';
  ctx.font = '600 44px "Noto Serif SC", serif';
  ctx.fillText('“', 96, 694);

  ctx.fillStyle = '#3A332C';
  ctx.font = '500 30px "Noto Serif SC", serif';
  const lines = wrapChineseText(ctx, record.quote, W - 220);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 114, 738 + idx * 50);
  });

  // 6. Unboxed Stationery Metrics Row
  const metaY = 918;
  ctx.strokeStyle = '#EAE2D7';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, metaY - 34);
  ctx.lineTo(W - 96, metaY - 34);
  ctx.stroke();

  const cols = [
    { label: '雕刻方式', value: record.mode === 'ribbon' ? '卷曲薄片' : '清脆方块' },
    { label: '本次削切', value: `${record.slicesCount} 刀` },
    { label: '今日第几次', value: `第 ${Math.max(1, todayCount)} 块` },
  ];

  cols.forEach((col, i) => {
    const cx = 96 + i * 194;
    ctx.fillStyle = '#8C8175';
    ctx.font = '400 18px "Noto Sans SC", sans-serif';
    ctx.fillText(col.label, cx, metaY);

    ctx.fillStyle = '#3A332C';
    ctx.font = '600 26px "Noto Serif SC", serif';
    ctx.fillText(col.value, cx, metaY + 38);
  });

  // 7. Quiet Footer Sign-off
  ctx.fillStyle = '#9A8F82';
  ctx.font = '400 18px "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('切皂手账 · 指尖清脆片刻，替大脑温柔重启', W / 2, H - 86);

  return canvas.toDataURL('image/png');
}
