import { simulateBall } from './match.service.js';

let timer = null;
let active = false;
let pending = Promise.resolve();

export function startSimulator() {
  if (timer) return;

  const configured = Number(
    process.env.BALL_INTERVAL_MS
  ) || 2400;

  const interval = Math.max(
    300,
    Math.min(configured, 2700)
  );

  function tick() {
    if (active) return;

    active = true;

    pending = simulateBall('demo')
      .then(ball => {
        console.log(
          `[BALL ${ball.seq}] ` +
          `Innings ${ball.innings} | ` +
          `Over ${ball.over} | ` +
          `${ball.outcome} | ` +
          `${ball.scoreboard.runs}/` +
          `${ball.scoreboard.wickets}`
        );
      })
      .catch(error => {
        console.error('Simulator error:', error);
      })
      .finally(() => {
        active = false;
      });
  }

  timer = setInterval(tick, interval);

  console.log(
    `Demo simulator started: ${interval}ms interval`
  );

  tick();
}

export async function stopSimulator() {
  clearInterval(timer);
  timer = null;

  await pending;
}