import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { get, writable } from 'svelte/store';

// Execute the current module with only its import boundaries replaced. Each
// case has fresh stores and controlled RPC replies; no FiveM or network runs.
const source = readFileSync(new URL('../src/lib/playback.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '')
  .replace(/^export /gm, '');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
};
const song = extra => Object.freeze({
  _id: 'track-a', url: 'mock://track-a', mode: 'radio', played_at: 2000,
  ...extra,
});

function setup(initial = song()) {
  const currentSong = writable(initial);
  const volume = writable(50);
  const errorMessage = writable(undefined);
  const playbackBusy = writable(false);
  const calls = [];
  let duration = 100;
  let reply = async (action, method) => {
    if (action === 'getVehicle') return 42;
    if (action === 'isInHand') return false;
    if (method === 'resume') return true;
    if (method === 'play') return { mode: 'radio' };
    return {};
  };
  const module = vm.runInNewContext(`${source}\n({
    togglePlayback, togglePlaybackMode, seekPlayback, setPlaybackVolume
  });`, {
    get, currentSong, volume, errorMessage, playbackBusy,
    gameTimer: () => 10000,
    getCurrentDuration: () => duration,
    nui: (...args) => { calls.push(args); return reply(...args); },
  }, { filename: 'playback.js' });
  return {
    ...module, currentSong, volume, errorMessage, playbackBusy, calls,
    respond: fn => { reply = fn; },
    setDuration: value => { duration = value; },
  };
}

test('pause failures preserve the playing track and release the pending lock', async t => {
  for (const reject of [false, true]) {
    await t.test(reject ? 'transport error' : 'server rejection', async () => {
      const original = song();
      const app = setup(original);
      app.respond(async action => {
        if (action === 'isInHand') return false;
        if (reject) throw new Error('offline');
        return { error: 'Sem permissão' };
      });

      assert.equal(await app.togglePlayback(), false);
      assert.strictEqual(get(app.currentSong), original);
      assert.equal(get(app.playbackBusy), false);
      assert.match(get(app.errorMessage), /offline|Sem permissão/);
    });
  }
});

test('failed resume fallback keeps the paused timestamp and original mode', async () => {
  const original = song({ paused_at: 8000, mode: 'bluetooth' });
  const app = setup(original);
  app.respond(async (action, method) => {
    if (action === 'getVehicle') return 42;
    if (method === 'resume') return false;
    return { error: 'Veículo indisponível' };
  });

  assert.equal(await app.togglePlayback(), false);
  assert.strictEqual(get(app.currentSong), original);
  assert.equal(get(app.playbackBusy), false);
  assert.deepEqual(app.calls, [
    ['server', 'resume'], ['getVehicle'],
    ['server', 'play', 42, original.url, 0.5, 4000],
  ]);
});

test('failed seek does not move the timestamp or clear paused state', async () => {
  const original = song({ paused_at: 8000 });
  const app = setup(original);
  app.respond(async action => action === 'getVehicle' ? 42 : { error: 'Falha ao buscar trecho' });

  assert.equal(await app.seekPlayback(0.6), false);
  assert.strictEqual(get(app.currentSong), original);
  assert.equal(get(app.playbackBusy), false);
  assert.equal(get(app.errorMessage), 'Falha ao buscar trecho');
});

test('seek bounds are clamped and an unavailable duration sends no RPC', async () => {
  const app = setup();
  assert.equal(await app.seekPlayback(2), true);
  assert.equal(app.calls.at(-1).at(-1), -90000);
  assert.equal(get(app.currentSong).played_at, -90000);
  assert.equal(await app.seekPlayback(-1), true);
  assert.equal(get(app.currentSong).played_at, 10000);
  const count = app.calls.length;
  for (const duration of [0, null, NaN, Infinity]) {
    app.setDuration(duration);
    await app.seekPlayback(0.5);
  }
  assert.equal(app.calls.length, count);
});

test('volume clamps and rounds the requested percentage before sending it', async () => {
  const app = setup();
  for (const [input, expected] of [[150, 100], [-10, 1], [42.6, 43]]) {
    assert.equal(await app.setPlaybackVolume(input), true);
    assert.equal(get(app.volume), expected);
    assert.deepEqual(app.calls.at(-1), ['server', 'setVolume', expected / 100]);
  }
});

test('failed volume update restores the previous value and exposes the error', async () => {
  const app = setup();
  app.volume.set(72);
  const pending = deferred();
  app.respond(() => pending.promise);

  const update = app.setPlaybackVolume(25);
  assert.equal(get(app.volume), 25);
  assert.equal(get(app.playbackBusy), true);
  pending.resolve({ error: 'Volume indisponível' });

  assert.equal(await update, false);
  assert.equal(get(app.volume), 72);
  assert.equal(get(app.playbackBusy), false);
  assert.equal(get(app.errorMessage), 'Volume indisponível');
});

test('pending control blocks repeated and competing clicks without a second RPC', async () => {
  const app = setup();
  const pending = deferred();
  app.respond(async action => action === 'isInHand' ? false : pending.promise);

  const pause = app.togglePlayback();
  await Promise.resolve();
  assert.equal(get(app.playbackBusy), true);
  assert.equal(await app.togglePlayback(), false);
  assert.equal(await app.seekPlayback(0.8), false);
  assert.equal(await app.setPlaybackVolume(90), false);
  assert.equal(get(app.volume), 50);
  assert.equal(app.calls.length, 2);

  pending.resolve({});
  assert.equal(await pause, true);
  assert.equal(get(app.currentSong).paused_at, 10000);
  assert.equal(get(app.playbackBusy), false);
});

test('late pause, resume, seek and DJ stop replies never overwrite another track', async t => {
  for (const operation of ['pause', 'resume', 'seek', 'dj-stop']) {
    await t.test(operation, async () => {
      const original = song(operation === 'resume' ? { paused_at: 8000 }
        : operation === 'dj-stop' ? { mode: 'dj' } : {});
      const app = setup(original);
      const pending = deferred();
      app.respond(async action => {
        if (action === 'getVehicle') return 42;
        if (action === 'isInHand') return false;
        return pending.promise;
      });
      const request = operation === 'seek' ? app.seekPlayback(0.5) : app.togglePlayback();
      await Promise.resolve();
      const replacement = song({ _id: 'track-b', url: 'mock://track-b', played_at: 9500 });
      app.currentSong.set(replacement);
      pending.resolve(operation === 'resume' ? true : { mode: 'radio' });

      assert.equal(await request, true);
      assert.strictEqual(get(app.currentSong), replacement);
      assert.equal(get(app.playbackBusy), false);
    });
  }
});
