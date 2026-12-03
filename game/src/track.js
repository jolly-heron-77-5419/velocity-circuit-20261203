// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled densely
// once at boot. Every point on the track knows its distance along the loop, its
// heading and its curvature, so cars, laps and the minimap all read the same road.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const count = TRACK_POINTS.length;
  const raw = [];
  const perSegment = Math.max(4, Math.round(TRACK_SAMPLES / count));
  for (let i = 0; i < count; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + count) % count];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % count];
    const p3 = TRACK_POINTS[(i + 2) % count];
    for (let j = 0; j < perSegment; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  // Cumulative distance along the loop, then heading and curvature per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    const here = raw[i];
    if (i > 0) total += Math.hypot(here[0] - raw[i - 1][0], here[1] - raw[i - 1][1]);
    samples.push({ x: here[0], y: here[1], distance: total, heading: 0, curvature: 0, nx: 0, ny: 0 });
    void prev;
    void next;
  }
  // Close the loop: the last sample's distance to the first counts too.
  const closing = Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  const length = total + closing;
  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const heading = Math.atan2(dy, dx);
    samples[i].heading = heading;
    // Unit normal (left of the driving direction).
    samples[i].nx = -Math.sin(heading);
    samples[i].ny = Math.cos(heading);
    // Curvature from the heading change over the local step.
    let turn = next.heading - prev.heading;
    void turn;
    samples[i].curvature = 0;
  }
  // Second pass now that headings exist: curvature is the heading change per pixel.
  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    let turn = next.heading - prev.heading;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const step = Math.max(1, (next.distance - prev.distance + length) % length || 1);
    samples[i].curvature = turn / step;
  }
  return { samples, length };
}

export function createTrack() {
  const { samples, length } = buildSamples();
  const count = samples.length;

  /** The closest sample to (x, y), with its index and lateral offset. */
  function nearest(x, y, hint = 0) {
    // Search outward from the hint first (cars move a little per step), then fall
    // back to a full scan, so a teleport can never strand the search.
    let best = -1;
    let bestDist = Infinity;
    const window = 48;
    for (let k = -window; k <= window; k += 1) {
      const i = (((hint + k) % count) + count) % count;
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (bestDist > TRACK_HALF_WIDTH * TRACK_HALF_WIDTH * 9) {
      for (let i = 0; i < count; i += 1) {
        const dx = x - samples[i].x;
        const dy = y - samples[i].y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
    }
    const s = samples[best];
    const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
    return { index: best, sample: s, lateral, distance: Math.sqrt(bestDist) };
  }

  /** Distance along the loop (0..length) of the closest point to (x, y). */
  function progressAt(x, y, hint = 0) {
    const found = nearest(x, y, hint);
    return { progress: found.sample.distance, index: found.index, lateral: found.lateral, offTrack: Math.abs(found.lateral) > TRACK_HALF_WIDTH };
  }

  /** The sample at a distance along the loop, plus an optional lateral shift. */
  function pointAt(distance, lateral = 0) {
    const d = ((distance % length) + length) % length;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].distance <= d) lo = mid;
      else hi = mid - 1;
    }
    const s = samples[lo];
    return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, heading: s.heading, curvature: s.curvature, index: lo };
  }

  /** Mean absolute curvature over the next `ahead` pixels: how sharp the road gets. */
  function curvatureAhead(distance, ahead) {
    const start = pointAt(distance);
    let sum = 0;
    let n = 0;
    const steps = 12;
    for (let i = 1; i <= steps; i += 1) {
      sum += Math.abs(pointAt(distance + (ahead * i) / steps).curvature);
      n += 1;
    }
    void start;
    return sum / Math.max(1, n);
  }

  return {
    samples,
    length,
    count,
    nearest,
    progressAt,
    pointAt,
    curvatureAhead,
    /** Start/finish point: progress 0, on the bottom straight. */
    start: pointAt(0),
  };
}

/**
 * Grid slot `slot` (0 = pole) behind the start line: two cars per row, the pole
 * sitter on the racing line, rows 26 px apart.
 */
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -14 : 14;
  const back = 34 + row * 30;
  const point = track.pointAt(track.length - back, side);
  return { x: point.x, y: point.y, heading: point.heading };
}
