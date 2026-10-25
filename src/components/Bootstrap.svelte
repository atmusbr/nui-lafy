<script>
  import { onMount, onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import { push } from 'svelte-spa-router';
  import { http } from '../lib/api.js';
  import { likes, playlists, lastPlayed } from '../lib/stores.js';
  import { get } from 'svelte/store';

  // Mensagem exibida no centro da tela durante o carregamento/migração.
  let message = 'Carregando seus dados...';
  let loading = false;
  let failure = '';
  let active = true;
  const controller = new AbortController();
  onDestroy(() => { active = false; controller.abort(); });

  // Sentinela: stores ainda não migrados guardam a string "migrated".
  const MIGRATED = 'migrated';

  // Lê um recurso remoto (com retry) e devolve apenas .data.
  async function fetchRemote(key) {
    return (await retry(() => http.get(key, { timeout: 12000, signal: controller.signal }))).data;
  }

  // pequeno retry (original eS)
  async function retry(fn, n = 2) {
    let err;
    for (let i = 0; i < n; i++) {
      if (!active) throw new Error('Carregamento cancelado.');
      try { return await fn(); } catch (e) {
        err = e;
        if (active && i + 1 < n) await sleep(600);
      }
    }
    throw err;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function load() {
    if (loading || !active) return;
    loading = true;
    failure = '';
    message = 'Carregando seus dados...';
    try {
    // Se a URL carrega um erro do client (ERROR:<código>), vai pra tela de erro.
    if (location.href.match(/ERROR:[0-9]{1,}/)) {
      return push('/error');
    }

    // Estado remoto (servidor) já existente.
    const [remoteLikes, remotePlaylists, remoteHistory] = await Promise.all([
      fetchRemote('likes'), fetchRemote('playlists'), fetchRemote('history'),
    ]);
    if (!active) return;
    if (!Array.isArray(remoteLikes) || !Array.isArray(remotePlaylists) || !Array.isArray(remoteHistory?.last_played)) {
      throw new Error('Resposta inválida do serviço de música.');
    }
    const remote = { likes: remoteLikes, playlists: remotePlaylists, history: remoteHistory };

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
      likes.set(await fetchRemote('likes'));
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
      playlists.set(await fetchRemote('playlists'));
    } else {
      playlists.set(remote.playlists);
    }

    // --- Migração do histórico local ---
    const localHistory = get(lastPlayed);
    if (localHistory !== MIGRATED && localHistory.length) {
      message = 'Migrando seu histórico...';
      await retry(() => http.put('history', { last_played: localHistory }));
      lastPlayed.set((await fetchRemote('history')).last_played);
    } else {
      lastPlayed.set(remote.history.last_played);
    }

    if (active) push('/home');
    } catch {
      if (active) failure = 'Não conseguimos carregar sua biblioteca. Verifique a conexão e tente novamente.';
    } finally {
      if (active) loading = false;
    }
  }
  onMount(() => { load(); });
</script>

<div class="absolute inset-0 grid-center">
  <div class="text-center space-y-4 px-7" aria-live="polite">
    {#if failure}
      <h1 class="text-lg font-bold">Biblioteca indisponível</h1>
      <p class="text-sm text-white/60 leading-relaxed">{failure}</p>
      <button class="bg-spotify text-black font-bold text-sm rounded-full px-6 py-3" on:click={load}>Tentar novamente</button>
      <p class="text-xs text-white/55">Pressione Esc para fechar.</p>
    {:else}
    {#key message}
      <h1 in:fade>{message}</h1>
    {/key}
    <i class="fal fa-spinner-third animate-spin text-5xl"></i>
    {/if}
  </div>
</div>
