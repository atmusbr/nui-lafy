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
  <!-- Backdrop -->
  <div
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 200 }}
    on:click={close}
  ></div>

  <!-- Bottom sheet -->
  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#282828] rounded-t-2xl overflow-hidden"
    transition:fly={{ y: 300, duration: 300, easing: cubicOut }}
  >
    <!-- Song info header -->
    <div class="flex items-center gap-3 px-4 py-4 border-b border-white/[0.06]">
      <img
        class="w-12 h-12 rounded-lg object-cover flex-shrink-0"
        src={song.image_url}
        alt={song.name}
        on:error={imgError}
      />
      <div class="min-w-0">
        <h1 class="font-semibold text-sm truncate">{song.name}</h1>
        <p class="text-white/50 text-xs truncate mt-0.5">{song.author}</p>
      </div>
      <button class="ml-auto w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0" on:click={close}>
        <i class="fas fa-times text-white/50 text-sm"></i>
      </button>
    </div>

    <!-- Actions -->
    <ul class="py-2 pb-6">
      <li
        class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors"
        on:click={like}
      >
        <i class="text-lg w-5 text-center {isLiked ? 'fas text-spotify' : 'far text-white/60'} fa-heart animate-[like_500ms]"></i>
        <span class="text-sm {isLiked ? 'text-spotify' : ''}">{isLiked ? 'Curtida' : 'Curtir'}</span>
      </li>

      <li
        class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors"
        on:click={openAdd}
      >
        <i class="far fa-plus-circle text-lg w-5 text-center text-white/60"></i>
        <span class="text-sm">Adicionar à Playlist</span>
      </li>

      {#if $currentPlaylist && $currentPlaylist.songs.includes(song._id)}
        <li
          class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors"
          on:click={removeFromPlaylist}
        >
          <i class="far fa-minus-circle text-lg w-5 text-center text-white/60"></i>
          <span class="text-sm">Remover desta Playlist</span>
        </li>
      {/if}
    </ul>
  </div>

  <!-- Add to Playlist sub-sheet -->
  {#if addOpen}
    <div
      class="absolute bottom-0 inset-x-0 z-40 bg-[#282828] rounded-t-2xl overflow-hidden"
      transition:fly={{ y: 300, duration: 300, easing: cubicOut }}
    >
      <div class="flex items-center gap-3 px-4 py-4 border-b border-white/[0.06]">
        <button class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors" on:click={closeAdd}>
          <i class="fas fa-arrow-left text-sm text-white/60"></i>
        </button>
        <h1 class="font-semibold text-sm">Adicionar à Playlist</h1>
      </div>

      <ul class="py-2 pb-6 overflow-y-auto max-h-64">
        {#each $playlists as playlist}
          <li
            class="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.06] cursor-pointer transition-colors"
            on:click={() => addToPlaylist(playlist)}
          >
            <img
              class="w-11 h-11 rounded-lg object-cover flex-shrink-0"
              src={playlist.image_url}
              alt={playlist.name}
              on:error={imgError}
            />
            <div class="min-w-0">
              <h1 class="text-sm truncate">{playlist.name}</h1>
              <p class="text-white/50 text-xs mt-0.5">Playlist • {playlist.songs.length} músicas</p>
            </div>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
{/if}
