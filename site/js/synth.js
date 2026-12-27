/* The Institute's house orchestra and its cheap record player, in Web Audio. Everything is
   synthesised, so the site ships no audio files. Nothing here starts on its own or knows any
   tunes: music.js decides what plays and when. */

/* Pitched instruments: the strength of each harmonic, then the loudness and envelope.
   Times are in seconds; attack is a ramp, decay and release are time constants. */
const PITCHED = {
  harpsichord: {
    harmonics: [1, 0.8, 0.9, 0.6, 0.5, 0.45, 0.3, 0.25, 0.2, 0.15],
    level: 0.16,
    attack: 0.002,
    decay: 0.4,
    release: 0.05,
  },
  vibes: {
    harmonics: [1, 0, 0, 0.22, 0, 0, 0, 0, 0, 0.04],
    level: 0.2,
    attack: 0.004,
    decay: 0.9,
    release: 0.35,
    tremolo: 5.2,
  },
  guitar: {
    harmonics: [1, 0.45, 0.25, 0.12, 0.06],
    level: 0.07,
    attack: 0.004,
    decay: 0.25,
    release: 0.05,
  },
  bass: {
    harmonics: [1, 0.7, 0.5, 0.3, 0.15, 0.08],
    level: 0.3,
    attack: 0.008,
    decay: 0.45,
    release: 0.05,
  },
  organ: {
    harmonics: [1, 0.7, 0.4, 0.5, 0, 0.2, 0, 0.25],
    level: 0.06,
    attack: 0.02,
    decay: 20,
    release: 0.04,
  },
  pad: {
    harmonics: [1, 0.6, 0.2, 0.3],
    level: 0.025,
    attack: 0.08,
    decay: 20,
    release: 0.08,
  },
  brass: {
    harmonics: [1, 0.95, 0.8, 0.62, 0.46, 0.33, 0.22, 0.14, 0.09, 0.05],
    level: 0.1,
    attack: 0.03,
    decay: 1.4,
    release: 0.12,
  },
  timpani: {
    harmonics: [1, 0.45, 0.2, 0.08],
    level: 0.3,
    attack: 0.004,
    decay: 0.35,
    release: 0.15,
  },
  bell: {
    harmonics: [1, 0, 0.35, 0, 0.12],
    level: 0.06,
    attack: 0.002,
    decay: 0.8,
    release: 0.5,
  },
};

/* unpitched instruments are filtered bursts of noise */
const NOISE = {
  shaker: { filter: 'highpass', frequency: 2200, Q: 0, level: 0.05, decay: 0.025 },
  rim: { filter: 'bandpass', frequency: 1700, Q: 6, level: 0.55, decay: 0.012 },
  cymbal: { filter: 'highpass', frequency: 5000, Q: 0, level: 0.09, decay: 0.7 },
};

/* anything that ends up on the record is made at this sample rate */
const RECORD_RATE = 22050;

const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function buffer(ctx, samples, rate = ctx.sampleRate) {
  const b = ctx.createBuffer(1, samples.length, rate);
  b.copyToChannel(samples, 0);
  return b;
}
/* a plain loop, because this runs during the first tap */
function whiteNoise(length, level = 1) {
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) samples[i] = level * (Math.random() * 2 - 1);
  return samples;
}

/* Schedules notes from score.js on any audio context, starting at `start`. */
export function perform(ctx, out, notes, start = 0) {
  const noise = buffer(ctx, whiteNoise(ctx.sampleRate));
  const waves = {},
    desks = {};
  const wave = (voice, harmonics) =>
    (waves[voice] ??= ctx.createPeriodicWave(
      new Float32Array(harmonics.length + 1),
      Float32Array.of(0, ...harmonics),
    ));
  /* a vibraphone's motor turns for the whole instrument, not once per note */
  const desk = (voice, tremolo) => {
    if (!tremolo) return out;
    if (!desks[voice]) {
      const bus = (desks[voice] = new GainNode(ctx, { gain: 0.8 }));
      const motor = new OscillatorNode(ctx, { frequency: tremolo });
      motor.connect(new GainNode(ctx, { gain: 0.2 })).connect(bus.gain);
      motor.start(start);
      bus.connect(out);
    }
    return desks[voice];
  };

  for (const { voice, at, len, midi, vel = 1 } of notes) {
    const t = start + at;
    const env = new GainNode(ctx, { gain: 0 });
    const strike = (level, attack, decay) => {
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level * vel, t + attack);
      env.gain.setTargetAtTime(0, t + attack, decay);
    };
    const burst = NOISE[voice];
    if (burst) {
      const { filter, frequency, Q, level, decay } = burst;
      const src = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
      strike(level, 0.001, decay);
      src.connect(new BiquadFilterNode(ctx, { type: filter, frequency, Q })).connect(env);
      env.connect(out);
      src.start(t, Math.random());
      src.stop(t + decay * 8);
    } else {
      const { harmonics, level, attack, decay, release, tremolo } = PITCHED[voice];
      const osc = new OscillatorNode(ctx, {
        frequency: hertz(midi),
        periodicWave: wave(voice, harmonics),
      });
      strike(level, attack, decay);
      env.gain.setTargetAtTime(0, t + len, release);
      osc.connect(env).connect(desk(voice, tremolo));
      osc.start(t);
      osc.stop(t + len + release * 8);
    }
  }
}

/* Mixes samples into a loop from a given place, wrapping round the end. Notes that ring on
   past the last bar therefore decay over the first one, and the join cannot be heard. */
export function mixInto(loop, samples, from) {
  for (let i = 0; i < samples.length; i++) loop[(from + i) % loop.length] += samples[i];
}

/* Plays a piece ({ seconds, notes }) once, faster than real time, into a buffer that loops
   seamlessly. The record player keeps little above 3 kHz, so a low sample rate loses nothing.
   It is recorded in short takes because an audio context works on every note it has been given
   for as long as it runs: one long take is many times slower. */
const TAKE = 4;
const TAIL = 3;
export async function recordLoop(ctx, { seconds, notes }) {
  const loop = new Float32Array(Math.round(seconds * RECORD_RATE));
  const takes = [];
  for (let start = 0; start < seconds; start += TAKE) {
    const studio = new OfflineAudioContext(1, (TAKE + TAIL) * RECORD_RATE, RECORD_RATE);
    const mine = notes
      .filter((n) => n.at >= start && n.at < start + TAKE)
      .map((n) => ({ ...n, at: n.at - start }));
    perform(studio, studio.destination, mine);
    takes.push(
      studio
        .startRendering()
        .then((take) => mixInto(loop, take.getChannelData(0), start * RECORD_RATE)),
    );
  }
  await Promise.all(takes);
  return buffer(ctx, loop, RECORD_RATE);
}

/* Surface noise for a worn record: hiss, random crackle, and one scratch that comes round
   with every turn at 33 1/3 rpm. */
const TURN = 1.8;
export function surfaceNoise(rate, turns = 9) {
  const length = turns * TURN;
  const samples = whiteNoise(Math.round(length * rate), 0.02);
  const tick = (seconds, level) => {
    const from = Math.floor(seconds * rate),
      ring = rate * 0.0006;
    for (let i = 0; i < ring * 6; i++)
      samples[(from + i) % samples.length] += level * Math.exp(-i / ring) * (Math.random() * 2 - 1);
  };
  for (let i = 0; i < length * 14; i++) tick(Math.random() * length, 0.35 * Math.random() ** 3);
  for (let i = 0; i < length * 0.7; i++) tick(Math.random() * length, 0.4 + 0.4 * Math.random());
  for (let i = 0; i < turns; i++) {
    tick(i * TURN, 0.5);
    tick(i * TURN + 0.045, 0.25);
  }
  return samples;
}

/* The record player: whatever is connected to the node it returns comes out wobbly,
   overdriven, squeezed into 300 Hz to 3 kHz and covered in dust. It does not care where the
   music comes from, so a recorded track would go through it just the same. */
export function recordPlayer(ctx, out) {
  // wow (the warped disc) and flutter (the motor): a delay that drifts bends the pitch
  const deck = new DelayNode(ctx, { delayTime: 0.01, maxDelayTime: 0.05 });
  for (const [frequency, depth] of [
    [1 / TURN, 0.0014],
    [6.3, 0.00003],
  ]) {
    const lfo = new OscillatorNode(ctx, { frequency });
    lfo.connect(new GainNode(ctx, { gain: depth })).connect(deck.delayTime);
    lfo.start();
  }

  const drive = 2.2;
  const amp = new WaveShaperNode(ctx, {
    curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(drive * (i / 512 - 1))),
    oversample: '2x',
  });

  const crackle = new AudioBufferSourceNode(ctx, {
    buffer: buffer(ctx, surfaceNoise(RECORD_RATE), RECORD_RATE),
    loop: true,
  });
  const dust = new GainNode(ctx, { gain: 3 });
  crackle.connect(dust);
  crackle.start();

  // a small speaker: steep cuts at both ends (4th-order Butterworth) and a honk in the middle
  const speaker = [
    { type: 'highpass', frequency: 300, Q: -5.3 },
    { type: 'highpass', frequency: 300, Q: 2.3 },
    { type: 'lowpass', frequency: 3000, Q: -5.3 },
    { type: 'lowpass', frequency: 3000, Q: 2.3 },
    { type: 'peaking', frequency: 1100, Q: 0.9, gain: 4 },
  ].map((options) => new BiquadFilterNode(ctx, options));

  deck.connect(amp).connect(speaker[0]);
  dust.connect(speaker[0]);
  speaker.reduce((from, to) => from.connect(to)).connect(out);
  return deck;
}
