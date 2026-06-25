// Stores reconstruídos. Mapa nome-original -> semântico:
//  ea -> currentSong   e9 -> seekReset    eb -> playlistTick  ec -> currentPlaylist
//  ed -> errorMessage  ef -> busy         ej -> isMuted(LS)   ek -> volume(LS,50)
//  em -> localVolume(LS,100)  ep -> lastPlayed(LS)  eq -> likes(LS)  eu -> playlists(LS)
//  ev -> settings      eU -> playerPos
import { writable } from 'svelte/store';

// store persistido em localStorage (original: eg)
function persisted(key, initial, sync = true) {
  let start = initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) start = JSON.parse(raw);
  } catch {}
  const s = writable(start);
  if (sync) s.subscribe(v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} });
  return s;
}

// store de array persistido. Os dados reais chegam do client/servidor; o valor
// inicial 'migrated' (sentinela de migração) NÃO é array, então coage p/ [] para
// os consumidores nunca quebrarem em .filter/.slice/#each.
function persistedArray(key) {
  let start = [];
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const v = JSON.parse(raw);
      if (Array.isArray(v)) start = v;
    }
  } catch {}
  const s = writable(start);
  s.subscribe(v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} });
  return s;
}

export const currentSong      = writable(undefined); // ea
export const accentColor      = writable({ r: 60, g: 60, b: 100 });
export const queueSongs       = writable([]);
export const showNowPlaying   = writable(false);
export const seekReset       = writable(undefined); // e9 (pulso de reset do seek)
// eb: música atualmente selecionada para o menu de opções (ContextMenu).
// .set(song) abre o menu para essa música; .set() (sem argumento) fecha.
export const contextMenu     = writable(undefined); // eb
export const playlistTick    = writable(undefined); // (sinal: playlists mudaram)
export const currentPlaylist = writable(undefined); // ec
export const errorMessage    = writable(undefined); // ed
export const busy            = writable(false);     // ef

export const isMuted     = persisted('isMuted', false);          // ej
export const volume      = persisted('volume', 50);              // ek
export const localVolume = persisted('localVolume', 100);        // em
export const lastPlayed  = writable([]); // ep (histórico) — fonte de verdade é o servidor
export const likes       = persistedArray('likes');      // eq
export const playlists   = persistedArray('playlists');  // eu

// configurações vindas do client (paranoia/explicit/blocked) — original ev
export const settings = writable({
  baseVolume: 0.5,
  isMuted: false,
  blockedWords: [],
  allowExplicit: true,
  product: 'wild',
  paranoia: false,
  storageBaseUrl: 'https://storage.trilio.xyz/',
});

// posição/zona do player (inWater/interior/isInHand...) — original eU
export const playerPos = writable({ scrollX: 0, scrollY: 0, dHM: 0, abort: 0 });
