<script>
  import { onMount, onDestroy } from 'svelte';
  import { scale, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { querystring } from 'svelte-spa-router';
  import { currentSong, currentPlaylist, likes, playlists, busy, errorMessage } from '../lib/stores.js';
  import { get } from 'svelte/store';
  import { loadPlaylist, pushHistory, playQueue, playbackBusy, http } from '../lib/api.js';
  import SongRow from '../components/SongRow.svelte';
  import { imgError } from '../lib/placeholder.js';

  export let params;

  let songs = [];
  let shuffle = false;
  let loop = false;
  let loading = false;
  let loadError = '';
  let nextOffset = 0;
  let hasMore = true;
  let sourceIds = [];
  let destroyed = false;
  let saving = false;
  let saveError = '';

  $: playlist = params?.playlist === 'liked'
    ? { _id: 'liked', name: 'Músicas Curtidas', type: 'LIKES', songs: $likes }
    : $playlists.find(p => String(p._id) === String(params?.playlist));
  $: if (playlist) currentPlaylist.set(playlist);

  let editing = new URLSearchParams($querystring).get('action') === 'edit';
  $: if (new URLSearchParams($querystring).get('action') === 'edit') editing = true;

  function closeEditor() {
    if (!saving) { editing = false; saveError = ''; }
  }

  function focusDialog(node) {
    const previous = document.activeElement;
    node.querySelector('input')?.focus();
    function keydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeEditor();
      } else if (event.key === 'Tab') {
        const controls = [...node.querySelectorAll('input:not(:disabled), button:not(:disabled)')];
        const first = controls[0], last = controls[controls.length - 1];
        if (!first) { event.preventDefault(); return; }
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    node.addEventListener('keydown', keydown);
    return { destroy() { node.removeEventListener('keydown', keydown); previous?.focus(); } };
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  async function play(songId, allSongs) {
    if ($busy || $playbackBusy) return;
    const queue = [...allSongs];
    if (!queue.length || !queue.includes(songId)) return;
    busy.set(true);
    try {
      let head;
      while ((head = queue.shift()) !== songId) {
        if (loop || shuffle) queue.push(head);
      }
      if (shuffle) shuffleArray(queue);
      queue.unshift(songId);
      await pushHistory('PLAYLIST', playlist._id);
      await playQueue(queue, loop);
    } catch {
      errorMessage.set('Não foi possível tocar esta playlist. Tente novamente.');
    } finally {
      busy.set(false);
    }
  }

  function playAll() {
    if (!songs.length) return;
    const first = shuffle ? songs[Math.floor(Math.random() * songs.length)] : songs[0];
    play(first._id, playlist.songs);
  }

  async function save(event) {
    event.preventDefault();
    if (saving || !playlist || playlist.type === 'LIKES') return;
    const data = new FormData(event.currentTarget);
    const imageUrl = String(data.get('image_url') || '').trim();
    const name = String(data.get('name') || '').trim();
    saveError = '';
    if (!name) { saveError = 'Informe um nome para a playlist.'; return; }
    if (imageUrl) {
      try {
        if (!['https:', 'http:'].includes(new URL(imageUrl).protocol)) throw new Error();
      } catch { saveError = 'Informe um endereço de imagem HTTP ou HTTPS válido.'; return; }
    }
    saving = true;
    try {
      await http.put('playlists/' + playlist._id, { name, image_url: imageUrl });
      const id = playlist._id;
      playlists.update(list => list.map(item => item._id === id
        ? { ...item, name, image_url: imageUrl } : item));
      editing = false;
    } catch {
      saveError = 'Não foi possível salvar. Suas alterações continuam aqui para tentar novamente.';
    } finally {
      saving = false;
    }
  }

  async function loadMore() {
    if (loading || !hasMore || !playlist) return;
    loading = true;
    loadError = '';
    try {
      // Avança mesmo quando uma página inteira estiver oculta pelas configurações.
      do {
        const res = await loadPlaylist({ songs: sourceIds }, nextOffset);
        if (destroyed) return;
        nextOffset = res.nextOffset;
        hasMore = res.hasMore;
        const allowed = new Set(playlist.songs);
        songs = [...new Map([...songs, ...res.data]
          .filter(song => allowed.has(song._id))
          .map(song => [song._id, song])).values()];
      } while (hasMore && songs.length === 0);
    } catch {
      if (!destroyed) loadError = 'Não foi possível carregar as músicas.';
    } finally {
      if (!destroyed) loading = false;
    }
  }

  function onScroll(e) {
    const el = e.currentTarget;
    if (!loadError && el.scrollTop >= el.scrollHeight - el.clientHeight - 80) loadMore();
  }

  onMount(() => {
    sourceIds = [...(playlist?.songs || [])];
    loadMore();
  });

  onDestroy(() => {
    destroyed = true;
    if (get(currentPlaylist)?._id === playlist?._id) currentPlaylist.set();
  });

  $: if ($currentPlaylist) {
    songs = songs.filter(s => $currentPlaylist.songs.includes(s._id));
  }
</script>

{#if playlist}
<div class="absolute inset-0 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-20'}" on:scroll={onScroll}>

  <!-- capa -->
  <div class="relative">
    {#if playlist.type === 'LIKES'}
      <div class="w-full h-56 bg-gradient-to-br from-[#4131F4] to-[#C3F0D8] flex items-center justify-center">
        <i class="fas fa-heart text-6xl text-white drop-shadow-lg"></i>
      </div>
    {:else}
      <img
        class="w-full h-56 object-cover"
        src={playlist.image_url}
        alt=""
        on:error={imgError}
      />
    {/if}
    <div class="absolute inset-0 bg-gradient-to-b from-black/5 via-black/30 to-[#0a0a0a]"></div>
    <button
      class="absolute top-5 left-5 w-9 h-9 flex items-center justify-center rounded-full bg-black/50 hover:bg-black/70 transition-colors"
      aria-label="Voltar"
      on:click={() => history.back()}
    >
      <i class="fas fa-arrow-left text-sm"></i>
    </button>
    {#if playlist.type !== 'LIKES'}
      <button class="absolute top-5 right-5 rounded-full bg-black/60 px-4 py-2 text-xs font-medium hover:bg-black/80" on:click={() => (editing = true)}>
        Editar playlist
      </button>
    {/if}
  </div>

  <!-- info -->
  <div class="px-5 pt-3 pb-4">
    <h1 class="text-2xl font-bold leading-tight">{playlist.name}</h1>
    <p class="text-white/40 text-xs mt-1 uppercase tracking-widest">{playlist.songs.length} músicas</p>

    {#if playlist.songs.length > 0}
      <div class="mt-5 flex items-center justify-between">
        <div class="flex items-center gap-4">
          <button
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            aria-label="Repetir playlist"
            aria-pressed={loop}
            on:click={() => (loop = !loop)}
          >
            <i class="fal text-xl {loop ? 'text-spotify' : 'text-white/35'} fa-repeat-alt"></i>
          </button>
          <button
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            aria-label="Ordem aleatória"
            aria-pressed={shuffle}
            on:click={() => (shuffle = !shuffle)}
          >
            <i class="fal text-xl {shuffle ? 'text-spotify' : 'text-white/35'} fa-shuffle"></i>
          </button>
        </div>
        <button
          class="w-14 h-14 rounded-full bg-spotify flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-lg"
          style="box-shadow: 0 8px 28px rgba(30,215,96,0.4)"
          on:click={playAll}
          aria-label="Tocar playlist"
          disabled={!songs.length || $busy || $playbackBusy}
        >
          <i class="fas fa-play text-black text-lg ml-1"></i>
        </button>
      </div>

    {:else if playlist.type !== 'LIKES'}
      <div class="flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}" style="min-height:40vh">
        <p class="text-white/40 text-sm mb-4">Nenhuma música ainda</p>
        <a href="#/search" class="bg-white/[0.08] border border-white/[0.08] rounded-full py-2 px-6 text-sm hover:bg-white/[0.12] transition-colors">
          Adicionar músicas
        </a>
      </div>
    {:else}
      <div class="flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}" style="min-height:40vh">
        <p class="text-white/40 text-sm mb-4">Nenhuma música curtida</p>
        <a href="#/search" class="bg-white/[0.08] border border-white/[0.08] rounded-full py-2 px-6 text-sm hover:bg-white/[0.12] transition-colors">
          Buscar músicas
        </a>
      </div>
    {/if}
  </div>

  <!-- lista -->
  {#if songs.length > 0}
    <ul class="px-5 pb-2">
      {#each songs as song (song._id)}
        <SongRow {song} on:click={() => play(song._id, playlist.songs)} />
      {/each}
    </ul>
  {/if}
  <div class="px-5 py-5 text-center text-sm" aria-live="polite">
    {#if loading}
      <p class="text-white/60">Carregando músicas...</p>
    {:else if loadError}
      <p class="text-white/65 mb-3">{loadError}</p>
      <button class="rounded-full bg-white/10 px-5 py-2 font-medium hover:bg-white/15" on:click={loadMore}>Tentar novamente</button>
    {:else if hasMore}
      <button class="rounded-full bg-white/10 px-5 py-2 font-medium hover:bg-white/15" on:click={loadMore}>Carregar mais músicas</button>
    {:else if playlist.songs.length && !songs.length}
      <p class="text-white/60">As músicas desta playlist estão indisponíveis ou ocultas pelas configurações.</p>
    {/if}
  </div>
</div>

<!-- modal editar -->
{#if editing && playlist.type !== 'LIKES'}
  <div
    class="absolute inset-0 bg-black/60 z-40 flex items-center justify-center p-4"
    transition:fade={{ duration: 150 }}
  >
    <div
      class="bg-[#1c1c1c] border border-white/[0.08] rounded-2xl p-6 w-full max-w-xs max-h-full overflow-y-auto flex flex-col gap-5 shadow-2xl"
      transition:scale={{ duration: 220, easing: cubicOut, start: 0.93 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-playlist-title"
      tabindex="-1"
      use:focusDialog
    >
      <div class="flex items-center gap-4">
        <img class="w-14 h-14 rounded-xl object-cover flex-shrink-0" src={playlist.image_url} alt="" on:error={imgError} />
        <div>
          <p id="edit-playlist-title" class="font-bold text-sm">Editar playlist</p>
          <p class="text-white/40 text-xs mt-0.5">Altere nome ou capa</p>
        </div>
      </div>

      <form class="flex flex-col gap-3" on:submit={save}>
        <label for="playlist-name" class="text-xs text-white/60">Nome da playlist</label>
        <input
          id="playlist-name"
          name="name"
          value={playlist.name}
          placeholder="Nome da playlist"
          required
          maxlength="100"
          disabled={saving}
          class="bg-white/[0.07] border border-white/[0.08] rounded-xl px-4 py-2.5 w-full text-sm placeholder:text-white/30 focus:border-white/20 focus:bg-white/[0.1] transition-colors"
        />
        <label for="playlist-image" class="text-xs text-white/60">Endereço da capa</label>
        <input
          id="playlist-image"
          name="image_url"
          type="url"
          value={playlist.image_url || ''}
          placeholder="https://..."
          disabled={saving}
          class="bg-white/[0.07] border border-white/[0.08] rounded-xl px-4 py-2.5 w-full text-sm placeholder:text-white/30 focus:border-white/20 focus:bg-white/[0.1] transition-colors"
        />
        {#if saveError}<p class="text-xs text-red-300 leading-relaxed" role="alert">{saveError}</p>{/if}
        <div class="flex gap-2.5 mt-1">
          <button
            type="button"
            class="flex-1 py-2.5 rounded-xl border border-white/[0.1] text-white/50 hover:bg-white/[0.05] transition-colors text-sm"
            on:click={closeEditor}
            disabled={saving}
          >Cancelar</button>
          <button disabled={saving} class="flex-1 py-2.5 rounded-xl bg-spotify text-black font-bold text-sm hover:brightness-110 transition-all disabled:opacity-50">
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
{:else}
  <div class="h-full flex flex-col items-center justify-center gap-4 px-6 pb-24 text-center">
    <p class="font-semibold">Playlist não encontrada</p>
    <p class="text-sm text-white/60">Ela pode ter sido removida.</p>
    <a href="#/library" class="rounded-full bg-white/10 px-5 py-2 text-sm">Voltar à biblioteca</a>
  </div>
{/if}
