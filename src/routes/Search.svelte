<script>
  export let params = {};
  import { search, playQueue } from '../lib/api.js';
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
    if (e.key === 'Enter') {
      clearTimeout(debounceTimer);
      doSearch(query);
    }
  }

  function play(song) {
    const idx = results.findIndex((s) => s._id === song._id);
    const queue = results.slice(idx).map((s) => s._id);
    busy.set(true);
    playQueue(queue, false).finally(() => busy.set(false));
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
  <div class="px-5 pt-12 pb-4">
    <h1 class="text-3xl font-bold mb-4">Buscar</h1>
    <div class="relative">
      <i class="fal fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40"></i>
      <input
        class="w-full bg-white/[0.1] border border-white/[0.08] text-sm py-2.5 pl-10 pr-4 rounded-xl placeholder:text-white/40 focus:border-white/20 focus:bg-white/[0.14] transition-colors"
        placeholder="Artistas, músicas, ou podcasts"
        bind:value={query}
        on:keydown={onKeydown}
      />
    </div>
  </div>

  {#if results.length}
    <ul class="space-y-1 px-3 flex-1 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-24'}">
      {#each results as song (song._id)}
        <SongRow {song} on:click={() => play(song)} />
      {/each}
    </ul>
  {:else if !query.trim()}
    <div class="px-5 flex-1 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-24'}">
      <p class="text-xs font-semibold text-white/50 uppercase tracking-widest mb-3">Explorar categorias</p>
      <div class="grid grid-cols-2 gap-2">
        {#each CATEGORIES as cat}
          <button
            class="h-16 rounded-xl text-left px-4 font-bold text-sm overflow-hidden relative hover:brightness-110 transition-all active:scale-95"
            style="background: {cat.bg}"
            on:click={() => { query = cat.name; doSearch(cat.name); }}
          >
            {cat.name}
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>
