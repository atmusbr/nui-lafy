// Camada HTTP (axios) + endpoints. baseURL trocável p/ proxy (fallback).
import axios from 'axios';
import { get } from 'svelte/store';
import { errorMessage, lastPlayed, settings, currentSong, volume, isMuted, likes, seekReset } from './stores.js';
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

// busca músicas por ids, com cache (original: eO)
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

// fluxo de play (original: f2). Resolve as 2 próximas via POST download, decide
// o modo (DJ / continuação via server/next / play|play_dj), seta a música atual,
// e registra o callback de fim-de-música que avança a fila automaticamente.
export async function playQueue(queue = [], loop = false) {
  if (queue.length === 0) {
    errorMessage.set('Não é possível tocar uma playlist vazia.');
    return;
  }
  const map = {};
  try {
    const { data } = await downloadBatch(queue.slice(0, 2));
    Object.assign(map, Object.fromEntries(data.map(s => [s._id, s])));
  } catch (e) {
    console.error(e.response ? 'HTTP Error: ' + e.response.status : 'Error without response');
    errorMessage.set('Não foi possível tocar esta música, se o problema persistir, contate o suporte.');
    return;
  }
  isMuted.set(false);
  let id = queue.shift();
  if (loop) queue.push(id);
  const cur = get(currentSong);
  let mode = 'radio';
  const song = map[id];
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

  // f0: ao terminar a faixa atual, avança a fila (e pré-baixa a próxima)
  setOnSongEnd(ended => {
    if (ended.id !== getCurrentTrackId()) return;
    console.log('Audio ended: ' + ended.id);
    id = queue.shift();
    if (loop) queue.push(id);
    else if (!id) { setCurrentTrackId(0); currentSong.set(); return; }
    const next = map[id];
    if (queue[0]) {
      retry(() => downloadSong(queue[0])).then(({ data }) => { map[data._id] = data; });
    }
    const cur2 = get(currentSong);
    nui('server', 'next', next.url).then(ok => {
      if (ok) currentSong.set({ ...next, mode: cur2.mode, played_at: gameTimer() });
    });
  });
}
