/**
 * Mock de ambiente NUI (FiveM) para rodar a interface NO NAVEGADOR durante o dev,
 * COM ÁUDIO funcionando. Simula:
 *  - GetParentResourceName / bridge nui() (fetch http://lafy/<action>)
 *  - backend axios (search/playlist/history/likes/playlists/download)
 *  - o CLIENT Lua: manda bootstrap (game timer), setPosition (posição do player)
 *    e, ao tocar, setSound pro motor de áudio 3D (que toca via HTML5 Audio).
 * Tudo atrás de DEV && isBrowser → some no build de produção e não ativa no CEF.
 */
import { http } from '../lib/api.js';
import { settings, playlists, likes, lastPlayed } from '../lib/stores.js';

const isBrowser = () => typeof window !== 'undefined' && !window.invokeNative;

if (import.meta.env.DEV && isBrowser()) {
  const RESOURCE = 'lafy';
  const BACKGROUND_URL = 'https://atmusbr.github.io/background.jpg';
  const FAVICON_URL = 'https://atmusbr.github.io/favicon.png';

  // mp3 reais (tocáveis cross-origin) p/ simular as músicas
  const SONGS = [
    { _id: 's1', name: 'Blinding Lights', author: 'The Weeknd', image_url: 'https://picsum.photos/seed/s1/200', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', is_explicit: false, duration: 200 },
    { _id: 's2', name: 'Levitating', author: 'Dua Lipa', image_url: 'https://picsum.photos/seed/s2/200', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', is_explicit: false, duration: 203 },
    { _id: 's3', name: 'Save Your Tears', author: 'The Weeknd', image_url: 'https://picsum.photos/seed/s3/200', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3', is_explicit: true, duration: 215 },
    { _id: 's4', name: "Don't Start Now", author: 'Dua Lipa', image_url: 'https://picsum.photos/seed/s4/200', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3', is_explicit: false, duration: 183 },
  ];
  const PLAYLISTS = [
    { _id: 'p1', name: 'Favoritas', image_url: 'https://picsum.photos/seed/p1/200', songs: ['s1', 's2', 's3'] },
    { _id: 'p2', name: 'Treino', image_url: 'https://picsum.photos/seed/p2/200', songs: ['s4'] },
  ];
  const LIKES = ['s1', 's3'];
  const HISTORY = [
    { type: 'PLAYLIST', id: 'p1' },
    { type: 'SONG', id: 's2' },
    { type: 'SONG', id: 's4' },
  ];
  const songById = (id) => SONGS.find((s) => s._id === id);
  const songByUrl = (u) => SONGS.find((s) => s.url === u);

  // envia mensagem ao motor (como o client Lua faria via SendNUIMessage)
  const post = (...msg) => window.postMessage(msg, '*');

  // ---- simulação do client/áudio ----
  const bootAt = Date.now();
  const gameNow = () => Date.now() - bootAt;     // espelha o gameTimer do motor
  let soundSeq = 0;
  let currentSoundId = null;

  // cria/inicia uma fonte de áudio na posição do player (dist 0 → audível)
  function startSound(url) {
    if (currentSoundId != null) post('removeSound', currentSoundId);
    currentSoundId = ++soundSeq;
    post('setSound', {
      id: currentSoundId,
      url,
      x: 0, y: 0, z: 0, interior: 0,
      range: 100, volume: 1, isCurrent: true,
      inWater: false, isStuffy: false,
      created_at: gameNow(),
    });
  }

  // 1) resource name
  window.GetParentResourceName = () => RESOURCE;

  // 2) bridge nui() — fetch http://lafy/<action>
  const realFetch = window.fetch.bind(window);
  const SETTINGS = { baseVolume: 0.5, isMuted: false, blockedWords: [], allowExplicit: true, product: 'wild', paranoia: false, storageBaseUrl: 'https://storage.trilio.xyz/' };
  let mode = 'radio';
  const nuiHandlers = {
    getSettings: () => SETTINGS,
    bootstraped: () => ({}),
    getVehicle: () => 0,
    isInHand: () => false,
    toggleKeepInput: () => ({}),
    close: () => { if (currentSoundId != null) { post('removeSound', currentSoundId); currentSoundId = null; } return {}; },
    server: (args) => {
      const sub = args[0];
      switch (sub) {
        case 'getToken': return ['Bearer mock-token', 'mock-player-1'];
        case 'isPlaying': return currentSoundId != null;
        case 'play': mode = 'radio'; startSound(args[2]); return { mode };          // [play, vehicle, url, vol]
        case 'play_dj': mode = 'dj'; startSound(args[2]); return { mode };           // [play_dj, dj, url, vol]
        case 'next': startSound(args[1]); return true;                               // [next, url]
        case 'stop': if (currentSoundId != null) { post('removeSound', currentSoundId); currentSoundId = null; } return {};
        case 'pause': if (currentSoundId != null) { post('updateSound', currentSoundId, { paused_at: gameNow() }); post('refresh'); } return {};
        case 'resume': if (currentSoundId != null) { post('updateSound', currentSoundId, { paused_at: null }); post('refresh'); } return true;
        case 'setVolume': post('updateVolume', Math.round((args[1] || 0) * 100)); post('refresh'); return {};
        case 'toggleMode': mode = mode === 'bluetooth' ? 'radio' : 'bluetooth'; if (currentSoundId != null) post('refresh'); return mode;
        default: return {};
      }
    },
  };
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url ?? '';
    const m = new RegExp('^https?://' + RESOURCE + '/(.+)$').exec(url);
    if (!m) return realFetch(input, init);
    const action = m[1];
    let args = [];
    try { if (init?.body) args = JSON.parse(init.body); } catch {}
    const h = nuiHandlers[action];
    const data = h ? h(args) : {};
    return new Response(JSON.stringify(data), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };

  // 3) adapter do axios (backend mockado)
  http.defaults.adapter = (config) => {
    const url = config.url || '';
    const method = (config.method || 'get').toLowerCase();
    const params = config.params || {};
    let body = {};
    try { if (config.data) body = JSON.parse(config.data); } catch {}

    let data = {};
    if (url === 'search') {
      const q = String(params.title || '').toLowerCase();
      data = SONGS.filter((s) => (s.name + ' ' + s.author).toLowerCase().includes(q));
    } else if (url === 'playlist') {
      const ids = String(params.songs || '').split(',').filter(Boolean);
      data = ids.map(songById).filter(Boolean);
    } else if (url === 'history') {
      data = { last_played: HISTORY };
    } else if (url === 'likes') {
      data = LIKES;
    } else if (url === 'download' && method === 'post') {
      const ids = Array.isArray(body.songs) ? body.songs : [];
      data = ids.map(songById).filter(Boolean);        // já com url mp3 real
    } else if (/\/download$/.test(url)) {
      const id = url.replace('/download', '');
      data = songById(id) || {};
    } else if (url === 'playlists' && method === 'post') {
      const pl = { _id: 'p' + Date.now(), name: body.name || 'Nova', image_url: body.image_url, songs: [] };
      PLAYLISTS.push(pl); data = pl;
    } else if (url === 'playlists') {
      data = PLAYLISTS;
    } else {
      data = {};
    }
    return Promise.resolve({ data, status: 200, statusText: 'OK', headers: {}, config, request: {} });
  };

  // 4) seed dos stores
  settings.set(SETTINGS);
  playlists.set(PLAYLISTS);
  likes.set(LIKES);
  lastPlayed.set(HISTORY);

  // 5) cena (fundo/favicon)
  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
    icon.href = FAVICON_URL;
    const s = document.body.style;
    s.backgroundImage = `url("${BACKGROUND_URL}")`;
    s.backgroundSize = 'cover';
    s.backgroundPosition = 'center';
    s.backgroundRepeat = 'no-repeat';
  };
  if (document.body) applyAssets();
  else document.addEventListener('DOMContentLoaded', applyAssets);

  // 6) helpers de teste no console
  window.nui = {
    send: post,
    open: () => post('open'),
    close: () => post('close'),
  };

  // 7) sequência de boot do "client": game timer, posição, volume e abre a cena
  setTimeout(() => {
    post('bootstrap', 0);          // base do game timer
    post('setPosition', 0, 0, 0, 0); // player em (0,0,0) interior 0
    post('updateVolume', 100);     // volume local 100%
    post('open');                  // abre a cena (animação fly)
    console.log(
      '%c[mock] Lafy no navegador com ÁUDIO. Clique numa música pra tocar. Repetir abertura: nui.close() / nui.open()',
      'font-weight:bold;color:#1ed760',
    );
  }, 300);
}
