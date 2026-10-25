// Motor de áudio 3D posicional — porte fiel do bundle.
// O jogo (Lua) envia `setSound` com {id,url,x,y,z,range,volume,interior,inWater,
// isStuffy,isCurrent,paused_at,created_at}. A NUI toca via HTML5 Audio e calcula
// o volume pela distância do player (store playerPos). Quando uma música acaba
// ('ended'), dispara o callback onSongEnd (registrado por playQueue).
import { get } from 'svelte/store';
import { playerPos, settings, isMuted, localVolume } from './stores.js';

const sounds = {};        // eT — registro de sons por id
let currentId = 0;        // f1 — id da faixa atual
let djId = null;          // eV — ponteiro de modo DJ
let onSongEnd = null;     // eZ — callback de fim de música
let gameBase = [0, 0];    // eX — [baseDoTimerDoJogo, instanteLocalDaSync]

// ff — relógio do jogo (sincronizado via 'bootstrap')
export function gameTimer() {
  const [base, sync] = gameBase;
  return base + (Date.now() - sync);
}
export function setGameBase(t) { gameBase = [t, Date.now()]; } // parte de fd

// Mesmo ID publicado em lafy:dj; zero e um ID valido, nunca um indice + 1.
export function setDJ(id) { djId = Number.isSafeInteger(id) && id >= 0 ? id : null; }
export function getDJ() { return djId; }
export function setOnSongEnd(fn) { onSongEnd = fn; } // f0
export function getCurrentTrackId() { return currentId; }
export function setCurrentTrackId(id) { currentId = id; }
export function getCurrentDuration() { return sounds[currentId]?.audio?.duration ?? null; }

// f3 — volume pela distância 3D + zona (água/interior/abafado) + mute/volume local
export function computeVolume(s) {
  const p = get(playerPos);
  const dist = Math.sqrt((p.x - s.x) ** 2 + (p.y - s.y) ** 2 + (p.z - s.z) ** 2);
  let range = s.inWater ? s.range / 4 : s.range;
  if (s.interior != p.interior) range /= 3;
  if (s.isStuffy) range /= 4;
  const muted = s.paused_at || get(isMuted) || get(localVolume) <= 0;
  if (dist >= range || p.interior === 'blocked' || muted) return 0;
  let v = Math.min(1, Math.max(0, (1 - dist / range) * 1.25));
  if (s.inWater) v /= 8;
  if (s.isStuffy) v /= 4;
  if (s.interior != p.interior) v /= 8;
  const baseVolume = get(settings).baseVolume ?? 0.5; // eW
  return v * baseVolume * Math.min(1, s.volume) * (get(localVolume) / 100);
}

// f4 — cria/atualiza o elemento Audio e ajusta o volume
export function playSound(s) {
  const vol = computeVolume(s);
  if (vol <= 0) { s.audio?.pause(); return; }
  if (s.audio) {
    if (s.audio.paused) {
      s.audio.play().catch(() => {});
      s.audio.currentTime = (gameTimer() - s.created_at) / 1000;
    }
  } else {
    if (s.url?.startsWith('lafy://')) {
      const { storageBaseUrl } = get(settings);
      s.url = s.url.replace('lafy://', storageBaseUrl);
    }
    const el = new Audio(s.url);
    el.addEventListener('error', () => console.error('Audio Error: ' + s.id));
    el.addEventListener('ended', () => {
      // Uma fonte DJ pode mudar de dono mantendo o mesmo ID de mesa.
      if (sounds[s.id] === s && s.isCurrent && currentId === s.id) onSongEnd?.(s);
    }, { once: true });
    s.audio = el;
  }
  s.audio.volume = vol;
}

export function setSound(s) {      // f7
  if (s.isCurrent) currentId = s.id;
  else if (currentId === s.id) currentId = 0;
  const ex = sounds[s.id];
  if (ex) { Object.assign(ex, s); return; }
  playSound(s);
  sounds[s.id] = s;
}
export function removeSound(id) {  // fa
  const s = sounds[id];
  if (s) { s.audio?.pause(); delete sounds[id]; }
  if (currentId === id) currentId = 0;
}
export function updateSound(id, data) { // fb
  const s = sounds[id];
  if (s) {
    Object.assign(s, data);
    if (Object.prototype.hasOwnProperty.call(data, 'isCurrent')) {
      if (s.isCurrent) currentId = id;
      else if (currentId === id) currentId = 0;
    }
  }
}
export function refresh() {        // f5 — reavalia volume de todos (player se moveu)
  Object.values(sounds).forEach(playSound);
}
