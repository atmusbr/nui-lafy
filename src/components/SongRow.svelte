<script>
  import { createEventDispatcher } from 'svelte';
  import { currentSong, contextMenu } from '../lib/stores.js';
  import { imgError } from '../lib/placeholder.js';

  export let song;
  const dispatch = createEventDispatcher();

  $: isCurrent = $currentSong?._id == song._id;

  function openMenu(e) {
    e.stopPropagation();
    contextMenu.set(song);
  }
</script>

<li
  class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] active:bg-white/[0.08] cursor-pointer transition-colors group px-3 py-2.5 -mx-3"
>
  <button class="flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg" aria-label="Tocar {song.name}, {song.author}" on:click={() => dispatch('click')}>
  <div class="relative flex-shrink-0">
    <img
      class="w-11 h-11 rounded-lg object-cover"
      alt=""
      src={song.image_url}
      on:error={imgError}
    />
    {#if isCurrent}
      <div class="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
        <i class="fas {$currentSong.paused_at ? 'fa-pause' : 'fa-volume-up'} text-spotify text-[10px]" aria-hidden="true"></i>
      </div>
    {:else}
      <div class="absolute inset-0 bg-black/50 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
        <i class="fas fa-play text-white text-[10px] ml-0.5"></i>
      </div>
    {/if}
  </div>

  <div class="flex-1 min-w-0">
    <p class="text-sm font-medium truncate {isCurrent ? 'text-spotify' : 'text-white'}">{song.name}</p>
    <div class="flex items-center gap-1.5 mt-0.5">
      {#if song.is_explicit}
        <span class="bg-white/15 rounded px-1 text-[10px] text-white/50 leading-4">E</span>
      {/if}
      <p class="text-xs text-white/60 truncate">{song.author}</p>
    </div>
  </div>
  </button>

  <button
    class="w-8 h-8 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
    aria-label="Opções de {song.name}"
    title="Opções da música"
    on:click={openMenu}
  >
    <i class="fal fa-ellipsis-v"></i>
  </button>
</li>
