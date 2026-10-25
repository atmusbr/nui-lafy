import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'svelte/store';

// Imports reais da aplicação; apenas as bordas HTTP/NUI/Audio são simuladas.
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.window = { GetParentResourceName: () => 'lafy' };
class FakeAudio {
  duration = 180;
  paused = true;
  pauseCount = 0;
  listeners = new Map();
  addEventListener(name, fn) { this.listeners.set(name, fn); }
  emit(name) { this.listeners.get(name)?.(); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; this.pauseCount++; }
}
globalThis.Audio = FakeAudio;

const api = await import('../src/lib/api.js');
const stores = await import('../src/lib/stores.js');
const audio = await import('../src/lib/audio.js');
const { nui } = await import('../src/lib/nui.js');
let httpCalls, nuiCalls, serveHttp, serveNui;
const song = (id, extra = {}) => ({ _id: id, name: id, author: 'Autor', url: `mock://${id}`, ...extra });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
};
const reply = (config, data) => ({ data, status: 200, statusText: 'OK', headers: {}, config, request: {} });

beforeEach(() => {
  httpCalls = [];
  nuiCalls = [];
  stores.likes.set([]);
  stores.currentSong.set(undefined);
  stores.errorMessage.set(undefined);
  stores.settings.update(s => ({ ...s, allowExplicit: true, blockedWords: [] }));
  stores.playerPos.set({ x: 0, y: 0, z: 0, interior: 0 });
  stores.isMuted.set(false);
  stores.localVolume.set(100);
  audio.setDJ(null);
  audio.setCurrentTrackId(0);
  audio.setGameBase(10000);
  serveHttp = async config => {
    if (config.url === 'download') return JSON.parse(config.data).songs.map(id => song(id));
    if (config.url === 'playlist') return config.params.songs.split(',').map(id => song(id));
    if (config.url.endsWith('/download')) return song(config.url.split('/')[0]);
    return {};
  };
  serveNui = async (action, args) => {
    if (action === 'getVehicle') return 0;
    if (args[0] === 'play') return { mode: 'radio' };
    if (args[0] === 'next') return true;
    return {};
  };
  api.http.defaults.adapter = async config => {
    httpCalls.push(config);
    return reply(config, await serveHttp(config));
  };
  globalThis.fetch = async (url, options) => {
    const action = url.split('/').pop();
    const args = JSON.parse(options.body);
    nuiCalls.push({ action, args });
    return { ok: true, json: async () => serveNui(action, args) };
  };
});

test('abrir playlist filtrada não altera músicas nem remove curtidas', async () => {
  stores.likes.set(['explicit-read']);
  stores.settings.update(s => ({ ...s, allowExplicit: false }));
  serveHttp = async () => [song('explicit-read', { is_explicit: true })];
  const playlist = { songs: ['explicit-read'] };

  const result = await api.loadPlaylist(playlist);

  assert.deepEqual(result.data, []);
  assert.deepEqual(playlist.songs, ['explicit-read']);
  assert.deepEqual(get(stores.likes), ['explicit-read']);
  assert.equal(httpCalls.length, 1);
  assert.equal(httpCalls[0].method, 'get');
});

test('cursor avança por IDs consultados mesmo com página inteira filtrada', async () => {
  const ids = Array.from({ length: 31 }, (_, i) => `page-${i}`);
  stores.settings.update(s => ({ ...s, allowExplicit: false }));
  serveHttp = async config => config.params.songs.split(',')
    .map(id => song(id, { is_explicit: id !== 'page-30' }));

  const first = await api.loadPlaylist({ songs: ids });
  const second = await api.loadPlaylist({ songs: ids }, first.nextOffset);

  assert.deepEqual(first.data, []);
  assert.equal(first.nextOffset, 30);
  assert.equal(first.hasMore, true);
  assert.deepEqual(second.data.map(s => s._id), ['page-30']);
  assert.equal(second.nextOffset, 31);
  assert.equal(second.hasMore, false);
  assert.equal(httpCalls[1].params.songs, 'page-30');
});

test('curtida bloqueia duplicata e desfaz somente o ID que falhou', async () => {
  const pending = deferred();
  serveHttp = config => config.url === 'likes/failed-like' ? pending.promise : {};

  const first = api.setLike('failed-like');
  const duplicate = api.toggleLike('failed-like');
  await api.setLike('other-like');
  assert.strictEqual(first, duplicate);
  pending.reject(new Error('offline'));

  assert.equal(await first, null);
  assert.deepEqual(get(stores.likes), ['other-like']);
  assert.equal(httpCalls.filter(c => c.url === 'likes/failed-like').length, 1);
  assert.match(get(stores.errorMessage), /curtida/);
});

test('fim da fila envia stop uma vez e pausa o áudio antes de marcar parada', async () => {
  await api.playQueue(['queue-end']);
  const sound = { id: 42, url: 'mock://queue-end', x: 0, y: 0, z: 0,
    range: 50, volume: 1, interior: 0, isCurrent: true, created_at: 0 };
  audio.setSound(sound);
  audio.refresh();
  assert.equal(sound.audio.paused, false);
  const pending = deferred();
  serveNui = (action, args) => args[0] === 'stop' ? pending.promise : {};

  const first = api.skipNext();
  const duplicate = api.skipNext();
  await Promise.resolve();
  assert.strictEqual(first, duplicate);
  assert.equal(get(stores.currentSong).paused_at, undefined);
  pending.resolve({});
  assert.equal(await first, true);

  assert.equal(nuiCalls.filter(c => c.args[0] === 'stop').length, 1);
  assert.equal(sound.audio.paused, true);
  assert.equal(audio.getCurrentTrackId(), 0);
  assert.ok(get(stores.currentSong).paused_at > 0);
  assert.deepEqual(get(stores.queueSongs), []);
});

test('troca rejeitada mantém a faixa atual e a próxima tentativa não pula a fila', async () => {
  await api.playQueue(['keep-current', 'keep-next']);
  serveNui = async () => ({ error: 'Reprodução indisponível' });

  assert.equal(await api.skipNext(), false);
  assert.equal(get(stores.currentSong)._id, 'keep-current');
  assert.deepEqual(get(stores.queueSongs).map(s => s._id), ['keep-next']);
  serveNui = async () => true;
  assert.equal(await api.skipNext(), true);
  assert.equal(get(stores.currentSong)._id, 'keep-next');
});

test('download sem faixa inicial não destrói a reprodução anterior', async () => {
  await api.playQueue(['previous']);
  serveHttp = async () => [];
  const before = nuiCalls.length;

  assert.equal(await api.playQueue(['missing']), false);
  assert.equal(get(stores.currentSong)._id, 'previous');
  assert.equal(nuiCalls.length, before);
  assert.match(get(stores.errorMessage), /indisponível/);
});

const attachSound = id => {
  const sound = { id, url: 'mock://ended', x: 0, y: 0, z: 0, range: 50,
    volume: 1, interior: 0, isCurrent: true, created_at: 0 };
  audio.setSound(sound);
  return sound;
};
const flush = () => new Promise(resolve => setImmediate(resolve));

test('fim da música durante controle pendente avança quando a trava libera', async () => {
  await api.playQueue(['auto-current', 'auto-next']);
  const sound = attachSound(101);
  api.playbackBusy.set(true);
  sound.audio.emit('ended');
  assert.equal(get(stores.currentSong)._id, 'auto-current');
  assert.equal(nuiCalls.filter(c => c.args[0] === 'next').length, 0);

  api.playbackBusy.set(false);
  await flush();

  assert.equal(get(stores.currentSong)._id, 'auto-next');
  assert.equal(nuiCalls.filter(c => c.args[0] === 'next').length, 1);
  audio.removeSound(101);
});

test('seek durante controle pendente invalida o evento ended antigo', async () => {
  await api.playQueue(['seek-current', 'seek-next']);
  const sound = attachSound(102);
  api.playbackBusy.set(true);
  sound.audio.emit('ended');
  stores.currentSong.update(s => ({ ...s, played_at: s.played_at - 5000 }));
  api.playbackBusy.set(false);
  await flush();

  assert.equal(get(stores.currentSong)._id, 'seek-current');
  assert.equal(nuiCalls.filter(c => c.args[0] === 'next').length, 0);
  audio.removeSound(102);
});

test('reiniciar a mesma faixa invalida ended antigo mesmo com o mesmo timestamp', async t => {
  t.mock.method(Date, 'now', () => 500000);
  audio.setGameBase(10000);
  await api.playQueue(['restart-same', 'restart-next']);
  const sound = attachSound(103);
  const pending = deferred();
  serveHttp = async config => config.url === 'download' ? pending.promise : [];

  const restarting = api.playQueue(['restart-same', 'restart-next']);
  await Promise.resolve();
  sound.audio.emit('ended');
  pending.resolve([song('restart-same'), song('restart-next')]);
  await restarting;
  await flush();

  assert.equal(get(stores.currentSong)._id, 'restart-same');
  assert.equal(nuiCalls.filter(c => c.args[0] === 'next').length, 1);
  audio.removeSound(103);
});

test('fila pula faixas filtradas no início e no avanço sem apagar dados', async () => {
  const ids = ['blocked-start', 'allowed-start', 'blocked-middle', 'allowed-end'];
  stores.likes.set(ids);
  stores.settings.update(s => ({ ...s, allowExplicit: false }));
  const resolve = id => song(id, { is_explicit: id.startsWith('blocked') });
  serveHttp = async config => {
    if (config.url === 'download') return JSON.parse(config.data).songs.map(resolve);
    if (config.url === 'playlist') return config.params.songs.split(',').map(resolve);
    return resolve(config.url.split('/')[0]);
  };

  assert.equal(await api.playQueue(ids), true);
  assert.equal(get(stores.currentSong)._id, 'allowed-start');
  assert.equal(await api.skipNext(), true);
  assert.equal(get(stores.currentSong)._id, 'allowed-end');
  assert.deepEqual(get(stores.likes), ids);
  assert.equal(httpCalls.some(c => c.method === 'delete'), false);
});

test('playlist inteiramente filtrada não inicia som nem entra em repetição infinita', async () => {
  stores.settings.update(s => ({ ...s, allowExplicit: false }));
  serveHttp = async config => JSON.parse(config.data).songs.map(id => song(id, { is_explicit: true }));

  assert.equal(await api.playQueue(['blocked-only'], true), false);
  assert.equal(nuiCalls.length, 0);
  assert.equal(get(api.playbackBusy), false);
  assert.match(get(stores.errorMessage), /Nenhuma música/);
});

test('bridge rejeita falha HTTP e preserva erros de domínio para o chamador', async () => {
  serveNui = async () => ({ error: 'Sem permissão' });
  assert.deepEqual(await nui('server', 'play'), { error: 'Sem permissão' });
  globalThis.fetch = async () => ({ ok: false });
  await assert.rejects(nui('server', 'play'), /comunicar com o jogo/);
});

test('bridge cancela chamada sem resposta após o prazo', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(Object.assign(new Error(), { name: 'AbortError' })));
  });
  const request = nui('server', 'play');
  t.mock.timers.tick(30000);
  await assert.rejects(request, /demorou para responder/);
});

test('mesas DJ usam o ID publicado, incluindo zero e IDs esparsos', async () => {
  serveNui = async (action, args) => args[0] === 'play_dj' ? { mode: 'dj' } : 0;
  for (const id of [0, 41]) {
    stores.currentSong.set(undefined);
    audio.setDJ(id);
    assert.equal(await api.playQueue([`dj-${id}`]), true);
    assert.equal(get(stores.currentSong).mode, 'dj');
    assert.equal(nuiCalls.at(-1).args[0], 'play_dj');
    assert.equal(nuiCalls.at(-1).args[1], id);
  }
  for (const invalid of [null, false, '0', -1, 1.5, Infinity]) {
    audio.setDJ(invalid);
    assert.equal(audio.getDJ(), null);
  }
});

test('trocar da mesa zero para outra mesa não continua na mesa anterior', async () => {
  let playingTable = null;
  serveNui = async (action, args) => {
    if (args[0] === 'play_dj') { playingTable = args[1]; return { mode: 'dj' }; }
    if (args[0] === 'next') return playingTable === args[2];
    return 0;
  };
  audio.setDJ(0);
  await api.playQueue(['table-zero']);
  audio.setDJ(41);
  await api.playQueue(['table-forty-one']);

  assert.equal(playingTable, 41);
  assert.deepEqual(nuiCalls.filter(c => c.args[0] === 'next').map(c => c.args),
    [['next', 'mock://table-forty-one', 41]]);
  assert.equal(nuiCalls.filter(c => c.args[0] === 'play_dj').length, 2);
});

test('sair do DJ e escolher outra música inicia o rádio', async () => {
  serveNui = async (action, args) => {
    if (args[0] === 'play_dj') return { mode: 'dj' };
    if (args[0] === 'play') return { mode: 'radio' };
    return 0;
  };
  audio.setDJ(0);
  await api.playQueue(['leaving-dj']);
  audio.setDJ(null);
  await api.playQueue(['starting-radio']);

  assert.equal(get(stores.currentSong).mode, 'radio');
  assert.equal(nuiCalls.some(c => c.args[0] === 'next'), false);
  assert.equal(nuiCalls.at(-1).args[0], 'play');
});

test('fila DJ continua em segundo plano após fechar a interface', async () => {
  serveNui = async (action, args) => {
    if (args[0] === 'play_dj') return { mode: 'dj' };
    if (args[0] === 'next') return true;
    return 0;
  };
  audio.setDJ(0);
  await api.playQueue(['background-dj', 'background-next']);
  audio.setDJ(null);
  assert.equal(await api.skipNext(), true);

  assert.equal(get(stores.currentSong).mode, 'dj');
  assert.deepEqual(nuiCalls.at(-1).args, ['next', 'mock://background-next']);
  assert.equal(nuiCalls.filter(c => c.args[0] === 'play_dj').length, 1);
});

test('fechar e reabrir a mesma mesa preserva avanço automático da fila', async t => {
  serveNui = async (action, args) => {
    if (args[0] === 'play_dj') return { mode: 'dj' };
    if (args[0] === 'next') return true;
    return 0;
  };
  audio.setDJ(0);
  await api.playQueue(['reopen-current', 'reopen-next']);
  const sound = attachSound('DJ0');
  t.after(() => audio.removeSound('DJ0'));
  audio.setDJ(null);
  audio.setDJ(0);
  sound.audio.emit('ended');
  await flush();

  assert.equal(get(stores.currentSong)._id, 'reopen-next');
  assert.equal(get(stores.currentSong).mode, 'dj');
  assert.deepEqual(nuiCalls.at(-1).args, ['next', 'mock://reopen-next']);
});

test('troca de dono da mesma fonte atualiza controle nos dois sentidos', t => {
  const sound = attachSound('DJ41');
  t.after(() => audio.removeSound('DJ41'));
  let ended = 0;
  audio.setOnSongEnd(() => ended++);
  assert.equal(audio.getCurrentTrackId(), 'DJ41');

  audio.setSound({ id: 'DJ41', isCurrent: false });
  sound.audio.emit('ended');
  assert.equal(audio.getCurrentTrackId(), 0);
  assert.equal(ended, 0, 'o novo dono controla o avanço da fila');

  audio.setSound({ id: 'DJ41', isCurrent: true });
  assert.equal(audio.getCurrentTrackId(), 'DJ41');
  audio.updateSound('DJ41', { isCurrent: false });
  assert.equal(audio.getCurrentTrackId(), 0);
  audio.updateSound('DJ41', { isCurrent: true });
  assert.equal(audio.getCurrentTrackId(), 'DJ41');
  sound.audio.emit('ended');
  assert.equal(ended, 1);

  audio.setCurrentTrackId(0);
  audio.updateSound('DJ41', { x: 1 });
  assert.equal(audio.getCurrentTrackId(), 0, 'posição não recupera controle abandonado');
});

test('evento ended de uma fonte removida não afeta sua substituta', t => {
  const previous = attachSound('DJ0');
  let ended = 0;
  audio.setOnSongEnd(() => ended++);
  audio.removeSound('DJ0');
  assert.equal(audio.getCurrentTrackId(), 0);
  const replacement = attachSound('DJ0');
  t.after(() => audio.removeSound('DJ0'));

  previous.audio.emit('ended');
  assert.equal(ended, 0);
  replacement.audio.emit('ended');
  assert.equal(ended, 1);
});
