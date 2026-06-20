<script>
  import { currentSong, contextMenu } from '../lib/stores.js';

  export let song;

  // música em destaque quando é a que está tocando agora
  $: isCurrent = $currentSong?._id == song._id;

  // abre o menu de opções (ContextMenu) para esta música
  function openMenu(e) {
    e.stopPropagation();
    contextMenu.set(song);
  }
</script>

<!-- o clique na linha é propagado ao componente pai (que toca a música) -->
<li class="flex items-start" on:click>
  <img class="w-12" alt="" src={song.image_url} />

  <div class="flex flex-col flex-1 overflow-hidden ml-4">
    <h1
      class="text-base whitespace-nowrap {isCurrent ? 'text-spotify' : ''}"
    >
      {song.name}
    </h1>

    <div class="flex space-x-2 items-center">
      {#if song.is_explicit}
        <span class="bg-white/50 rounded px-1 text-xs text-white/75">E</span>
      {/if}
      <h3 class="text-white/50">Música • {song.author}</h3>
    </div>
  </div>

  <div class="ml-2 p-1 opacity-50" on:click={openMenu}>
    <i class="fal fa-ellipsis-v"></i>
  </div>
</li>
