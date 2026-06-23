<script>
  export let params = {};
  import { search, playQueue } from '../lib/api.js';
  import { busy } from '../lib/stores.js';
  import SongRow from '../components/SongRow.svelte';

  let query = '';
  let results = [];

  async function runSearch() {
    if (!query.trim()) {
      results = [];
      return;
    }
    const res = await search(query);
    results = res.data;
  }

  function onKeydown(e) {
    if (e.key === 'Enter') {
      runSearch();
    }
  }

  function play(song) {
    busy.set(true);
    playQueue([song._id], false).finally(() => busy.set(false));
  }

  $: if (query) runSearch();
</script>

<div class="p-5 pt-12">
  <h1 class="text-4xl mb-5">Buscar</h1>
  <div class="relative">
    <i class="fal fa-search absolute left-3 top-3"></i>
    <input
      class="w-full bg-neutral-800 text-base p-2 pl-10 rounded placeholder:text-white/50"
      placeholder="Artistas, músicas, ou podcasts"
      bind:value={query}
      on:keydown={onKeydown}
    />
  </div>
</div>

{#if results.length}
  <ul class="space-y-5 p-5 flex-1 overflow-y-auto pb-40">
    {#each results as song (song._id)}
      <SongRow {song} on:click={() => play(song)} />
    {/each}
  </ul>
{/if}
