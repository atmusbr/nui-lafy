<script>
  // Item de lista de playlist (orig: each-block g2 da Biblioteca).
  // Click na linha navega p/ a playlist; click no "..." emite 'menu'.
  import { createEventDispatcher } from 'svelte';
  import { push } from 'svelte-spa-router';

  export let playlist;

  const dispatch = createEventDispatcher();

  function open() {
    push('/playlists/' + playlist._id);
  }
  function menu(e) {
    e.stopPropagation();
    dispatch('menu', e);
  }
</script>

<li class="flex items-center space-x-4" on:click={open}>
  <img
    class="w-12 h-12 rounded flex-shrink-0"
    src={playlist.image_url ?? 'https://picsum.photos/200'}
    alt={playlist.name}
  />
  <div class="ml-4 flex flex-col flex-1 overflow-hidden">
    <h1 class="text-base whitespace-nowrap overflow-ellipsis overflow-hidden">{playlist.name}</h1>
    <p class="text-xs opacity-50">Playlist • {playlist.songs.length} músicas</p>
  </div>
  <button class="ml-auto p-2" on:click={menu}>
    <i class="fal opacity-50 fa-ellipsis-v"></i>
  </button>
</li>
