<script>
  export let params = {};
  import { onDestroy } from 'svelte';
  import { search, playQueue, pushHistory } from '../lib/api.js';
  import { busy, currentSong, errorMessage } from '../lib/stores.js';
  import SongRow from '../components/SongRow.svelte';

  const CATEGORIES = [
    { name: 'Funk',       bg: 'linear-gradient(135deg,#e040fb,#7b1fa2)' },
    { name: 'Trap',       bg: 'linear-gradient(135deg,#546e7a,#263238)' },
    { name: 'Pagode',     bg: 'linear-gradient(135deg,#66bb6a,#2e7d32)' },
    { name: 'Sertanejo',  bg: 'linear-gradient(135deg,#ffa726,#e65100)' },
    { name: 'Hip-Hop',    bg: 'linear-gradient(135deg,#42a5f5,#1565c0)' },
    { name: 'Forró',      bg: 'linear-gradient(135deg,#ef5350,#b71c1c)' },
    { name: 'Rap',        bg: 'linear-gradient(135deg,#ffca28,#f57f17)' },
    { name: 'Eletrônico', bg: 'linear-gradient(135deg,#26c6da,#00695c)' },
  ];

  let query = '';
  let results = [];
  let debounceTimer;
  let requestId = 0;
  let loading = false;
  let searchError = '';
  let completedQuery = '';

  function scheduleSearch(value, immediate = false) {
    query = value;
    clearTimeout(debounceTimer);
    const id = ++requestId;
    const q = value.trim();
    results = [];
    completedQuery = '';
    searchError = '';
    loading = Boolean(q);
    if (!q) return;
    if (immediate) doSearch(q, id);
    else debounceTimer = setTimeout(() => doSearch(q, id), 400);
  }

  function onKeydown(e) {
    if (e.key === 'Enter') scheduleSearch(query, true);
  }

  async function play(song) {
    if ($busy) return;
    const idx = results.findIndex((s) => s._id === song._id);
    if (idx < 0) return;
    const queue = results.slice(idx).map((s) => s._id);
    busy.set(true);
    try {
      await pushHistory('SONG', song._id);
      await playQueue(queue, false);
    } catch {
      errorMessage.set('Não foi possível tocar esta música. Tente novamente.');
    } finally {
      busy.set(false);
    }
  }

  async function doSearch(q, id) {
    try {
      const res = await search(q);
      if (id !== requestId) return;
      results = Array.isArray(res.data) ? res.data : [];
      completedQuery = q;
    } catch {
      if (id === requestId) searchError = 'Não foi possível buscar agora. Verifique a conexão e tente novamente.';
    } finally {
      if (id === requestId) loading = false;
    }
  }

  onDestroy(() => {
    clearTimeout(debounceTimer);
    requestId++;
  });
</script>

<div class="flex flex-col h-full overflow-hidden">

  <!-- header -->
  <div class="px-5 pt-12 pb-5">
    <h1 class="text-2xl font-bold mb-4">Buscar</h1>
    <div class="relative">
      <i class="fal fa-search absolute left-4 top-1/2 -translate-y-1/2 text-white/55 text-sm" aria-hidden="true"></i>
      <input
        class="w-full bg-white/[0.08] border border-white/[0.07] text-sm py-3 pl-11 pr-11 rounded-2xl placeholder:text-white/55 focus:bg-white/[0.12] focus:border-white/20 transition-colors"
        placeholder="Artistas, músicas..."
        aria-label="Buscar artistas ou músicas"
        value={query}
        on:input={e => scheduleSearch(e.currentTarget.value)}
        on:keydown={onKeydown}
      />
      {#if query}
        <button
          class="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors"
          aria-label="Limpar busca"
          title="Limpar busca"
          on:click={() => scheduleSearch('')}
        >
          <i class="fas fa-times text-[10px] text-white/50"></i>
        </button>
      {/if}
    </div>
  </div>

  <!-- resultados -->
  {#if loading}
    <div class="px-5 flex-1 overflow-hidden" role="status" aria-live="polite">
      <p class="text-xs text-white/60 mb-4">Buscando músicas...</p>
      {#each [1, 2, 3, 4] as row}
        <div class="flex items-center gap-3 py-2.5 animate-pulse" aria-hidden="true">
          <div class="w-11 h-11 rounded-lg bg-white/[0.08] shrink-0"></div>
          <div class="flex-1"><div class="h-3 w-3/4 rounded bg-white/10"></div><div class="h-2.5 w-1/2 rounded bg-white/[0.06] mt-2"></div></div>
        </div>
      {/each}
    </div>
  {:else if searchError}
    <div class="flex-1 px-7 flex flex-col items-center justify-center text-center pb-24" role="alert">
      <p class="text-sm text-white/70">{searchError}</p>
      <button class="mt-4 rounded-full bg-white/10 px-5 py-2.5 text-sm font-medium hover:bg-white/15" on:click={() => scheduleSearch(query, true)}>Tentar novamente</button>
    </div>
  {:else if results.length}
    <ul class="px-5 flex-1 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-24'}">
      {#each results as song (song._id)}
        <SongRow {song} on:click={() => play(song)} />
      {/each}
    </ul>

  <!-- categorias -->
  {:else if !query.trim()}
    <div class="px-5 flex-1 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-24'}">
      <p class="text-[11px] font-bold text-white/60 uppercase tracking-widest mb-3">Explorar</p>
      <div class="grid grid-cols-2 gap-2.5">
        {#each CATEGORIES as cat}
          <button
            class="h-[4.5rem] rounded-2xl text-left px-4 font-bold text-sm overflow-hidden relative hover:brightness-110 transition-all active:scale-[0.97]"
            style="background: {cat.bg}"
            on:click={() => scheduleSearch(cat.name, true)}
          >
            {cat.name}
            <i class="fal fa-music absolute -bottom-2 -right-1 text-white/[0.15] text-6xl"></i>
          </button>
        {/each}
      </div>
    </div>

  <!-- sem resultados -->
  {:else if completedQuery}
    <div class="flex-1 flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}">
      <i class="fal fa-search text-5xl text-white/[0.1] mb-3"></i>
      <p class="text-white/60 text-sm">Nenhum resultado para</p>
      <p class="text-white/80 text-sm font-medium mt-0.5 px-5 break-words">"{completedQuery}"</p>
      <p class="text-white/55 text-xs mt-3 px-5">Tente o nome da música ou do artista.</p>
    </div>
  {/if}
</div>
