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

<div class="flex flex-col h-full overflow-hidden">

  <!-- header -->
  <div class="flex items-center justify-between px-5 pt-12 pb-5">
    <h1 class="text-2xl font-bold">Biblioteca</h1>
    <button
      class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
      on:click={() => (creating = {})}
    >
      <i class="far fa-plus text-lg"></i>
    </button>
  </div>

  <!-- lista -->
  <ul class="px-5 overflow-y-auto flex-1 {$currentSong ? 'pb-40' : 'pb-24'}">
    <!-- curtidas -->
    <li
      class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] active:bg-white/[0.08] px-3 py-2.5 -mx-3 cursor-pointer transition-colors"
      on:click={() => push('/playlists/liked')}
    >
      <Avatar class="w-12 h-12 flex-shrink-0 rounded-xl" />
      <div>
        <p class="text-sm font-medium">Músicas Curtidas</p>
        <p class="text-xs text-white/40 mt-0.5">Playlist · {$likes.length} músicas</p>
      </div>
    </li>

    {#each $playlists as playlist (playlist._id)}
      <PlaylistItem {playlist} on:menu={(e) => openMenu(playlist, e.detail)} />
    {/each}

    {#if $playlists.length === 0}
      <li class="flex flex-col items-center justify-center py-14 text-center">
        <div class="w-16 h-16 rounded-2xl bg-white/[0.07] flex items-center justify-center mb-4">
          <i class="fal fa-rectangle-vertical-history text-2xl text-white/25"></i>
        </div>
        <p class="text-sm font-medium text-white/50">Nenhuma playlist</p>
        <p class="text-xs text-white/25 mt-1">Toque em + para criar</p>
      </li>
    {/if}
  </ul>
</div>

<!-- bottom sheet: criar playlist -->
{#if creating}
  <div
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 180 }}
    on:click={() => (creating = null)}
  ></div>

  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#161616] border-t border-white/[0.07]"
    transition:fly={{ y: 300, duration: 280, easing: cubicOut }}
  >
    <div class="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
      <p class="font-bold text-base">Nova playlist</p>
      <button
        class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
        on:click={() => (creating = null)}
      >
        <i class="fas fa-times text-white/40 text-sm"></i>
      </button>
    </div>

    <div class="px-5 pt-4 pb-8 flex flex-col gap-4">
      <input
        class="bg-white/[0.07] border border-white/[0.08] rounded-xl px-4 py-3 w-full text-sm placeholder:text-white/30 focus:border-white/15 focus:bg-white/[0.1] transition-colors"
        placeholder="Nome da playlist"
        bind:value={creating.name}
        on:keydown={e => e.key === 'Enter' && create()}
      />
      <div class="flex gap-2.5">
        <button
          class="flex-1 py-3 rounded-xl border border-white/[0.1] text-white/50 hover:bg-white/[0.06] transition-colors text-sm"
          on:click={() => (creating = null)}
        >Cancelar</button>
        <button
          class="flex-1 py-3 rounded-xl bg-spotify text-black font-bold text-sm hover:brightness-110 transition-all disabled:opacity-40"
          disabled={!creating.name?.trim()}
          on:click={create}
        >Criar</button>
      </div>
    </div>
  </div>
{/if}

<!-- bottom sheet: opções da playlist -->
{#if selected}
  <div
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 180 }}
    on:click={() => (selected = null)}
  ></div>

  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#161616] border-t border-white/[0.07] overflow-hidden"
    transition:fly={{ y: 300, duration: 280, easing: cubicOut }}
  >
    <div class="flex items-center gap-3 px-5 py-4 border-b border-white/[0.06]">
      <img
        class="w-12 h-12 rounded-xl object-cover flex-shrink-0"
        src={selected.image_url}
        alt={selected.name}
        on:error={imgError}
      />
      <div class="min-w-0 flex-1">
        <p class="font-semibold text-sm truncate">{selected.name}</p>
        <p class="text-white/40 text-xs mt-0.5">{selected.songs.length} músicas</p>
      </div>
      <button
        class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0"
        on:click={() => (selected = null)}
      >
        <i class="fas fa-times text-white/40 text-sm"></i>
      </button>
    </div>

    <ul class="py-1 pb-8">
      <li class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors" on:click={play}>
        <i class="far fa-play text-base w-5 text-center text-white/50"></i>
        <span class="text-sm">Tocar Playlist</span>
      </li>
      <a href="#/playlists/{selected._id}" on:click={() => (selected = null)}>
        <li class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors">
          <i class="fal fa-list-music text-base w-5 text-center text-white/50"></i>
          <span class="text-sm">Ver Playlist</span>
        </li>
      </a>
      <a href="#/playlists/{selected._id}?action=edit" on:click={() => (selected = null)}>
        <li class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors">
          <i class="fal fa-pen-alt text-base w-5 text-center text-white/50"></i>
          <span class="text-sm">Editar Playlist</span>
        </li>
      </a>
      <li class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] cursor-pointer transition-colors" on:click={remove}>
        <i class="far fa-trash-alt text-base w-5 text-center text-red-400/60"></i>
        <span class="text-sm text-red-400/70">Excluir Playlist</span>
      </li>
    </ul>
  </div>
{/if}
