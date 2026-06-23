<script>
  import { currentSong, contextMenu } from '../lib/stores.js';
  import { imgError } from '../lib/placeholder.js';

  export let song;

  // música em destaque quando é a que está tocando agora
  $: isCurrent = $currentSong?._id == song._id;

  // abre o menu de opções (ContextMenu) para esta música
  function openMenu(e) {
    e.stopPropagation();
    contextMenu.set(song);
  }
</script>

<li class="flex items-center rounded-lg hover:bg-white/[0.06] cursor-pointer transition-colors group px-2 -mx-2" on:click>
  <div class="relative flex-shrink-0">
    <img class="w-12 h-12 rounded-sm object-cover" alt="" src={song.image_url} on:error={imgError} />
    <div class="absolute inset-0 bg-black/50 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
      <i class="fas fa-play text-white text-xs ml-0.5"></i>
    </div>
  </div>

  <div class="flex flex-col flex-1 overflow-hidden ml-4 py-2">
    <h1 class="text-base whitespace-nowrap {isCurrent ? 'text-spotify' : ''}">
      {song.name}
    </h1>
    <div class="flex space-x-2 items-center">
      {#if song.is_explicit}
        <span class="bg-white/20 rounded px-1.5 text-xs text-white/60">E</span>
      {/if}
      <h3 class="text-white/50 text-sm">{song.author}</h3>
    </div>
  </div>

  <div class="ml-2 p-2 opacity-0 group-hover:opacity-50 transition-opacity" on:click={openMenu}>
    <i class="fal fa-ellipsis-v"></i>
  </div>
</li>
