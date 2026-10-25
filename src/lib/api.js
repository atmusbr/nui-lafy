// Camada HTTP (axios) + endpoints. baseURL trocável p/ proxy (fallback).
import axios from 'axios';
import { get, writable } from 'svelte/store';
import { errorMessage, lastPlayed, settings, currentSong, volume, isMuted, likes, seekReset, queueSongs } from './stores.js';

export const loopMode    = writable(false);
export const shuffleMode = writable(false);
export const playbackBusy = writable(false);
import { nui } from './nui.js';
import { gameTimer, getDJ, setOnSongEnd, getCurrentTrackId, setCurrentTrackId, removeSound } from './audio.js';

export const ORIGIN = 'https://lafy.jesteriruka.dev';
export const PROXY = 'https://proxy.jesteriruka.dev/https/lafy.jesteriruka.dev';
export const STORAGE = 'https://storage.trilio.xyz';

// Decifra a resposta binária do backend (original: ex()).
// Layout: [32 bytes de chave][payload]. Para cada par (i, i+1) do payload:
//   out[i/2] = (payload[i] ^ k) + (payload[i+1] ^ k),  k = key[(i/2) % 32]
// (soma em Uint8Array satura mod 256). Resultado é UTF-8 → JSON.
export function decryptBinary(buffer) {
  const u8 = new Uint8Array(buffer);
  const key = u8.slice(0, 32);
  const payload = u8.slice(32);
  const out = new Uint8Array(Math.floor(payload.length / 2));
  for (let i = 0; i < payload.length; i += 2) {
    const k = key[(i / 2) % key.length];
    out[i / 2] = (payload[i] ^ k) + (payload[i + 1] ^ k);
  }
  try { return JSON.parse(new TextDecoder('utf-8').decode(out)); } catch { return {}; }
}

// transformResponse original (ey): decide pelo content-type.
function transformResponse(data, headers) {
  // dev/mock: o adapter já devolve objeto JS pronto → passa direto.
  if (data == null) return data;
  const isBinary = data instanceof ArrayBuffer || ArrayBuffer.isView(data);
  if (!isBinary && typeof data === 'object') return data;

  const ct = (headers && (headers['content-type'] || headers['Content-Type'])) || '';
  if (ct.includes('octet-stream')) return decryptBinary(data);

  const text = typeof data === 'string' ? data : new TextDecoder('utf-8').decode(data);
  try { return JSON.parse(text); } catch { return text; }
}

// instância axios (original: ey = axios.create)
export const http = axios.create({
  baseURL: ORIGIN + '/client',
  headers: { 'x-version': 2 },
  timeout: 60000,
  responseType: 'arraybuffer',
  transformResponse: [transformResponse],
});

export function useProxy() {
  http.defaults.baseURL = PROXY + '/client';
}

// cache de músicas por id (original: eN)
const songCache = {};

// retry helper (original: eS)
async function retry(fn, n = 3) {
  let err;
  for (let i = 0; i < n; i++) {
    try { return await fn(); } catch (e) {
      err = e;
      if (e.response?.status >= 400 && e.response?.status < 500) break;
      if (i < n - 1) await new Promise(r => setTimeout(r, 3000));
    }
  }
  throw err;
}

// filtra explícitas/bloqueadas conforme settings (original: eL)
export function filterSongs(list) {
  const { allowExplicit, blockedWords = [] } = get(settings);
  const normalize = value => String(value ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const blocked = Array.isArray(blockedWords) ? blockedWords.map(normalize).filter(Boolean) : [];
  return (Array.isArray(list) ? list : []).filter(s => {
    if (!s || !s._id) return false;
    if (!allowExplicit && s.is_explicit) return false;
    const hay = normalize(s.name + ' ' + s.author);
    return !blocked.some(w => hay.includes(w));
  });
}

// busca músicas por título (original: eM)
export function search(title) {
  return http.get('search', { params: { title } }).then(r => {
    r.data = filterSongs(r.data);
    return r;
  });
}

// busca músicas por ids, com cache (original: eO) — usado internamente (fila, playlists)
export async function getSongs(ids) {
  if (!ids.length) return { status: 200, data: [] };
  if (ids.every(id => id in songCache)) {
    return { status: 200, data: filterSongs(ids.map(id => songCache[id])) };
  }
  return http.get('playlist', { params: { songs: ids.join(',') } }).then(r => {
    if (!Array.isArray(r.data)) throw new Error('Resposta de músicas inválida.');
    r.data.forEach(s => { if (s?._id) songCache[s._id] = s; });
    return { ...r, data: filterSongs(r.data) };
  });
}

// busca músicas sem cache — para exibição de histórico recente
export function fetchSongs(ids) {
  if (!ids.length) return Promise.resolve([]);
  return http.get('playlist', { params: { songs: ids.join(',') } })
    .then(r => filterSongs(r.data));
}

// carrega 30 músicas de uma playlist a partir de offset (original: eP)
export function loadPlaylist(playlist, offset = 0) {
  const allIds = Array.isArray(playlist?.songs) ? playlist.songs : [];
  const start = Math.max(0, Math.trunc(Number(offset) || 0));
  const ids = allIds.slice(start, start + 30);
  const nextOffset = Math.min(start + ids.length, allIds.length);
  // O cursor conta IDs consultados, inclusive os ocultados pelo filtro. Ler uma
  // playlist nunca deve apagar curtidas ou alterar sua lista persistida.
  return getSongs(ids).then(res => ({ ...res, nextOffset, hasMore: nextOffset < allIds.length }));
}

// registra no histórico (original: eH)
export function pushHistory(type, id) {
  return retry(() => http.post('history', { type, id })).then(r => {
    lastPlayed.set(r.data.last_played);
    return r;
  });
}

// download/stream url da música (original: eR)
export function downloadSong(song) {
  const id = typeof song === 'object' ? song._id : song;
  return http.post(id + '/download');
}

// download em lote — resolve metadados+stream das próximas músicas (original: eQ)
export function downloadBatch(songs) {
  return http.post('download', { songs });
}

// playlists CRUD
// POST de criação não é repetido automaticamente: uma resposta perdida não
// significa que o servidor deixou de criar a playlist.
export const createPlaylist = (body) => http.post('playlists', body);
export const deletePlaylist = (id) => retry(() => http.delete('playlists/' + id));       // eD

// curtir / descurtir (original: eG / eF) — sincroniza store `likes`
const pendingLikes = new Map();

function updateLike(id, liked) {
  likes.update(arr => {
    const list = Array.isArray(arr) ? arr.slice() : [];
    if (liked) return list.includes(id) ? list : [...list, id];
    return list.filter(x => x !== id);
  });
}

export function setLike(id, liked = true) {
  if (!id) return Promise.resolve(null);
  if (pendingLikes.has(id)) return pendingLikes.get(id);
  const wasLiked = Array.isArray(get(likes)) && get(likes).includes(id);
  updateLike(id, liked);
  const request = (liked ? http.post('likes/' + id) : http.delete('likes/' + id))
    .catch(() => {
      // Desfaz apenas este ID, preservando outras curtidas feitas em paralelo.
      updateLike(id, wasLiked);
      errorMessage.set('Não foi possível atualizar sua curtida. Tente novamente.');
      return null;
    })
    .finally(() => pendingLikes.delete(id));
  pendingLikes.set(id, request);
  return request;
}
// alterna conforme estado atual no store
export function toggleLike(song) {
  const id = typeof song === 'object' ? song._id : song;
  const arr = get(likes);
  const liked = Array.isArray(arr) && arr.includes(id);
  return setLike(id, !liked);
}
export function removeLike(id) {
  return setLike(id, false);
}

// estado da fila — módulo-level para que skipNext/skipPrev possam acessar
let _queue = [];
let _map = {};        // songs com URL (downloadBatch/downloadSong) — usadas pra tocar
let _meta = {};       // metadata sem URL (getSongs) — só pra exibir na fila
let _id = null;
let _loop = 'off'; // 'off' | 'all' | 'one'
let _shuffle = false;
const _history = []; // músicas já tocadas (para skipPrev)
let queueRequest = null;
let playbackGeneration = 0;
let pendingSongEnd = null;

function advanceEndedSong(ended) {
  const song = get(currentSong);
  if (!song || ended.id === 0 || ended.id !== getCurrentTrackId()) return;
  const pending = { trackId: ended.id, songId: song._id, playedAt: song.played_at, generation: playbackGeneration };
  if (get(playbackBusy)) pendingSongEnd = pending;
  else finishPendingEnd(pending);
}

function finishPendingEnd(pending) {
  const song = get(currentSong);
  if (pending.generation !== playbackGeneration || pending.trackId !== getCurrentTrackId()
      || song?._id !== pending.songId || song?.played_at !== pending.playedAt || song?.paused_at != null) return;
  skipNext();
}

// Controles como volume também compartilham playbackBusy. Um ended recebido
// durante a requisição é retomado após o unlock, salvo se houve seek/troca/pausa.
playbackBusy.subscribe(busy => {
  if (busy || !pendingSongEnd) return;
  const pending = pendingSongEnd;
  pendingSongEnd = null;
  queueMicrotask(() => {
    if (get(playbackBusy)) pendingSongEnd ??= pending;
    else finishPendingEnd(pending);
  });
});

function withQueueLock(action) {
  if (queueRequest) return queueRequest;
  if (get(playbackBusy)) return Promise.resolve(false);
  playbackBusy.set(true);
  queueRequest = Promise.resolve().then(action).catch(error => {
    errorMessage.set(error.message || 'Não foi possível atualizar a reprodução. Tente novamente.');
    return false;
  }).finally(() => {
    queueRequest = null;
    playbackBusy.set(false);
  });
  return queueRequest;
}

function checkReply(reply) {
  if (reply?.error) throw new Error(reply.error);
  return reply;
}

function syncQueue() {
  const known = id => _map[id] ?? _meta[id] ?? songCache[id];
  const visible = id => !known(id) || filterSongs([known(id)]).length;
  const display = id => known(id) ?? { _id: id, name: '...', author: '...', image_url: '' };
  const slice = _queue.filter(visible).slice(0, 30);
  queueSongs.set(slice.map(display));

  const unknown = slice.filter(id => !known(id));
  if (unknown.length) {
    getSongs(unknown).then(({ data }) => {
      data.forEach(s => { _meta[s._id] = s; }); // só em _meta, nunca em _map
      queueSongs.set(_queue.filter(visible).slice(0, 30).map(display));
    }).catch(() => {});
  }
}

export function toggleLoop() {
  const next = _loop === 'off' ? 'all' : _loop === 'all' ? 'one' : 'off';
  _loop = next;
  loopMode.set(_loop);
}

export function toggleShuffle() {
  _shuffle = !_shuffle;
  shuffleMode.set(_shuffle);
}

// troca a faixa no servidor usando 'next' (ou 'play' como fallback) e atualiza currentSong
async function _switchTo(song) {
  if (!song?.url || !filterSongs([song]).length) throw new Error('Esta música está indisponível para reprodução.');
  const cur = get(currentSong);
  const ok = checkReply(await nui('server', 'next', song.url));
  if (ok) {
    playbackGeneration++;
    currentSong.set({ ...song, mode: cur?.mode ?? 'radio', played_at: gameTimer() });
  } else {
    const vehicle = await nui('getVehicle');
    const dj = getDJ();
    const { mode: m } = checkReply(await (dj != null
      ? nui('server', 'play_dj', dj, song.url, get(volume) / 100)
      : nui('server', 'play', vehicle, song.url, get(volume) / 100))) || {};
    playbackGeneration++;
    currentSong.set({ ...song, mode: m, played_at: gameTimer() });
  }
  return true;
}

// avança para a próxima música da fila (chamável pelo botão ou pelo fim de faixa)
export function skipNext() {
  return withQueueLock(async () => {
    const curSong = _map[_id];

    // repeat-one: repete a mesma música sem avançar a fila
    if (_loop === 'one' && curSong && filterSongs([curSong]).length) {
      await _switchTo(curSong);
      return true;
    }

    // Só confirma a fila depois de o jogo aceitar a troca/parada.
    const nextQueue = [..._queue];
    const nextHistory = [..._history];
    if (curSong) nextHistory.push(curSong);

    if (_shuffle && nextQueue.length > 1) {
      const idx = Math.floor(Math.random() * nextQueue.length);
      [nextQueue[0], nextQueue[idx]] = [nextQueue[idx], nextQueue[0]];
    }

    let nextId = nextQueue.shift();

    if (_loop === 'all' && !nextId && nextHistory.length) {
        // fila esgotada: reconstrói do histórico
        const past = [...new Set(nextHistory.map(s => s._id))];
        nextHistory.length = 0;
        nextId = past.shift();
        nextQueue.push(...past);
    }

    let next;
    while (nextId) {
      next = _map[nextId];
      if (!next) {
        const { data } = await downloadSong(nextId);
        if (!data?._id || !data.url) throw new Error('Esta música está indisponível para reprodução.');
        _map[data._id] = data;
        next = data;
      }
      if (filterSongs([next]).length) break;
      // Apenas a fila transitória muda: a playlist e as curtidas são preservadas.
      nextId = nextQueue.shift();
    }
    if (nextId && _loop === 'all') nextQueue.push(nextId);

    if (!nextId) {
      checkReply(await nui('server', 'stop'));
      removeSound(getCurrentTrackId());
      setCurrentTrackId(0);
      playbackGeneration++;
      const now = gameTimer();
      currentSong.update(s => s ? { ...s, played_at: now, paused_at: now } : null);
    } else {
      await _switchTo(next);
    }

    _id = nextId;
    _queue = nextQueue;
    _history.splice(0, _history.length, ...nextHistory);
    if (_queue[0] && !_map[_queue[0]]) {
      downloadSong(_queue[0]).then(({ data }) => {
        if (data?._id && data.url) _map[data._id] = data;
        syncQueue();
      }).catch(() => {}); // A próxima ação tentará resolver o stream novamente.
    }
    syncQueue();
    return true;
  });
}

// volta para a música anterior (do histórico)
export function skipPrev() {
  return withQueueLock(async () => {
    if (!_history.length) return false;
    const prev = _history[_history.length - 1];
    await _switchTo(prev);

    // re-insere o current na frente da fila (removendo duplicata de loop, se houver)
    if (_id) {
      const dupIdx = _queue.lastIndexOf(_id);
      if (dupIdx !== -1) _queue.splice(dupIdx, 1);
      _queue.unshift(_id);
    }

    _history.pop();
    _id = prev._id;
    _map[_id] = prev;

    syncQueue();
    return true;
  });
}

// fluxo de play (original: f2). Resolve as 2 próximas via POST download, decide
// o modo (DJ / continuação via server/next / play|play_dj), seta a música atual,
// e registra o callback de fim-de-música que avança a fila automaticamente.
export function playQueue(queue = [], loop = false) {
  return withQueueLock(async () => {
    if (!Array.isArray(queue) || queue.length === 0) {
      errorMessage.set('Não é possível tocar uma playlist vazia.');
      return false;
    }
    const nextQueue = [...new Set(queue.filter(Boolean))];
    const { data } = await downloadBatch(nextQueue.slice(0, 2));
    if (!Array.isArray(data)) throw new Error('Não foi possível carregar esta música.');
    const nextMap = Object.fromEntries(data.filter(s => s?._id && s.url).map(s => [s._id, s]));
    let song = nextMap[nextQueue[0]];
    if (!song) throw new Error('Esta música está indisponível para reprodução.');
    while (!filterSongs([song]).length) {
      nextQueue.shift();
      if (!nextQueue.length) throw new Error('Nenhuma música desta playlist está disponível para reprodução.');
      song = nextMap[nextQueue[0]];
      if (!song) {
        const { data: downloaded } = await downloadSong(nextQueue[0]);
        if (!downloaded?._id || !downloaded.url) throw new Error('Esta música está indisponível para reprodução.');
        song = nextMap[downloaded._id] = downloaded;
      }
    }
    const cur = get(currentSong);
    let mode = 'radio';
    const dj = getDJ();
    if (dj != null && cur?.mode == 'dj' && checkReply(await nui('server', 'next', song.url, dj))) {
      mode = 'dj';
    } else if (cur != null && cur.mode !== 'dj' && dj == null && checkReply(await nui('server', 'next', song.url, false))) {
      mode = cur.mode;
    } else {
      const vehicle = await nui('getVehicle');
      const { mode: m } = checkReply(await (dj != null
        ? nui('server', 'play_dj', dj, song.url, get(volume) / 100)
        : nui('server', 'play', vehicle, song.url, get(volume) / 100))) || {};
      mode = m;
    }
    _queue = nextQueue;
    _id = _queue.shift();
    _loop = loop ? 'all' : 'off';
    if (loop) _queue.push(_id);
    _shuffle = false;
    _history.length = 0;
    _map = nextMap;
    loopMode.set(_loop);
    shuffleMode.set(false);
    isMuted.set(false);
    playbackGeneration++;
    currentSong.set({ ...song, mode, played_at: gameTimer(), paused_at: undefined });
    seekReset.set();
    syncQueue();

    // f0: ao terminar a faixa atual, avança a fila via skipNext
    setOnSongEnd(advanceEndedSong);
    return true;
  });
}
