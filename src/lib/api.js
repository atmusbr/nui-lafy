// Camada HTTP (axios) + endpoints. baseURL trocável p/ proxy (fallback).
import axios from 'axios';
import { get, writable } from 'svelte/store';
import { errorMessage, lastPlayed, settings, currentSong, volume, isMuted, likes, seekReset, queueSongs } from './stores.js';

export const loopMode    = writable(false);
export const shuffleMode = writable(false);
import { nui } from './nui.js';
import { gameTimer, getDJ, setOnSongEnd, getCurrentTrackId, setCurrentTrackId } from './audio.js';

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
    try { return await fn(); } catch (e) { err = e; await new Promise(r => setTimeout(r, 3000)); }
  }
  throw err;
}

// filtra explícitas/bloqueadas conforme settings (original: eL)
export function filterSongs(list) {
  const { allowExplicit, blockedWords = [] } = get(settings);
  return list.filter(s => {
    if (!allowExplicit && s.is_explicit) return false;
    const hay = (s.name + ' ' + s.author).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return !blockedWords.some(w => hay.includes(w));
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
    r.data.forEach(s => songCache[s._id] = s);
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
  const ids = playlist.songs.slice(offset, offset + 30);
  return getSongs(ids).then(res => {
    const have = res.data.map(s => s._id);
    const missing = ids.filter(id => !have.includes(id));
    if (missing.length) {
      playlist.songs = playlist.songs.filter(id => !missing.includes(id));
      missing.forEach(id => removeLike(id, false));
    }
    return res;
  });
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
export const createPlaylist = (body) => retry(() => http.post('playlists', body));      // eC
export const deletePlaylist = (id) => retry(() => http.delete('playlists/' + id));       // eD

// curtir / descurtir (original: eG / eF) — sincroniza store `likes`
export function setLike(id, liked = true) {
  likes.update(arr => {
    const list = Array.isArray(arr) ? arr.slice() : [];
    if (liked) return list.includes(id) ? list : [...list, id];
    return list.filter(x => x !== id);
  });
  return liked ? http.post('likes/' + id) : http.delete('likes/' + id);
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

function syncQueue() {
  const display = id => _map[id] ?? _meta[id] ?? { _id: id, name: '...', author: '...', image_url: '' };
  const slice = _queue.slice(0, 30);
  queueSongs.set(slice.map(display));

  const unknown = slice.filter(id => !_map[id] && !_meta[id]);
  if (unknown.length) {
    getSongs(unknown).then(({ data }) => {
      data.forEach(s => { _meta[s._id] = s; }); // só em _meta, nunca em _map
      queueSongs.set(_queue.slice(0, 30).map(display));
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
  const cur = get(currentSong);
  const ok = await nui('server', 'next', song.url);
  if (ok) {
    currentSong.set({ ...song, mode: cur?.mode ?? 'radio', played_at: gameTimer() });
  } else {
    const vehicle = await nui('getVehicle');
    const { mode: m, error } = await nui('server', 'play', vehicle, song.url, get(volume) / 100);
    if (error) { errorMessage.set(error); return; }
    currentSong.set({ ...song, mode: m, played_at: gameTimer() });
  }
}

// avança para a próxima música da fila (chamável pelo botão ou pelo fim de faixa)
export async function skipNext() {
  const curSong = _map[_id];

  // repeat-one: repete a mesma música sem avançar a fila
  if (_loop === 'one' && curSong) {
    await _switchTo(curSong);
    return;
  }

  if (curSong) _history.push(curSong);

  if (_shuffle && _queue.length > 1) {
    const idx = Math.floor(Math.random() * _queue.length);
    [_queue[0], _queue[idx]] = [_queue[idx], _queue[0]];
  }

  _id = _queue.shift();

  if (_loop === 'all') {
    if (_id) {
      _queue.push(_id);
    } else if (_history.length) {
      // fila esgotada: reconstrói do histórico
      const past = _history.map(s => s._id);
      _history.length = 0;
      _id = past.shift();
      _queue = past;
      if (_id) _queue.push(_id);
    }
  }

  if (!_id) {
    setCurrentTrackId(0);
    // mantém a última música visível como "parada" em vez de sumir do NowPlaying
    currentSong.update(s => s ? { ...s, paused_at: gameTimer() } : null);
    return;
  }

  // garante dados no mapa (shuffle pode sortear música não pré-baixada)
  let next = _map[_id];
  if (!next) {
    try {
      const { data } = await retry(() => downloadSong(_id));
      _map[data._id] = data;
      next = data;
    } catch { return; }
  }

  if (_queue[0] && !_map[_queue[0]]) {
    retry(() => downloadSong(_queue[0])).then(({ data }) => { _map[data._id] = data; syncQueue(); });
  }
  syncQueue();
  await _switchTo(next);
}

// volta para a música anterior (do histórico)
export async function skipPrev() {
  if (!_history.length) return;

  // re-insere o current na frente da fila (removendo duplicata de loop, se houver)
  if (_id) {
    const dupIdx = _queue.lastIndexOf(_id);
    if (dupIdx !== -1) _queue.splice(dupIdx, 1);
    _queue.unshift(_id);
  }

  const prev = _history.pop();
  _id = prev._id;
  _map[_id] = prev;

  syncQueue();
  await _switchTo(prev);
}

// fluxo de play (original: f2). Resolve as 2 próximas via POST download, decide
// o modo (DJ / continuação via server/next / play|play_dj), seta a música atual,
// e registra o callback de fim-de-música que avança a fila automaticamente.
export async function playQueue(queue = [], loop = false) {
  if (queue.length === 0) {
    errorMessage.set('Não é possível tocar uma playlist vazia.');
    return;
  }
  // reinicia estado de módulo para a nova fila
  _queue = [...queue];
  _loop = loop ? 'all' : 'off';
  _shuffle = false;
  _history.length = 0;
  loopMode.set(_loop);
  shuffleMode.set(false);

  try {
    const { data } = await downloadBatch(_queue.slice(0, 2));
    Object.assign(_map, Object.fromEntries(data.map(s => [s._id, s])));
  } catch (e) {
    console.error(e.response ? 'HTTP Error: ' + e.response.status : 'Error without response');
    errorMessage.set('Não foi possível tocar esta música, se o problema persistir, contate o suporte.');
    return;
  }
  isMuted.set(false);
  _id = _queue.shift();
  if (_loop === 'all') _queue.push(_id);
  const cur = get(currentSong);
  let mode = 'radio';
  const song = _map[_id];
  const dj = getDJ();
  if (dj && cur?.mode == 'dj' && (await nui('server', 'next', song.url))) {
    mode = 'dj';
  } else if (cur != null && !dj && (await nui('server', 'next', song.url))) {
    mode = cur.mode;
  } else {
    const vehicle = await nui('getVehicle');
    const { mode: m, error } = await (dj
      ? await nui('server', 'play_dj', dj - 1, song.url, get(volume) / 100)
      : await nui('server', 'play', vehicle, song.url, get(volume) / 100));
    if (error) { errorMessage.set(error); return; }
    mode = m;
  }
  currentSong.set({ ...song, mode, played_at: gameTimer(), paused_at: undefined });
  seekReset.set();
  syncQueue();

  // f0: ao terminar a faixa atual, avança a fila via skipNext
  setOnSongEnd(ended => {
    const trackId = getCurrentTrackId();
    if (trackId !== 0 && ended.id !== trackId) return;
    skipNext();
  });
}
