/* Plays the theme on a loop through the record player, and the reveal fanfare over it.
   Browsers only allow sound after a tap or a key press, so nothing is built until wake(). */
import { STING_HIT, sting, theme } from './score.js';
import { perform, recordLoop, recordPlayer } from './synth.js';

const THEME_LEVEL = 0.2; // low enough to talk over
const DUCKED = 0.15; // the share of that left under the fanfare
const STING_LEVEL = 0.9;

/* `record` makes the looping AudioBuffer; give another one to change the tune. Fetching a file
   would also need `connect-src 'self'` in the CSP (scripts/csp.mjs, index.html and infra/). */
export function createMusic({ on = true, record = (ctx) => recordLoop(ctx, theme()) } = {}) {
  let ctx, volume;

  function build() {
    ctx = new AudioContext();
    volume = new GainNode(ctx, { gain: THEME_LEVEL });
    volume.connect(ctx.destination);
    // the needle goes down at once; the orchestra joins when its recording is ready
    const deck = recordPlayer(ctx, volume);
    record(ctx)
      .then((buffer) => {
        const disc = new AudioBufferSourceNode(ctx, { buffer, loop: true });
        disc.connect(deck);
        disc.start();
      })
      .catch((err) => console.warn('The theme could not be recorded.', err));
  }

  /* Sound runs only while it is wanted and the page is on show. */
  function settle() {
    if (!ctx) return;
    const change = on && !document.hidden ? ctx.resume() : ctx.suspend();
    // a phone call can refuse this; the next tap tries again
    change.catch(() => {});
  }
  document.addEventListener('visibilitychange', settle);

  const playing = () => ctx?.state === 'running';

  return {
    get on() {
      return on;
    },
    /* call from a tap or a key press */
    wake() {
      if (!on || playing()) return;
      if (!ctx) build();
      settle();
    },
    /* The music switch. Until something is playing, using it means "play", not "mute", so it
       must not be used after wake() in the same tap. */
    toggle() {
      on = !on || !playing();
      if (on) this.wake();
      else settle();
    },
    /* The fanfare skips the record player: the Institute switches on its good loudspeaker. */
    sting() {
      if (!playing()) return;
      const now = ctx.currentTime;
      volume.gain.cancelScheduledValues(now);
      volume.gain.setTargetAtTime(THEME_LEVEL * DUCKED, now, 0.12);
      volume.gain.setTargetAtTime(THEME_LEVEL, now + STING_HIT + 1.4, 0.6);
      const loudspeaker = new GainNode(ctx, { gain: STING_LEVEL });
      loudspeaker.connect(ctx.destination);
      perform(ctx, loudspeaker, sting(), now);
    },
  };
}
