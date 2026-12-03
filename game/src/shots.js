// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (chase a point ahead on the racing line, brake for sharp bends), so
// the frame is what a short game really looks like and the same seed always gives
// the same frame.
import { STEP } from './config.js';
import { EVENT_FINISH, EVENT_LAP } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 38;
const END_LIMIT_SECONDS = 600;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Steer the player car toward a point ahead on the racing line, braking for bends. */
function autopilot(world, track, cautious) {
  const car = world.state.player;
  const lookAhead = 55 + Math.abs(car.speed) * (cautious ? 0.22 : 0.38);
  const target = track.pointAt(car.progress + lookAhead, 0);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleDiff(want, car.heading);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const bend = track.curvatureAhead(car.progress, cautious ? 140 : 260);
  const cornerSpeed = 300 - Math.min(190, Math.abs(bend) * 60000);
  const throttle = Math.abs(car.speed) < cornerSpeed;
  const brake = Math.abs(car.speed) > cornerSpeed + 70;
  return { steer, throttle, brake };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world, track) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Title: cars on the grid, the demo cruise running behind the banner.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.state.phase = 'racing';
      world.step(STEP, { steer: 0, throttle: false, brake: false }, true);
    }
    world.reset();
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.startRace();
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const cautious = name === 'end';
  let events = 0;
  let coast = -1;
  for (let i = 0; i < limit / STEP; i += 1) {
    const control = world.state.phase === 'racing' ? autopilot(world, track, cautious) : { steer: 0, throttle: false, brake: false };
    events = world.step(STEP, control, false);
    if (name === 'end' && world.state.phase === 'finished') break;
    if (name === 'play' && (events & EVENT_LAP) && coast < 0) coast = 5 / STEP;
    if (coast > 0) {
      coast -= 1;
      if (coast === 0) break;
    }
  }
  const over = world.state.phase === 'finished' || world.state.player.finished;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.player.bestLap };
}

/** The scenes the game can stage, in the order the screenshots show them. */
export const SHOT_NAMES = ['start', 'play', 'end'];

/** One line describing what a staged scene shows, for the console log. */
export function describeShot(name, world) {
  const player = world.state.player;
  return `${name}: lap ${player.lap}/${3} · ${player.position === 1 ? '1st' : `${player.position}th`} · race ${player.finishTime > 0 ? player.finishTime.toFixed(1) : world.state.raceTime.toFixed(1)}s`;
}
