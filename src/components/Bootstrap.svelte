<script>
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { push } from 'svelte-spa-router';
  import { http } from '../lib/api.js';
  import { likes, playlists, lastPlayed, errorMessage } from '../lib/stores.js';
  import { get } from 'svelte/store';

  // Mensagem exibida no centro da tela durante o carregamento/migração.
  let message = 'Carregando seus dados...';

  // Sentinela: stores ainda não migrados guardam a string "migrated".
  const MIGRATED = 'migrated';

  // Lê um recurso remoto (com retry) e devolve apenas .data.
  async function fetchRemote(key) {
    return (await retry(() => http.get(key))).data;
  }

  // pequeno retry (original eS)
  async function retry(fn, n = 3) {
    let err;
    for (let i = 0; i < n; i++) {
      try { return await fn(); } catch (e) { err = e; await sleep(3000); }
    }
    throw err;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  onMount(async () => {
    // Se a URL carrega um erro do client (ERROR:<código>), vai pra tela de erro.
    if (location.href.match(/ERROR:[0-9]{1,}/)) {
      return push('/error');
    }

    // Estado remoto (servidor) já existente.
    const remote = {
      likes: await fetchRemote('likes'),
      playlists: await fetchRemote('playlists'),
      history: await fetchRemote('history'),
    };

    // Se o servidor já tem dados, adota-os e segue direto pra home.
    if (remote.likes.length || remote.playlists.length || remote.history.last_played.length) {
      likes.set(remote.likes);
      playlists.set(remote.playlists);
      lastPlayed.set(remote.history.last_played);
      return push('/home');
    }

    // --- Migração das curtidas locais ---
    const localLikes = get(likes);
    if (localLikes !== MIGRATED && localLikes.length) {
      message = 'Migrando suas músicas curtidas...';
      await retry(() => http.put('likes', localLikes));
      likes.set(MIGRATED);
    } else {
      likes.set(remote.likes);
    }

    // --- Migração das playlists locais ---
    const localPlaylists = get(playlists);
    if (localPlaylists !== MIGRATED && localPlaylists.length) {
      const idMap = {};
      const entries = Object.entries(localPlaylists);
      for (const [index, playlist] of entries) {
        message = `Migrando suas playlists (${Number(index) + 1}/${entries.length})`;
        const { data } = await retry(() => http.post('playlists', playlist));
        idMap[playlist.id] = playlist._id = data._id;
      }
      // Remapeia ids antigos -> novos nas curtidas em memória.
      get(lastPlayed).forEach((item) => {
        if (item.id in idMap) item.id = idMap[item.id];
      });
      localPlaylists.push(...remote.playlists);
      playlists.set(MIGRATED);
    } else {
      playlists.set(remote.playlists);
    }

    // --- Migração do histórico local ---
    const localHistory = get(lastPlayed);
    if (localHistory !== MIGRATED && localHistory.length) {
      message = 'Migrando seu histórico...';
      await retry(() => http.put('history', { last_played: localHistory }));
      lastPlayed.set(MIGRATED);

      message = 'Finalizando migração...';
      await sleep(1500);
      errorMessage.set('Sua migração foi concluída com sucesso!');
    } else {
      lastPlayed.set(remote.history.last_played);
    }

    push('/home');
  });
</script>

<div class="absolute inset-0 grid-center">
  <div class="text-center space-y-4">
    {#key message}
      <h1 in:fade>{message}</h1>
    {/key}
    <i class="fal fa-spinner-third animate-spin text-5xl"></i>
  </div>
</div>
