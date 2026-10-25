<script>
  import { createEventDispatcher } from 'svelte';
  import { push } from 'svelte-spa-router';
  import { imgError } from '../lib/placeholder.js';

  export let playlist;

  const dispatch = createEventDispatcher();

  function open() { push('/playlists/' + playlist._id); }
  function menu(e) { e.stopPropagation(); dispatch('menu', e); }
</script>

<li
  class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] active:bg-white/[0.08] px-3 py-2.5 -mx-3 cursor-pointer transition-colors group"
>
  <button class="flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg" aria-label="Abrir playlist {playlist.name}" on:click={open}>
  <img
    class="w-12 h-12 rounded-lg flex-shrink-0 object-cover"
    src={playlist.image_url}
    alt={playlist.name}
    on:error={imgError}
  />
  <div class="flex-1 min-w-0">
    <p class="text-sm font-medium truncate">{playlist.name}</p>
    <p class="text-xs text-white/60 mt-0.5">Playlist · {playlist.songs.length} {playlist.songs.length === 1 ? 'música' : 'músicas'}</p>
  </div>
  </button>
  <button
    class="w-8 h-8 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
    aria-label="Opções da playlist {playlist.name}"
    title="Opções da playlist"
    on:click={menu}
  >
    <i class="fal fa-ellipsis-v"></i>
  </button>
</li>
