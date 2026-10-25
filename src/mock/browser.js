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
  const query = new URLSearchParams(window.location.search);
  const scenario = query.get('mock') || '';
  const requestedDj = query.has('mockDj') ? Number(query.get('mockDj')) : null;
  const initialDj = Number.isSafeInteger(requestedDj) && requestedDj >= 0 ? requestedDj : null;
  let activeDj = initialDj;
  const clone = value => JSON.parse(JSON.stringify(value));
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let delay = scenario === 'slow' ? 1200 : 180;
  let failEndpoint = query.get('mockFail') || (scenario === 'error' ? 'search' : '');
  let failuresRemaining = Infinity;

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
  if (scenario === 'long') {
    for (let i = 5; i <= 80; i++) SONGS.push({ ...SONGS[(i - 1) % 4], _id: 's' + i, name: `Faixa ${i} — Uma música com título longo para testar a biblioteca`, author: 'Artista convidado e participação especial', is_explicit: i % 4 === 0 });
    PLAYLISTS[0].songs = SONGS.map(song => song._id);
  }
  if (scenario === 'empty') {
    SONGS.length = PLAYLISTS.length = LIKES.length = HISTORY.length = 0;
  }

  // envia mensagem ao motor (como o client Lua faria via SendNUIMessage)
  const post = (...msg) => window.postMessage(msg, '*');

  // ---- simulação do client/áudio ----
  const bootAt = Date.now();
  const gameNow = () => Date.now() - bootAt;     // espelha o gameTimer do motor
  let soundSeq = 0;
  let currentSoundId = null;
  let currentSound = null;
  let playbackDj = null;
  let playerVolume = 0.5;

  // cria/inicia uma fonte de áudio na posição do player (dist 0 → audível)
  function startSound(url, volume = playerVolume, timer = gameNow()) {
    if (currentSoundId != null) post('removeSound', currentSoundId);
    currentSoundId = mode === 'dj' ? `DJ${playbackDj}` : ++soundSeq;
    playerVolume = Math.min(1, Math.max(0, Number(volume) || 0));
    currentSound = {
      id: currentSoundId,
      url,
      x: 0, y: 0, z: 0, interior: 0,
      range: 100, volume: playerVolume, isCurrent: true,
      inWater: false, isStuffy: false,
      created_at: Number.isFinite(timer) ? timer : gameNow(),
    };
    post('setSound', clone(currentSound));
    post('refresh');
  }

  function stopSound() {
    if (currentSoundId != null) post('removeSound', currentSoundId);
    currentSoundId = currentSound = null;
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
    // Fechar o painel preserva a reprodução, como no client real.
    close: () => { activeDj = null; post('setDJ', null); return {}; },
    server: (args) => {
      const sub = args[0];
      switch (sub) {
        case 'getToken': return ['Bearer mock-token', 'mock-player-1'];
        case 'isPlaying': return currentSoundId != null;
        case 'play': mode = activeDj == null ? 'radio' : 'dj'; playbackDj = activeDj; startSound(args[2], args[3], args[4]); return { mode };
        case 'play_dj':
          if (activeDj == null || args[1] !== activeDj) return { error: 'Mesa de som não encontrada.' };
          mode = 'dj'; playbackDj = activeDj; startSound(args[2], args[3], args[4]); return { mode };
        case 'next':
          if (!currentSound) return false;
          if (args.length > 2 && (args[2] === false ? mode === 'dj' : currentSound.id !== `DJ${args[2]}`)) return false;
          startSound(args[1]); return true;
        case 'stop': stopSound(); return {};
        case 'pause':
          if (currentSound) { currentSound.paused_at = gameNow(); post('updateSound', currentSoundId, { paused_at: currentSound.paused_at }); post('refresh'); }
          return {};
        case 'resume':
          if (!currentSound) return false;
          if (currentSound.paused_at != null) currentSound.created_at += gameNow() - currentSound.paused_at;
          currentSound.paused_at = null;
          post('updateSound', currentSoundId, { paused_at: null, created_at: currentSound.created_at }); post('refresh');
          return true;
        case 'setVolume':
          playerVolume = Math.min(1, Math.max(0, Number(args[1]) || 0));
          if (currentSound) { currentSound.volume = playerVolume; post('updateSound', currentSoundId, { volume: playerVolume }); post('refresh'); }
          return {};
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
  let playlistSequence = 2;
  http.defaults.adapter = async (config) => {
    const url = config.url || '';
    const method = (config.method || 'get').toLowerCase();
    const params = config.params || {};
    let body = {};
    try { if (config.data) body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data; } catch {}
    await wait(delay);
    if (failEndpoint && (failEndpoint === url || failEndpoint === `${method.toUpperCase()}:${url}`) && failuresRemaining > 0) {
      failuresRemaining--;
      throw Object.assign(new Error('Falha simulada no mock'), { config, response: { status: 503, data: { error: 'Serviço indisponível' } } });
    }

    let data = {};
    if (url === 'search') {
      const q = String(params.title || '').toLowerCase();
      data = SONGS.filter((s) => (s.name + ' ' + s.author).toLowerCase().includes(q));
    } else if (url === 'playlist') {
      const ids = String(params.songs || '').split(',').filter(Boolean);
      data = ids.map(songById).filter(Boolean);
    } else if (url === 'history') {
      if (method === 'post') {
        const existing = HISTORY.findIndex(item => item.type === body.type && item.id === body.id);
        if (existing >= 0) HISTORY.splice(existing, 1);
        HISTORY.unshift({ type: body.type, id: body.id });
        HISTORY.splice(12);
      } else if (method === 'put') {
        HISTORY.splice(0, HISTORY.length, ...(Array.isArray(body.last_played) ? body.last_played : []));
      }
      data = { last_played: HISTORY };
    } else if (url === 'likes') {
      if (method === 'put' && Array.isArray(body)) LIKES.splice(0, LIKES.length, ...new Set(body));
      data = LIKES;
    } else if (url.startsWith('likes/')) {
      const id = url.slice('likes/'.length);
      if (method === 'post' && !LIKES.includes(id)) LIKES.push(id);
      if (method === 'delete') { const index = LIKES.indexOf(id); if (index >= 0) LIKES.splice(index, 1); }
      data = {};
    } else if (url === 'download' && method === 'post') {
      const ids = Array.isArray(body.songs) ? body.songs : [];
      data = ids.map(songById).filter(Boolean);        // já com url mp3 real
    } else if (/\/download$/.test(url)) {
      const id = url.replace('/download', '');
      data = songById(id) || {};
    } else if (url === 'playlists' && method === 'post') {
      const pl = { _id: 'p' + ++playlistSequence, name: body.name || 'Nova', image_url: body.image_url, songs: Array.isArray(body.songs) ? [...body.songs] : [] };
      PLAYLISTS.push(pl); data = pl;
    } else if (url === 'playlists') {
      data = PLAYLISTS;
    } else if (url.startsWith('playlists/')) {
      const [, id, songId] = url.split('/');
      const index = PLAYLISTS.findIndex(playlist => playlist._id === id);
      const playlist = PLAYLISTS[index];
      if (!playlist) throw Object.assign(new Error('Playlist inexistente'), { response: { status: 404 } });
      if (songId) {
        if (method === 'post' && !playlist.songs.includes(songId)) playlist.songs.push(songId);
        if (method === 'delete') playlist.songs = playlist.songs.filter(song => song !== songId);
      } else if (method === 'put') {
        if (typeof body.name === 'string') playlist.name = body.name;
        if (typeof body.image_url === 'string') playlist.image_url = body.image_url;
      } else if (method === 'delete') {
        PLAYLISTS.splice(index, 1);
        for (let i = HISTORY.length - 1; i >= 0; i--) if (HISTORY[i].type === 'PLAYLIST' && HISTORY[i].id === id) HISTORY.splice(i, 1);
      }
      data = playlist;
    } else {
      data = {};
    }
    return { data: clone(data), status: 200, statusText: 'OK', headers: {}, config, request: {} };
  };

  // 4) seed dos stores
  settings.set(clone(SETTINGS));
  playlists.set(clone(PLAYLISTS));
  likes.set(clone(LIKES));
  lastPlayed.set(clone(HISTORY));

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
    open: () => { activeDj = null; post('setDJ', null); post('open'); },
    openDj: id => {
      if (!Number.isSafeInteger(id) || id < 0) return;
      if (currentSound?.id !== `DJ${id}`) post('clearCurrent');
      activeDj = id;
      post('setDJ', id);
      post('open');
    },
    close: () => post('close'),
    setDelay: ms => { delay = Math.max(0, Number(ms) || 0); },
    fail: (endpoint = 'search', count = Infinity) => { failEndpoint = endpoint; failuresRemaining = count; },
    recover: () => { failEndpoint = ''; },
    snapshot: () => clone({ playlists: PLAYLISTS, likes: LIKES, history: HISTORY, sound: currentSound }),
  };

  // 7) sequência de boot do "client": game timer, posição, volume e abre a cena
  setTimeout(() => {
    post('bootstrap', gameNow()); // relógios do mock e do motor usam a mesma base
    post('setPosition', 0, 0, 0, 0); // player em (0,0,0) interior 0
    post('updateVolume', 100);     // volume local 100%
    if (initialDj != null) post('setDJ', initialDj);
    post('open');                  // abre a cena (animação fly)
    console.log(
      '%c[mock] Lafy no navegador com ÁUDIO. Clique numa música pra tocar. Repetir abertura: nui.close() / nui.open()',
      'font-weight:bold;color:#1ed760',
    );
  }, 300);
}
