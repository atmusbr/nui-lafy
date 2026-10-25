<script>
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { contextMenu, currentPlaylist, playlistTick, likes, playlists } from '../lib/stores.js';
  import { http, toggleLike, setLike } from '../lib/api.js';
  import { imgError } from '../lib/placeholder.js';

  $: song = $contextMenu;

  let addOpen = false;
  let pending = false;
  let actionError = '';

  $: isLiked = ($likes || []).includes(song?._id);

  const close = () => { if (pending) return; addOpen = false; actionError = ''; contextMenu.set(); };
  const openAdd = () => { if (!pending) { addOpen = true; actionError = ''; } };
  const closeAdd = () => { if (!pending) { addOpen = false; actionError = ''; } };
  async function like() {
    if (pending) return;
    pending = true;
    actionError = '';
    try {
      if (!(await toggleLike(song))) actionError = 'Não foi possível atualizar a curtida. Tente novamente.';
    } finally { pending = false; }
  }

  async function addToPlaylist(playlist) {
    if (pending || playlist.songs.includes(song._id)) return;
    const songId = song._id;
    pending = true;
    actionError = '';
    try {
      await http.post('playlists/' + playlist._id + '/' + songId);
      playlists.update(items => items.map(item => item._id === playlist._id
        ? { ...item, songs: [...new Set([...item.songs, songId])] } : item));
      if ($currentPlaylist?._id === playlist._id) currentPlaylist.update(item => ({ ...item, songs: [...new Set([...item.songs, songId])] }));
      playlistTick.set();
      pending = false;
      close();
    } catch {
      actionError = 'Não foi possível adicionar a música. Tente novamente.';
    } finally { pending = false; }
  }

  async function removeFromPlaylist() {
    if (pending || !$currentPlaylist) return;
    const playlist = $currentPlaylist;
    const songId = song._id;
    pending = true;
    actionError = '';
    try {
      if (playlist.type === 'LIKES') {
        if (!(await setLike(songId, false))) {
          actionError = 'Não foi possível remover a curtida. Tente novamente.';
          return;
        }
      } else {
        await http.delete('playlists/' + playlist._id + '/' + songId);
        playlists.update(items => items.map(item => item._id === playlist._id
          ? { ...item, songs: item.songs.filter(id => id !== songId) } : item));
      }
      if ($currentPlaylist?._id === playlist._id) currentPlaylist.update(item => ({ ...item, songs: item.songs.filter(id => id !== songId) }));
      playlistTick.set();
      pending = false;
      close();
    } catch {
      actionError = 'Não foi possível remover a música. Tente novamente.';
    } finally { pending = false; }
  }
</script>

{#if song}
  <button type="button" tabindex="-1" aria-label="Fechar opções da música" disabled={pending}
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 180 }}
    on:click={close}
  ></button>

  <!-- sheet principal -->
  <div
    role="dialog" aria-modal="true" aria-label="Opções da música" class="absolute bottom-0 inset-x-0 z-30 bg-[#161616] border-t border-white/[0.07] overflow-hidden"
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
        <p class="text-white/60 text-xs truncate mt-0.5">{song.author}</p>
      </div>
      <button
        class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0"
        disabled={pending} aria-label="Fechar opções da música"
        on:click={close}
      >
        <i class="fas fa-times text-white/60 text-sm"></i>
      </button>
    </div>

    <!-- ações -->
    {#if actionError && !addOpen}<p role="alert" class="px-5 pt-3 text-xs text-red-300">{actionError}</p>{/if}
    <div class="py-1 pb-8">
      <button
        class="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors disabled:opacity-50"
        disabled={pending}
        on:click={like}
      >
        <i class="text-base w-5 text-center {isLiked ? 'fas text-spotify' : 'far text-white/50'} fa-heart"></i>
        <span class="text-sm {isLiked ? 'text-spotify' : ''}">{isLiked ? 'Curtida' : 'Curtir'}</span>
      </button>

      <button
        class="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors disabled:opacity-50"
        disabled={pending}
        on:click={openAdd}
      >
        <i class="far fa-plus-circle text-base w-5 text-center text-white/50"></i>
        <span class="text-sm">Adicionar à Playlist</span>
      </button>

      {#if $currentPlaylist && $currentPlaylist.songs.includes(song._id)}
        <button
          class="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors disabled:opacity-50"
          disabled={pending}
          on:click={removeFromPlaylist}
        >
          <i class="far fa-minus-circle text-base w-5 text-center text-white/50"></i>
          <span class="text-sm">Remover desta Playlist</span>
        </button>
      {/if}
    </div>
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
          disabled={pending} aria-label="Voltar às opções da música"
          on:click={closeAdd}
        >
          <i class="fas fa-arrow-left text-sm text-white/50"></i>
        </button>
        <p class="font-semibold text-sm">Adicionar à Playlist</p>
      </div>

      {#if actionError}<p role="alert" class="px-5 pt-3 text-xs text-red-300">{actionError}</p>{/if}
      <ul class="py-1 pb-8 overflow-y-auto max-h-60">
        {#each $playlists as playlist (playlist._id)}
          <li
          >
          <button class="w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-white/[0.06] transition-colors disabled:opacity-50"
            disabled={pending || playlist.songs.includes(song._id)}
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
              <p class="text-white/60 text-xs mt-0.5">{playlist.songs.includes(song._id) ? 'Já adicionada' : `${playlist.songs.length} músicas`}</p>
            </div>
          </button>
          </li>
        {:else}
          <li class="px-5 py-6 text-sm text-white/60">Crie uma playlist na Biblioteca para adicionar músicas.</li>
        {/each}
      </ul>
    </div>
  {/if}
{/if}
