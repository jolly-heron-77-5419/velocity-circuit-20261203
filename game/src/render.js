// Everything on screen, and nothing else: the grass and lake, the asphalt ribbon with
// its curbs and start line, the scenery, the four cars, the boost pads and the HUD.
// The canvas is a fixed 1280x480 logical area scaled to the window; the renderer
// paints the same frame whatever the window, so screenshots are repeatable.
import { BOOST, CAR, FONT, FONT_DISPLAY, GRANDSTANDS, LAKE, LAPS, PALETTE, TRACK_HALF_WIDTH, TREES, TYRE_STACKS, VIEW, formatTime, ordinal } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const scale = { x: 1, y: 1 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    scale.x = canvas.width / VIEW.width;
    scale.y = canvas.height / VIEW.height;
  }

  function fit() {
    ctx.setTransform(scale.x, 0, 0, scale.y, 0, 0);
  }

  /** The mown-grass backdrop: alternating stripes, a lake in the infield. */
  function drawGrass() {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 8; i += 1) {
      if (i % 2 === 0) ctx.fillRect(0, i * 60, VIEW.width, 60);
    }
    // Lake in the infield.
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(LAKE.x - 30, LAKE.y - 14, 60, 16, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Sand trap beside the hairpin.
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.ellipse(200, 235, 52, 30, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The asphalt ribbon: dark edge, grey surface, centre dashes, red-white curbs. */
  function drawTrack() {
    const samples = track.samples;
    const path = (offset) => {
      ctx.beginPath();
      for (let i = 0; i <= samples.length; i += 1) {
        const s = samples[i % samples.length];
        const x = s.x + s.nx * offset;
        const y = s.y + s.ny * offset;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    // Outer edge and surface.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 12;
    ctx.beginPath();
    samples.forEach((s, i) => {
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232,232,224,0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 26]);
    ctx.beginPath();
    samples.forEach((s, i) => {
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-and-white curbs on the outer edge, drawn as short segments.
    for (let i = 0; i < samples.length; i += 4) {
      const s = samples[i];
      const colour = Math.floor(i / 4) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(s.x + s.nx * (TRACK_HALF_WIDTH + 2), s.y + s.ny * (TRACK_HALF_WIDTH + 2));
      ctx.lineTo(s.x + s.nx * (TRACK_HALF_WIDTH + 9), s.y + s.ny * (TRACK_HALF_WIDTH + 9));
      ctx.stroke();
    }
    void path;
    drawStartLine();
  }

  /** The chequered start/finish line across the bottom straight. */
  function drawStartLine() {
    const start = track.start;
    const half = TRACK_HALF_WIDTH;
    const squares = 8;
    const across = (TRACK_HALF_WIDTH * 2) / squares;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < squares; col += 1) {
        const along = -8 + row * 8;
        const lat = -half + col * across;
        const x = start.x + Math.cos(start.heading) * along + start.nx * lat;
        const y = start.y + Math.sin(start.heading) * along + start.ny * lat;
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.startLine : '#151515';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(start.heading);
        ctx.fillRect(0, 0, 8, across + 0.5);
        ctx.restore();
      }
    }
  }

  /** Trees, tyre stacks and grandstands around the circuit. */
  function drawScenery() {
    for (const stand of GRANDSTANDS) {
      ctx.fillStyle = PALETTE.grandstandRoof;
      roundedRect(ctx, stand.x - 4, stand.y - 8, stand.w + 8, 12, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.grandstand;
      roundedRect(ctx, stand.x, stand.y, stand.w, stand.h, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 10; i += 1) {
        ctx.fillRect(stand.x + 8 + i * 15, stand.y + 6, 8, 6);
        ctx.fillRect(stand.x + 8 + i * 15, stand.y + 16, 8, 6);
      }
    }
    for (const [x, y] of TYRE_STACKS) {
      ctx.fillStyle = '#1c1c1c';
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#333';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2f2ea';
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [x, y, r] of TREES) {
      ctx.fillStyle = PALETTE.treeDark;
      ctx.beginPath();
      ctx.arc(x + 2, y + 3, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Boost pads: pulsing cyan chevrons on the asphalt. */
  function drawPads(pads) {
    for (const pad of pads) {
      const point = track.pointAt(pad.progress, 0);
      const pulse = 0.55 + 0.45 * Math.sin(pad.pulse * 4);
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(point.heading);
      ctx.globalAlpha = 0.35 + 0.45 * pulse;
      ctx.fillStyle = PALETTE.boost;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-6, -16);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-6, 16);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  /** One car: body, nose, cockpit, number roundel, headlights and boost flame. */
  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    if (car.boostFlash > 0) {
      ctx.globalAlpha = Math.min(1, car.boostFlash * 2);
      ctx.fillStyle = '#7df3ff';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2 - 4, -5);
      ctx.lineTo(-CAR.length / 2 - 16 - car.boostFlash * 12, 0);
      ctx.lineTo(-CAR.length / 2 - 4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundedRect(ctx, -CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.colour;
    roundedRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    ctx.fillStyle = car.dark;
    roundedRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, 5, 4);
    ctx.fill();
    // Nose stripe and cockpit.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR.length / 2 - 8, -2, 5, 4);
    ctx.fillStyle = '#101418';
    roundedRect(ctx, -2, -6, 12, 12, 4);
    ctx.fill();
    // Number roundel on the roof.
    ctx.fillStyle = '#f5f5f0';
    ctx.beginPath();
    ctx.arc(-6, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#151515';
    ctx.font = `bold 8px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -6, 0.5);
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(CAR.length / 2 - 1, -CAR.width / 2 + 2, 2, 3);
    ctx.fillRect(CAR.length / 2 - 1, CAR.width / 2 - 5, 2, 3);
    ctx.restore();
    if (isPlayer) {
      // A marker above the player's car so it is easy to follow.
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - CAR.width / 2 - 16);
      ctx.lineTo(car.x - 6, car.y - CAR.width / 2 - 24);
      ctx.lineTo(car.x + 6, car.y - CAR.width / 2 - 24);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** The top HUD: speed, lap, position, times — big enough to read at a glance. */
  function drawHud(hudData, phase) {
    const panel = (x, y, w, h) => {
      ctx.fillStyle = PALETTE.hudPanel;
      roundedRect(ctx, x, y, w, h, 8);
      ctx.fill();
    };
    ctx.textBaseline = 'alphabetic';
    // Speed, bottom left, huge.
    panel(12, VIEW.height - 78, 150, 66);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `900 40px ${FONT_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(hudData.speedKmh), 26, VIEW.height - 30);
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('km/h', 108, VIEW.height - 30);
    ctx.fillStyle = hudData.speedKmh > 220 ? '#ff5a4d' : PALETTE.hudAccent;
    ctx.fillRect(26, VIEW.height - 22, Math.min(1, hudData.speedKmh / 260) * 122, 4);
    // Lap and position, top left.
    panel(12, 10, 196, 66);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `900 30px ${FONT_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${hudData.lap}/${hudData.laps}`, 24, 40);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `900 22px ${FONT_DISPLAY}`;
    ctx.textAlign = 'right';
    ctx.fillText(ordinal(hudData.position), 196, 40);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(hudData.finished ? `FINISHED ${formatTime(hudData.finishTime)}` : `RACE ${formatTime(hudData.raceTime)}`, 24, 62);
    // Lap times, top centre.
    panel(VIEW.width / 2 - 130, 10, 260, 66);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('LAP TIME', VIEW.width / 2 - 62, 30);
    ctx.fillText('LAST', VIEW.width / 2 + 8, 30);
    ctx.fillText('BEST', VIEW.width / 2 + 78, 30);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(formatTime(hudData.lapTime), VIEW.width / 2 - 62, 58);
    ctx.fillText(formatTime(hudData.lastLap), VIEW.width / 2 + 8, 58);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillText(formatTime(hudData.bestLap), VIEW.width / 2 + 78, 58);
    void phase;
  }

  /** The minimap: the whole circuit, bottom right, with a dot per car. */
  function drawMinimap(cars) {
    const w = 190;
    const h = 74;
    const x0 = VIEW.width - w - 12;
    const y0 = VIEW.height - h - 12;
    ctx.fillStyle = PALETTE.hudPanel;
    roundedRect(ctx, x0, y0, w, h, 8);
    ctx.fill();
    const sx = (w - 16) / VIEW.width;
    const sy = (h - 16) / VIEW.height;
    const s = Math.min(sx, sy);
    const ox = x0 + (w - VIEW.width * s) / 2;
    const oy = y0 + (h - VIEW.height * s) / 2;
    ctx.strokeStyle = '#cfd6de';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.samples.forEach((pt, i) => {
      const x = ox + pt.x * s;
      const y = oy + pt.y * s;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.index === 0 ? PALETTE.hudAccent : car.colour;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.index === 0 ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  /** A centred banner line, used by the title, countdown and pause screens. */
  function banner(text, sub, y) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillRect(0, y - 64, VIEW.width, 128);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `900 54px ${FONT_DISPLAY}`;
    ctx.fillText(text, VIEW.width / 2, y);
    if (sub) {
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `bold 17px ${FONT}`;
      ctx.fillText(sub, VIEW.width / 2, y + 34);
    }
  }

  function drawTitle(state, bestLap) {
    banner('VELOCITY CIRCUIT', '3 laps · 4 cars · beat the field — Arrow keys or WASD to drive', 168);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('Press SPACE or click to start the race', VIEW.width / 2, 300);
    if (bestLap > 0) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.fillText(`Best lap here: ${formatTime(bestLap)}`, VIEW.width / 2, 330);
    }
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText('Boost pads glow cyan · grass slows you down · P pauses · R restarts', VIEW.width / 2, 360);
  }

  function drawCountdown(countdown) {
    const n = Math.ceil(countdown);
    banner(n > 0 ? String(n) : 'GO!', n > 0 ? 'Get ready…' : 'Flat out!', 210);
  }

  function drawPaused() {
    banner('PAUSED', 'Press P or SPACE to keep racing · R restarts', 210);
  }

  function drawResults(state, hudData, bestLap) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `900 46px ${FONT_DISPLAY}`;
    const player = state.player;
    ctx.fillText(player.finished ? `YOU FINISHED ${ordinal(player.position).toUpperCase()}!` : 'RACE OVER', VIEW.width / 2, 96);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText(`Total ${formatTime(player.finishTime || state.raceTime)}  ·  Best lap ${formatTime(player.bestLap || bestLap)}`, VIEW.width / 2, 130);
    const order = state.results.slice().sort((a, b) => a.finishTime - b.finishTime);
    const shown = order.length > 0 ? order : state.cars.slice().sort((a, b) => b.distance - a.distance);
    shown.forEach((car, i) => {
      const y = 176 + i * 34;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.index === 0 ? PALETTE.hudAccent : PALETTE.hudText;
      ctx.font = `bold 19px ${FONT}`;
      ctx.fillText(`${ordinal(i + 1)}  ${car.name}  #${car.number}`, VIEW.width / 2 - 190, y);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : '—', VIEW.width / 2 + 190, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('Press SPACE or R to race again', VIEW.width / 2, 176 + shown.length * 34 + 22);
    void hudData;
  }

  function draw(state, screen, hudData, bestLap) {
    resize();
    fit();
    drawGrass();
    drawTrack();
    drawScenery();
    drawPads(state.pads);
    for (const car of state.cars) drawCar(car, car.index === 0);
    if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN || screen === SCREEN_PAUSED) {
      drawHud(hudData, screen);
      drawMinimap(state.cars);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, bestLap);
    else if (screen === SCREEN_COUNTDOWN) drawCountdown(state.countdown);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawResults(state, hudData, bestLap);
  }

  return { draw, resize };
}
