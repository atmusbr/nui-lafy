<script>
  // Item de lista de playlist (orig: each-block g2 da Biblioteca).
  // Click na linha navega p/ a playlist; click no "..." emite 'menu'.
  import { createEventDispatcher } from 'svelte';
  import { push } from 'svelte-spa-router';
  import { imgError } from '../lib/placeholder.js';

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

<li class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] px-2 -mx-2 cursor-pointer transition-colors group" on:click={open}>
  <img
    class="w-12 h-12 rounded-lg flex-shrink-0 object-cover"
    src={playlist.image_url}
    alt={playlist.name}
    on:error={imgError}
  />
  <div class="flex flex-col flex-1 min-w-0">
    <h1 class="text-base whitespace-nowrap overflow-ellipsis overflow-hidden">{playlist.name}</h1>
    <p class="text-xs text-white/50">Playlist • {playlist.songs.length} músicas</p>
  </div>
  <button class="p-2 opacity-0 group-hover:opacity-50 transition-opacity" on:click={menu}>
    <i class="fal fa-ellipsis-v"></i>
  </button>
</li>
