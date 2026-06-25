<script>
  export let params = {};
  import { search, playQueue, pushHistory } from '../lib/api.js';
  import { busy, currentSong } from '../lib/stores.js';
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

  function onKeydown(e) {
    if (e.key === 'Enter') { clearTimeout(debounceTimer); doSearch(query); }
  }

  function play(song) {
    const idx = results.findIndex((s) => s._id === song._id);
    const queue = results.slice(idx).map((s) => s._id);
    busy.set(true);
    pushHistory('SONG', song._id)
      .then(() => playQueue(queue, false))
      .finally(() => busy.set(false));
  }

  async function doSearch(q) {
    if (!q.trim()) { results = []; return; }
    const res = await search(q);
    results = res.data;
  }

  $: {
    clearTimeout(debounceTimer);
    const q = query;
    debounceTimer = setTimeout(() => doSearch(q), 400);
  }
</script>

<div class="flex flex-col h-full overflow-hidden">

  <!-- header -->
  <div class="px-5 pt-12 pb-5">
    <h1 class="text-2xl font-bold mb-4">Buscar</h1>
    <div class="relative">
      <i class="fal fa-search absolute left-4 top-1/2 -translate-y-1/2 text-white/35 text-sm"></i>
      <input
        class="w-full bg-white/[0.08] border border-white/[0.07] text-sm py-3 pl-11 pr-4 rounded-2xl placeholder:text-white/35 focus:bg-white/[0.12] focus:border-white/15 transition-colors"
        placeholder="Artistas, músicas..."
        bind:value={query}
        on:keydown={onKeydown}
      />
      {#if query}
        <button
          class="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors"
          on:click={() => { query = ''; results = []; }}
        >
          <i class="fas fa-times text-[10px] text-white/50"></i>
        </button>
      {/if}
    </div>
  </div>

  <!-- resultados -->
  {#if results.length}
    <ul class="px-5 flex-1 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-24'}">
      {#each results as song (song._id)}
        <SongRow {song} on:click={() => play(song)} />
      {/each}
    </ul>

  <!-- categorias -->
  {:else if !query.trim()}
    <div class="px-5 flex-1 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-24'}">
      <p class="text-[11px] font-bold text-white/35 uppercase tracking-widest mb-3">Explorar</p>
      <div class="grid grid-cols-2 gap-2.5">
        {#each CATEGORIES as cat}
          <button
            class="h-[4.5rem] rounded-2xl text-left px-4 font-bold text-sm overflow-hidden relative hover:brightness-110 transition-all active:scale-[0.97]"
            style="background: {cat.bg}"
            on:click={() => { query = cat.name; doSearch(cat.name); }}
          >
            {cat.name}
            <i class="fal fa-music absolute -bottom-2 -right-1 text-white/[0.15] text-6xl"></i>
          </button>
        {/each}
      </div>
    </div>

  <!-- sem resultados -->
  {:else}
    <div class="flex-1 flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}">
      <i class="fal fa-search text-5xl text-white/[0.1] mb-3"></i>
      <p class="text-white/30 text-sm">Nenhum resultado para</p>
      <p class="text-white/50 text-sm font-medium mt-0.5">"{query}"</p>
    </div>
  {/if}
</div>
