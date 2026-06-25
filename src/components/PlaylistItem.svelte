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
  on:click={open}
>
  <img
    class="w-12 h-12 rounded-lg flex-shrink-0 object-cover"
    src={playlist.image_url}
    alt={playlist.name}
    on:error={imgError}
  />
  <div class="flex-1 min-w-0">
    <p class="text-sm font-medium truncate">{playlist.name}</p>
    <p class="text-xs text-white/40 mt-0.5">Playlist · {playlist.songs.length} músicas</p>
  </div>
  <button
    class="w-8 h-8 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-60 hover:bg-white/10 transition-all flex-shrink-0"
    on:click={menu}
  >
    <i class="fal fa-ellipsis-v"></i>
  </button>
</li>
