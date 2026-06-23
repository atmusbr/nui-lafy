<script>
  export let params = {};
  import { push } from 'svelte-spa-router';
  import { fly, scale, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { likes, playlists, currentSong } from '../lib/stores.js';
  import { createPlaylist, deletePlaylist, pushHistory, playQueue } from '../lib/api.js';
  import { imgError } from '../lib/placeholder.js';
  import Avatar from '../components/Avatar.svelte';
  import PlaylistItem from '../components/PlaylistItem.svelte';

  let selected = null;
  let creating = null;

  async function create() {
    const res = await createPlaylist({
      name: creating.name,
      image_url: 'https://picsum.photos/200?v=' + Date.now()
    });
    playlists.update((list) => list.concat(res.data));
    creating = null;
  }

  async function play() {
    await pushHistory('PLAYLIST', selected._id);
    await playQueue(selected.songs.slice());
    selected = null;
  }

  async function remove() {
    playlists.update((list) => list.filter((p) => p._id !== selected?._id));
    await deletePlaylist(selected._id);
    pushHistory('PLAYLIST', selected?._id);
    selected = null;
  }

  function openMenu(playlist, event) {
    event.preventDefault();
    selected = playlist;
  }
</script>

<!-- Header -->
<div class="flex items-center justify-between px-5 pt-10 pb-4">
  <h1 class="text-2xl font-bold">Sua biblioteca</h1>
  <button
    class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
    on:click={() => (creating = {})}
  >
    <i class="far fa-plus text-lg"></i>
  </button>
</div>

<!-- List -->
<ul class="px-5 overflow-y-auto flex-1 space-y-1 {$currentSong ? 'pb-40' : 'pb-24'}">
  <li
    class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] px-2 -mx-2 py-1 cursor-pointer transition-colors"
    on:click={() => push('/playlists/liked')}
  >
    <Avatar class="from-[#4131F4] to-[#C3F0D8] grid-center rounded-lg flex-shrink-0" />
    <div>
      <h1 class="text-sm font-medium">Músicas Curtidas</h1>
      <p class="text-xs text-white/50 mt-0.5">Playlist • {$likes.length} músicas</p>
    </div>
  </li>

  {#each $playlists as playlist (playlist._id)}
    <PlaylistItem {playlist} on:menu={(e) => openMenu(playlist, e.detail)} />
  {/each}

  {#if $playlists.length === 0}
    <li class="flex flex-col items-center justify-center py-14 text-center">
      <div class="w-16 h-16 rounded-full bg-white/[0.06] flex items-center justify-center mb-4">
        <i class="fal fa-rectangle-vertical-history text-2xl text-white/30"></i>
      </div>
      <h1 class="text-sm font-medium text-white/60">Nenhuma playlist ainda</h1>
      <p class="text-xs text-white/30 mt-1">Toque em + para criar sua primeira playlist</p>
    </li>
  {/if}
</ul>

<!-- Modal: criar playlist -->
{#if creating}
  <div
    class="absolute inset-0 bg-black/60 backdrop-blur-sm z-10 flex items-center justify-center"
    transition:fade={{ duration: 150 }}
    on:click|self={() => (creating = null)}
  >
    <div
      class="bg-[#282828] rounded-2xl p-6 w-72 flex flex-col gap-5 shadow-2xl"
      transition:scale={{ duration: 250, easing: cubicOut, start: 0.92 }}
    >
      <div>
        <h1 class="text-lg font-bold">Nova playlist</h1>
        <p class="text-white/50 text-sm mt-1">Dê um nome para identificar sua playlist.</p>
      </div>

      <input
        class="bg-white/[0.08] border border-white/[0.1] rounded-xl px-4 py-3 w-full text-center text-base placeholder:text-white/30 focus:border-spotify focus:bg-white/[0.12] transition-colors"
        placeholder="Nome da playlist"
        bind:value={creating.name}
        on:keydown={e => e.key === 'Enter' && create()}
      />

      <div class="flex gap-3">
        <button
          class="flex-1 py-2.5 rounded-xl border border-white/[0.12] text-white/60 hover:bg-white/[0.06] transition-colors text-sm font-medium"
          on:click={() => (creating = null)}
        >Cancelar</button>
        <button
          class="flex-1 py-2.5 rounded-xl bg-spotify text-black font-bold text-sm hover:brightness-110 transition-all disabled:opacity-40"
          disabled={!creating.name?.trim()}
          on:click={create}
        >Criar</button>
      </div>
    </div>
  </div>
{/if}

<!-- Bottom sheet: opções da playlist -->
{#if selected}
  <div
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 200 }}
    on:click={() => (selected = null)}
  ></div>

  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#282828] rounded-t-2xl overflow-hidden"
    transition:fly={{ y: 300, duration: 300, easing: cubicOut }}
  >
    <!-- Header da sheet -->
    <div class="flex items-center gap-3 px-4 py-4 border-b border-white/[0.06]">
      <img
        class="w-12 h-12 rounded-lg object-cover flex-shrink-0"
        src={selected.image_url}
        alt={selected.name}
        on:error={imgError}
      />
      <div class="min-w-0">
        <h1 class="font-semibold text-sm truncate">{selected.name}</h1>
        <p class="text-white/50 text-xs mt-0.5">{selected.songs.length} músicas</p>
      </div>
      <button
        class="ml-auto w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0"
        on:click={() => (selected = null)}
      >
        <i class="fas fa-times text-white/50 text-sm"></i>
      </button>
    </div>

    <!-- Ações -->
    <ul class="py-2 pb-6">
      <li
        class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors"
        on:click={play}
      >
        <i class="far fa-play text-lg w-5 text-center text-white/60"></i>
        <span class="text-sm">Tocar esta Playlist</span>
      </li>
      <a href="#/playlists/{selected._id}" on:click={() => (selected = null)}>
        <li class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors">
          <i class="fal fa-list-music text-lg w-5 text-center text-white/60"></i>
          <span class="text-sm">Ver esta Playlist</span>
        </li>
      </a>
      <a href="#/playlists/{selected._id}?action=edit" on:click={() => (selected = null)}>
        <li class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors">
          <i class="fal fa-pen-alt text-lg w-5 text-center text-white/60"></i>
          <span class="text-sm">Editar esta Playlist</span>
        </li>
      </a>
      <li
        class="flex items-center gap-4 px-5 py-3.5 hover:bg-white/[0.06] cursor-pointer transition-colors"
        on:click={remove}
      >
        <i class="far fa-trash-alt text-lg w-5 text-center text-red-400/70"></i>
        <span class="text-sm text-red-400/80">Excluir esta Playlist</span>
      </li>
    </ul>
  </div>
{/if}
