<script>
  export let params = {};
  import { push } from 'svelte-spa-router';
  import { fly } from 'svelte/transition';
  import { likes, playlists } from '../lib/stores.js';
  import { createPlaylist, deletePlaylist, pushHistory, playQueue } from '../lib/api.js';
  import Avatar from '../components/Avatar.svelte';
  import PlaylistItem from '../components/PlaylistItem.svelte';

  // playlist selecionada (overlay de opções) — original: ctx[5]
  let selected = null;
  // formulário de nova playlist (modal) — original: ctx[3]
  let creating = null;

  // cria a nova playlist e a adiciona ao store (original: a74)
  async function create() {
    const res = await createPlaylist({
      name: creating.name,
      image_url: 'https://picsum.photos/200?v=' + Date.now()
    });
    playlists.update((list) => list.concat(res.data));
    creating = null;
  }

  // toca todas as músicas da playlist selecionada (original: F_V)
  async function play() {
    await pushHistory('PLAYLIST', selected._id);
    await playQueue(selected.songs.slice());
    selected = null;
  }

  // exclui a playlist selecionada (original: Q03)
  async function remove() {
    playlists.update((list) => list.filter((p) => p._id !== selected?._id));
    await deletePlaylist(selected._id);
    pushHistory('PLAYLIST', selected?._id);
    selected = null;
  }

  // abre o overlay de opções de uma playlist (original: ctx[11])
  function openMenu(playlist, event) {
    event.preventDefault();
    selected = playlist;
  }
</script>

<div class="flex items-center justify-between text-2xl p-5 pt-12">
  <h1>Sua biblioteca</h1>
  <button class="button" on:click={() => (creating = {})}>
    <i class="far fa-plus"></i>
  </button>
</div>

<ul class="p-5 pt-0 pb-24 h-full overflow-y-auto space-y-2 rounded-3xl">
  <!-- atalho fixo: Músicas Curtidas -->
  <li class="flex items-center space-x-4">
    <Avatar class=" from-[#4131F4] to-[#C3F0D8] grid-center" on:click={() => push('/playlists/liked')} />
    <div>
      <h1 class="text-base">Músicas Curtidas</h1>
      <p class="text-xs opacity-50">Playlist • {$likes.length} músicas</p>
    </div>
  </li>

  {#each $playlists as playlist (playlist._id)}
    <PlaylistItem {playlist} on:menu={(e) => openMenu(playlist, e.detail)} />
  {/each}
</ul>

<!-- modal: criar playlist -->
{#if creating}
  <div
    class="absolute inset-0 bg-gradient-to-b from-neutral-500 to-black z-10 pt-32 flex flex-col items-center"
    transition:fly={{ x: 300, duration: 500 }}
  >
    <h1 class="font-bold">Dê um nome para sua playlist.</h1>
    <div class="w-64 mt-4">
      <input
        class="border-b-[0.5px] border-black w-full py-1 underline text-2xl bg-transparent text-center"
        bind:value={creating.name}
      />
    </div>
    <div class="flex justify-around w-48 text-xs mt-8">
      <button class="text-neutral-400" on:click={() => (creating = null)}>CANCELAR</button>
      <button class="text-spotify" on:click={create}>CRIAR</button>
    </div>
  </div>
{/if}

<!-- overlay: opções da playlist -->
{#if selected}
  <div
    class="absolute inset-0 bg-black z-20 pt-12 flex flex-col items-center"
    transition:fly={{ y: 300, duration: 500 }}
  >
    <div class="absolute top-5 inset-x-5 flex">
      <button class="opacity-50" on:click={() => (selected = null)}>
        <i class="fas fa-arrow-left"></i>
      </button>
      <h1 class="absolute inset-x-20 font-bold text-center">Playlist</h1>
    </div>
    <h1>{selected.name}</h1>
    <img class="w-32 h-32 mt-4 rounded" src={selected.image_url} alt="" />
    <ul class="flex flex-col w-full space-y-3 mt-5 px-10 overflow-y-auto">
      <li on:click={play}>
        <i class="far fa-play mr-4 opacity-50"></i>Tocar esta Playlist
      </li>
      <a href="#/playlists/{selected._id}">
        <li>
          <i class="fal fa-music mr-4 opacity-50"></i>Ver esta Playlist
        </li>
      </a>
      <a href="#/playlists/{selected._id}?action=edit">
        <li>
          <i class="fal fa-pen-alt mr-4 opacity-50"></i>Editar esta Playlist
        </li>
      </a>
      <li on:click={remove}>
        <i class="far fa-minus-circle mr-4 opacity-50"></i>Excluir esta Playlist
      </li>
    </ul>
  </div>
{/if}
