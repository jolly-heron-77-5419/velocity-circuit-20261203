// The race's rules and state, with no drawing and no browser in it: the cars, their
// arcade physics, the rivals' racing line, laps, positions, boost pads and collisions.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can react without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns.
import { AI, BOOST, BOOST_PADS, CAR, CAR_COUNT, CARS, COUNTDOWN, KMH_PER_PXS, LAPS, STEP } from './config.js';
import { gridSlot } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BOOST = 4;
export const EVENT_OFFTRACK = 8;
export const EVENT_COUNTDOWN = 16;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function createWorld(random, track) {
  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    cars.push({
      index: i,
      name: CARS[i].name,
      colour: CARS[i].colour,
      dark: CARS[i].dark,
      number: CARS[i].number,
      x: 0, y: 0, heading: 0,
      vx: 0, vy: 0,
      speed: 0,
      progress: 0,
      lap: 1,
      totalProgress: 0,
      lapStart: 0,
      lastLap: 0,
      bestLap: 0,
      finished: false,
      finishTime: 0,
      position: i + 1,
      offTrack: false,
      boostCooldown: 0,
      boostFlash: 0,
      wobble: 0,
      wobbleTarget: 0,
      hint: 0,
      skidding: false,
    });
  }
  const pads = BOOST_PADS.map((pad) => {
    const point = track.pointAt(pad.progress * track.length, pad.lateral);
    return { x: point.x, y: point.y, progress: pad.progress * track.length, pulse: 0 };
  });
  const state = {
    cars,
    pads,
    player: cars[0],
    phase: 'title',
    countdown: COUNTDOWN,
    raceTime: 0,
    finishedCount: 0,
    results: [],
    bestLapEver: 0,
    message: '',
    messageTimer: 0,
  };

  function reset() {
    for (let i = 0; i < CAR_COUNT; i += 1) {
      const slot = gridSlot(track, i);
      const car = cars[i];
      car.x = slot.x;
      car.y = slot.y;
      car.heading = slot.heading;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.progress = track.length - (34 + Math.floor(i / 2) * 30);
      car.back = track.length - car.progress;
      car.distance = 0;
      car.prevProgress = car.progress;
      car.crossedStart = false;
      car.lap = 1;
      car.lapStart = 0;
      car.lastLap = 0;
      car.bestLap = 0;
      car.finished = false;
      car.finishTime = 0;
      car.position = i + 1;
      car.offTrack = false;
      car.boostCooldown = 0;
      car.boostFlash = 0;
      car.wobble = 0;
      car.wobbleTarget = 0;
      car.hint = Math.floor((car.progress / track.length) * track.count);
      car.skidding = false;
    }
    state.phase = 'title';
    state.countdown = COUNTDOWN;
    state.raceTime = 0;
    state.finishedCount = 0;
    state.results = [];
    state.message = '';
    state.messageTimer = 0;
  }

  function startRace() {
    reset();
    state.phase = 'countdown';
    state.countdown = COUNTDOWN;
  }

  /** One car's physics for a fixed step: throttle, brake, steering, grip, grass. */
  function driveCar(car, steer, throttle, brake, dt) {
    const found = track.progressAt(car.x, car.y, car.hint);
    car.hint = found.index;
    car.progress = found.progress;
    car.offTrack = found.offTrack;
    const top = car.offTrack ? CAR.grassTopSpeed : CAR.topSpeed;
    const forwardX = Math.cos(car.heading);
    const forwardY = Math.sin(car.heading);
    let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
    if (throttle) forwardSpeed += CAR.accel * dt * (car.offTrack ? 0.5 : 1);
    if (brake) {
      forwardSpeed -= (forwardSpeed > 5 ? CAR.brake : CAR.reverseAccel) * dt;
    }
    if (!throttle && !brake) forwardSpeed -= forwardSpeed * 0.35 * dt;
    if (car.offTrack) forwardSpeed -= forwardSpeed * CAR.grassDrag * dt;
    if (forwardSpeed > top) forwardSpeed = top;
    if (forwardSpeed < -CAR.topReverse) forwardSpeed = -CAR.topReverse;
    if (Math.abs(forwardSpeed) < 2 && !throttle && !brake) forwardSpeed = 0;
    // Steering bites harder the faster the car goes, up to full lock.
    const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 140);
    const turn = steer * CAR.steerRate * steerAuthority * dt * (forwardSpeed < 0 ? -1 : 1);
    car.heading += turn;
    car.skidding = Math.abs(steer) > 0.5 && Math.abs(forwardSpeed) > 200 && !car.offTrack;
    // Rebuild velocity: forward speed along the new heading, lateral speed kept
    // only as far as grip allows, so hard steering slides the tail out.
    const rightX = -forwardY;
    const rightY = forwardX;
    const lateral = (car.vx * rightX + car.vy * rightY) * Math.exp(-CAR.grip * dt);
    const nx = Math.cos(car.heading);
    const ny = Math.sin(car.heading);
    car.vx = nx * forwardSpeed + (-ny) * lateral;
    car.vy = ny * forwardSpeed + nx * lateral;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = forwardSpeed;
    if (car.boostCooldown > 0) car.boostCooldown -= dt;
    if (car.boostFlash > 0) car.boostFlash -= dt;
  }

  /** A rival's steering and pedals: chase a point ahead on its lane, brake for corners. */
  function driveRival(car, dt) {
    const skill = AI.skill[car.index - 1] ?? 0.9;
    const lane = AI.lane[car.index - 1] ?? 0;
    car.wobbleTarget += (random() - 0.5) * AI.wobbleRate * dt * 60;
    car.wobbleTarget = Math.max(-AI.wobble, Math.min(AI.wobble, car.wobbleTarget));
    car.wobble += (car.wobbleTarget - car.wobble) * Math.min(1, dt * 2);
    const lookAhead = 60 + Math.abs(car.speed) * 0.35;
    const target = track.pointAt(car.progress + lookAhead, lane + car.wobble);
    const want = Math.atan2(target.y - car.y, target.x - car.x);
    const diff = angleDiff(want, car.heading);
    const steer = Math.max(-1, Math.min(1, diff * 2.2));
    // Brake when the road ahead bends hard and the car is carrying speed.
    const bend = track.curvatureAhead(car.progress, 220);
    const cornerSpeed = 300 - Math.min(190, Math.abs(bend) * 60000);
    let rubber = 1;
    if (state.player.finished === false) {
      const gap = state.player.totalProgress - car.totalProgress;
      rubber = gap > 300 ? 1 + AI.rubberBand : gap < -300 ? 1 - AI.rubberBand : 1;
    }
    const targetSpeed = cornerSpeed * skill * rubber;
    const throttle = Math.abs(car.speed) < targetSpeed;
    const brake = Math.abs(car.speed) > targetSpeed + 60;
    driveCar(car, steer, throttle, brake, dt);
  }

  /** Keep cars from driving through each other: push apart, share the bump. */
  function separateCars() {
    for (let i = 0; i < CAR_COUNT; i += 1) {
      for (let j = i + 1; j < CAR_COUNT; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR.radius * 2 - 2;
        if (dist === 0 || dist >= min) continue;
        const push = (min - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        const swap = 0.25;
        const aSpeed = a.speed;
        a.speed = a.speed * (1 - swap) + b.speed * swap;
        b.speed = b.speed * (1 - swap) + aSpeed * swap;
      }
    }
  }

  /** Wrap a progress delta into [-length/2, length/2]: crossing the line is a jump. */
  function wrapDelta(delta) {
    if (delta > track.length / 2) return delta - track.length;
    if (delta < -track.length / 2) return delta + track.length;
    return delta;
  }

  /** Lap counting and finishing, from a car's cumulative distance. */
  function updateLap(car, dt) {
    const delta = wrapDelta(car.progress - car.prevProgress);
    car.prevProgress = car.progress;
    car.distance += delta;
    const lap = car.distance < car.back ? 1 : 1 + Math.floor((car.distance - car.back) / track.length);
    if (!car.crossedStart && car.distance >= car.back) {
      // First crossing is the start of lap 1, not the end of a lap.
      car.crossedStart = true;
      car.lapStart = state.raceTime;
    } else if (lap > car.lap && car.lap <= LAPS) {
      const lapTime = state.raceTime - car.lapStart;
      car.lastLap = lapTime;
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = state.raceTime;
      car.lap = Math.min(lap, LAPS + 1);
      if (car.index === 0) return EVENT_LAP;
    }
    if (!car.finished && car.distance >= car.back + LAPS * track.length) {
      car.finished = true;
      car.finishTime = state.raceTime;
      car.position = state.finishedCount + 1;
      state.finishedCount += 1;
      state.results.push(car);
      if (car.bestLap > 0 && (state.bestLapEver === 0 || car.bestLap < state.bestLapEver)) state.bestLapEver = car.bestLap;
      if (car.index === 0) return EVENT_FINISH;
    }
    return 0;
  }

  /** Boost pads: a car over a pad with no cooldown gets a shove. */
  function checkBoost(car) {
    if (car.boostCooldown > 0) return false;
    for (const pad of state.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      if (dx * dx + dy * dy < BOOST.radius * BOOST.radius) {
        const forwardX = Math.cos(car.heading);
        const forwardY = Math.sin(car.heading);
        car.vx += forwardX * BOOST.speed;
        car.vy += forwardY * BOOST.speed;
        car.boostCooldown = BOOST.cooldown;
        car.boostFlash = 0.6;
        return true;
      }
    }
    return false;
  }

  /** Rank the field: finishers by finish time, the rest by distance covered. */
  function updatePositions() {
    const order = cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.distance - a.distance;
    });
    order.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  /**
   * One fixed step. `control` is the player's { steer, throttle, brake } (ignored
   * while the countdown runs or the title screen idles). Returns EVENT_* flags.
   */
  function step(dt, control, demo) {
    let events = 0;
    for (const pad of state.pads) pad.pulse += dt;
    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      if (Math.ceil(state.countdown) !== before && state.countdown > 0) events |= EVENT_COUNTDOWN;
      if (state.countdown <= 0) {
        state.phase = 'racing';
        state.countdown = 0;
        for (const car of cars) car.lapStart = 0;
      }
      return events;
    }
    if (state.phase !== 'racing') return events;
    state.raceTime += dt;
    const player = cars[0];
    if (demo) {
      // Title-screen demo: the player car cruises the line on autopilot.
      const target = track.pointAt(player.progress + 70 + Math.abs(player.speed) * 0.3, 0);
      const want = Math.atan2(target.y - player.y, target.x - player.x);
      const diff = angleDiff(want, player.heading);
      driveCar(player, Math.max(-1, Math.min(1, diff * 2)), true, false, dt);
    } else {
      driveCar(player, control.steer, control.throttle, control.brake, dt);
    }
    for (let i = 1; i < CAR_COUNT; i += 1) driveRival(cars[i], dt);
    separateCars();
    for (const car of cars) {
      events |= updateLap(car, dt);
      if (checkBoost(car) && car.index === 0) events |= EVENT_BOOST;
    }
    updatePositions();
    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = '';
    }
    if (state.finishedCount >= CAR_COUNT) {
      state.phase = 'finished';
    } else if (player.finished && state.raceTime - player.finishTime > 25) {
      // The player is home; let the stragglers finish, then show the results.
      state.phase = 'finished';
    }
    return events;
  }

  /** Human-readable race clock: speed in km/h, lap time, race time. */
  function hud() {
    const player = cars[0];
    return {
      speedKmh: Math.round(Math.abs(player.speed) * KMH_PER_PXS),
      lap: Math.min(player.lap, LAPS),
      laps: LAPS,
      position: player.position,
      raceTime: state.raceTime,
      lapTime: state.raceTime - player.lapStart,
      lastLap: player.lastLap,
      bestLap: player.bestLap,
      finished: player.finished,
      finishTime: player.finishTime,
    };
  }

  reset();
  return { state, cars, reset, startRace, step, hud, KMH_PER_PXS };
}
