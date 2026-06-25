<script>
  import { currentSong, contextMenu } from '../lib/stores.js';
  import { imgError } from '../lib/placeholder.js';

  export let song;

  $: isCurrent = $currentSong?._id == song._id;

  function openMenu(e) {
    e.stopPropagation();
    contextMenu.set(song);
  }
</script>

<li
  class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] active:bg-white/[0.08] cursor-pointer transition-colors group px-3 py-2.5 -mx-3"
  on:click
>
  <div class="relative flex-shrink-0">
    <img
      class="w-11 h-11 rounded-lg object-cover"
      alt=""
      src={song.image_url}
      on:error={imgError}
    />
    {#if isCurrent}
      <div class="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
        <i class="fas fa-volume-up text-spotify text-[10px] animate-pulse"></i>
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
      <p class="text-xs text-white/40 truncate">{song.author}</p>
    </div>
  </div>

  <button
    class="w-8 h-8 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-60 hover:bg-white/10 transition-all flex-shrink-0"
    on:click={openMenu}
  >
    <i class="fal fa-ellipsis-v"></i>
  </button>
</li>
