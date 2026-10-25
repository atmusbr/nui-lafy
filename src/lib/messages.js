// Dispatcher de mensagens client(Lua)→NUI — porte fiel do bundle (fk/fp).
// O client envia arrays [action, ...args] via SendNUIMessage; window.onmessage
// despacha para o handler correspondente. App registra open/close aqui.
import { get } from 'svelte/store';
import { playerPos, isMuted, localVolume, currentSong, errorMessage, settings } from './stores.js';
import { nui } from './nui.js';
import {
  setSound, removeSound, updateSound, refresh, setOnSongEnd,
  setDJ, setGameBase, gameTimer,
} from './audio.js';
import { playQueue } from './api.js';

// ew — mescla settings recebidas do client
function applySettings(data) {
  if (data && typeof data === 'object' && !data.error) settings.update(s => ({ ...s, ...data }));
}

// fp — mapa action→handler (mesmos nomes do bundle)
export const fp = {
  player: (data) => playerPos.set(data),                                  // eU (vestigial)
  paranoia: () => {},                                                     // eY (via action, não msg)
  onSongEnd: setOnSongEnd,                                                // f0
  startQueue: playQueue,                                                  // f2
  refresh,                                                                // f5
  updateVolume: (v) => localVolume.set(Math.max(0, Math.min(100, v))),    // f6
  setSound,                                                               // f7
  toggleMute: (v) => isMuted.set(v),                                      // f8
  clearCurrent: () => currentSong.set(),                                  // f9
  removeSound,                                                            // fa
  updateSound,                                                            // fb
  setPosition: (x, y, z, interior) =>                                     // fc
    playerPos.update(p => Object.assign(p, { x, y, z, interior })),
  bootstrap: (data) => { setGameBase(data); nui('bootstraped').catch(() => {}); },
  getGameTimer: gameTimer,                                               // ff
  onMaxDistance: () => {                                                  // fg
    errorMessage.set('Emparelhamento encerrado: dispositivo fora de alcance.');
    currentSong.set();
  },
  setDJ,                                                                  // fh
  onPlayerDie: () => {                                                    // fj
    if (get(currentSong)) { nui('server', 'stop').catch(() => {}); currentSong.set(); }
  },
};

// também expõe applySettings p/ o load (fm("getSettings").then(ew))
export { applySettings };

// wire do barramento: window.onmessage despacha [action,...args] → fp[action]
export function startMessageBus() {
  const handleMessage = ({ data }) => {
    if (!Array.isArray(data)) return;
    const [action, ...args] = data;
    if (!Object.prototype.hasOwnProperty.call(fp, action) || typeof fp[action] !== 'function') return;
    Promise.resolve().then(() => fp[action](...args)).catch(() => {
      errorMessage.set('Não foi possível concluir a ação. Tente novamente.');
    });
  };
  window.addEventListener('message', handleMessage);
  return () => window.removeEventListener('message', handleMessage);
}
