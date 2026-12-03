// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between five screens: title, countdown, play,
// paused and results.
//
// ?seed=N fixes the rivals' wobble and the demo cruise. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_BOOST, EVENT_COUNTDOWN, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { describeShot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(createRandom(seed), track);
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, track);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.hud(), scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      console.log(`shot ${describeShot(name, world)}`);
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdown = -1;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startRace();
    screen = SCREEN_COUNTDOWN;
    lastCountdown = -1;
    announce('Lights out in 3, 2, 1…');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.player;
    if (player.bestLap > 0 && (best === 0 || player.bestLap < best)) {
      best = player.bestLap;
      saveBest(best);
    }
    audio.finishJingle();
    announce(`Race over. You finished ${player.position === 1 ? '1st' : `${player.position}th`}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRace();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.state.phase = 'racing';
      world.step(STEP, { steer: 0, throttle: false, brake: false }, true);
      return;
    }
    if (screen !== SCREEN_PLAY && screen !== SCREEN_COUNTDOWN) return;
    const events = world.step(STEP, {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    }, false);
    if (world.state.phase === 'countdown' && screen === SCREEN_COUNTDOWN) {
      const n = Math.ceil(world.state.countdown);
      if (n !== lastCountdown) {
        lastCountdown = n;
        if (n > 0) audio.countBeep(false);
        else audio.countBeep(true);
      }
    }
    if (world.state.phase === 'racing' && screen === SCREEN_COUNTDOWN) {
      screen = SCREEN_PLAY;
      audio.countBeep(true);
      announce('Go!');
    }
    if (events & EVENT_LAP) announce(`Lap ${world.state.player.lap} of 3.`);
    if (events & EVENT_BOOST) announce('Boost!');
    if (events & EVENT_FINISH) announce('Finished!');
    if (world.state.phase === 'finished') endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.update(world.state.player.speed, world.state.player.skidding, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, world.hud(), best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Velocity Circuit. Press Space or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
