<script>
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { contextMenu, currentPlaylist, playlistTick, likes, playlists } from '../lib/stores.js';
  import { http, toggleLike } from '../lib/api.js';
  import { imgError } from '../lib/placeholder.js';

  $: song = $contextMenu;

  let addOpen = false;

  $: isLiked = ($likes || []).includes(song?._id);

  const close = () => { addOpen = false; contextMenu.set(); };
  const openAdd = () => (addOpen = true);
  const closeAdd = () => (addOpen = false);
  const like = () => toggleLike(song);

  async function addToPlaylist(playlist) {
    if (playlist.songs.includes(song._id)) return;
    await http.post('playlists/' + playlist._id + '/' + song._id);
    playlist.songs.push(song._id);
    playlistTick.set();
    close();
  }

  async function removeFromPlaylist() {
    if ($currentPlaylist.type === 'LIKES') {
      await toggleLike(song);
    } else {
      await http.delete('playlists/' + $currentPlaylist._id + '/' + song._id);
    }
    $currentPlaylist.songs = $currentPlaylist.songs.filter((id) => id !== song._id);
    playlistTick.set();
    close();
  }
</script>

{#if song}
  <div
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 180 }}
    on:click={close}
  ></div>

  <!-- sheet principal -->
  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#161616] border-t border-white/[0.07] overflow-hidden"
    transition:fly={{ y: 300, duration: 280, easing: cubicOut }}
  >
    <!-- cabeçalho da música -->
    <div class="flex items-center gap-3 px-5 py-4 border-b border-white/[0.06]">
      <img
        class="w-12 h-12 rounded-xl object-cover flex-shrink-0"
        src={song.image_url}
        alt={song.name}
        on:error={imgError}
      />
      <div class="min-w-0 flex-1">
        <p class="font-semibold text-sm truncate">{song.name}</p>
        <p class="text-white/40 text-xs truncate mt-0.5">{song.author}</p>
      </div>
      <button
        class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0"
        on:click={close}
      >
        <i class="fas fa-times text-white/40 text-sm"></i>
      </button>
    </div>

    <!-- ações -->
    <ul class="py-1 pb-8">
      <li
        class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors"
        on:click={like}
      >
        <i class="text-base w-5 text-center {isLiked ? 'fas text-spotify' : 'far text-white/50'} fa-heart"></i>
        <span class="text-sm {isLiked ? 'text-spotify' : ''}">{isLiked ? 'Curtida' : 'Curtir'}</span>
      </li>

      <li
        class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors"
        on:click={openAdd}
      >
        <i class="far fa-plus-circle text-base w-5 text-center text-white/50"></i>
        <span class="text-sm">Adicionar à Playlist</span>
      </li>

      {#if $currentPlaylist && $currentPlaylist.songs.includes(song._id)}
        <li
          class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors"
          on:click={removeFromPlaylist}
        >
          <i class="far fa-minus-circle text-base w-5 text-center text-white/50"></i>
          <span class="text-sm">Remover desta Playlist</span>
        </li>
      {/if}
    </ul>
  </div>

  <!-- sub-sheet: adicionar à playlist -->
  {#if addOpen}
    <div
      class="absolute bottom-0 inset-x-0 z-40 bg-[#161616] border-t border-white/[0.07] overflow-hidden"
      transition:fly={{ y: 300, duration: 280, easing: cubicOut }}
    >
      <div class="flex items-center gap-3 px-5 py-4 border-b border-white/[0.06]">
        <button
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
          on:click={closeAdd}
        >
          <i class="fas fa-arrow-left text-sm text-white/50"></i>
        </button>
        <p class="font-semibold text-sm">Adicionar à Playlist</p>
      </div>

      <ul class="py-1 pb-8 overflow-y-auto max-h-60">
        {#each $playlists as playlist}
          <li
            class="flex items-center gap-3 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors"
            on:click={() => addToPlaylist(playlist)}
          >
            <img
              class="w-11 h-11 rounded-lg object-cover flex-shrink-0"
              src={playlist.image_url}
              alt={playlist.name}
              on:error={imgError}
            />
            <div class="min-w-0">
              <p class="text-sm truncate">{playlist.name}</p>
              <p class="text-white/40 text-xs mt-0.5">{playlist.songs.length} músicas</p>
            </div>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
{/if}
