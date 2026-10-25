<script>
  export let params = {};
  import { push } from 'svelte-spa-router';
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { likes, playlists, currentSong, busy, lastPlayed } from '../lib/stores.js';
  import { createPlaylist, deletePlaylist, pushHistory, playQueue } from '../lib/api.js';
  import { imgError } from '../lib/placeholder.js';
  import Avatar from '../components/Avatar.svelte';
  import PlaylistItem from '../components/PlaylistItem.svelte';

  let selected = null;
  let creating = null;
  let pending = false;
  let message = '';
  let formError = '';
  let confirmDelete = false;

  function closeSheet() {
    if (pending) return;
    creating = selected = null;
    formError = '';
    confirmDelete = false;
  }

  function openCreate() {
    if (pending) return;
    selected = null;
    creating = { name: '' };
    formError = message = '';
  }

  async function create() {
    const name = creating?.name?.trim();
    if (pending || !name) return;
    pending = true;
    formError = '';
    try {
      const res = await createPlaylist({ name, image_url: 'https://picsum.photos/seed/lafy-playlist/200' });
      if (!res.data?._id) throw new Error('Invalid playlist');
      playlists.update((list) => list.some(p => p._id === res.data._id) ? list : list.concat(res.data));
      creating = null;
      message = 'Playlist criada. Adicione suas músicas pelo menu de opções.';
    } catch {
      formError = 'Não foi possível criar a playlist. Tente novamente.';
    } finally {
      pending = false;
    }
  }

  async function play() {
    if (pending || $busy || !selected?.songs.length) return;
    const playlist = selected;
    pending = true;
    busy.set(true);
    formError = '';
    try {
      await pushHistory('PLAYLIST', playlist._id);
      await playQueue(playlist.songs.slice());
      selected = null;
    } catch {
      formError = 'Não foi possível tocar esta playlist. Tente novamente.';
    } finally {
      pending = false;
      busy.set(false);
    }
  }

  async function remove() {
    if (pending || !selected) return;
    const id = selected._id;
    pending = true;
    formError = '';
    try {
      await deletePlaylist(id);
      playlists.update(list => list.filter(p => p._id !== id));
      lastPlayed.update(items => items.filter(item => item.type !== 'PLAYLIST' || item.id !== id));
      selected = null;
      confirmDelete = false;
      message = 'Playlist excluída.';
    } catch {
      formError = 'Não foi possível excluir a playlist. Ela foi mantida na biblioteca.';
    } finally {
      pending = false;
    }
  }

  function openMenu(playlist, event) {
    event.preventDefault();
    if (pending) return;
    creating = null;
    formError = message = '';
    confirmDelete = false;
    selected = playlist;
  }
</script>

<div class="flex flex-col h-full overflow-hidden">

  <!-- header -->
  <div class="flex items-center justify-between px-5 pt-12 pb-5">
    <h1 class="text-2xl font-bold">Biblioteca</h1>
    <button
      class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
      aria-label="Criar playlist"
      title="Criar playlist"
      disabled={pending}
      on:click={openCreate}
    >
      <i class="far fa-plus text-lg"></i>
    </button>
  </div>
  {#if message}<p role="status" class="mx-5 mb-4 rounded-xl border border-spotify/20 bg-spotify/[0.08] px-3 py-2.5 text-xs text-white/80">{message}</p>{/if}

  <!-- lista -->
  <ul class="px-5 overflow-y-auto flex-1 {$currentSong ? 'pb-40' : 'pb-24'}">
    <!-- curtidas -->
    <li
      class="flex items-center gap-3 rounded-xl hover:bg-white/[0.06] active:bg-white/[0.08] px-3 py-2.5 -mx-3 cursor-pointer transition-colors"
    >
      <button class="flex w-full items-center gap-3 text-left rounded-xl" on:click={() => push('/playlists/liked')}>
      <Avatar class="w-12 h-12 flex-shrink-0 rounded-xl" />
      <div>
        <p class="text-sm font-medium">Músicas Curtidas</p>
        <p class="text-xs text-white/60 mt-0.5">Playlist · {$likes.length} {$likes.length === 1 ? 'música' : 'músicas'}</p>
      </div>
      </button>
    </li>

    {#each $playlists as playlist (playlist._id)}
      <PlaylistItem {playlist} on:menu={(e) => openMenu(playlist, e.detail)} />
    {/each}

    {#if $playlists.length === 0}
      <li class="flex flex-col items-center justify-center py-14 text-center">
        <div class="w-16 h-16 rounded-2xl bg-white/[0.07] flex items-center justify-center mb-4">
          <i class="fal fa-rectangle-vertical-history text-2xl text-white/25"></i>
        </div>
        <p class="text-sm font-medium text-white/80">Sua biblioteca começa aqui</p>
        <p class="text-xs text-white/60 mt-1">Separe suas músicas por momento.</p>
        <button class="mt-4 bg-spotify text-black text-sm font-semibold rounded-full px-5 py-2.5" on:click={openCreate}>Criar playlist</button>
      </li>
    {/if}
  </ul>
</div>

<!-- bottom sheet: criar playlist -->
{#if creating}
  <button type="button" tabindex="-1" aria-label="Fechar criação de playlist" disabled={pending}
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 180 }}
    on:click={closeSheet}
  ></button>

  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#161616] border-t border-white/[0.07]"
    role="dialog" aria-modal="true" aria-label="Nova playlist"
    transition:fly={{ y: 300, duration: 280, easing: cubicOut }}
  >
    <div class="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
      <p class="font-bold text-base">Nova playlist</p>
      <button
        class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
        aria-label="Fechar criação de playlist"
        disabled={pending}
        on:click={closeSheet}
      >
        <i class="fas fa-times text-white/40 text-sm"></i>
      </button>
    </div>

    <form class="px-5 pt-4 pb-8 flex flex-col gap-4" on:submit|preventDefault={create}>
      <input
        class="bg-white/[0.07] border border-white/[0.08] rounded-xl px-4 py-3 w-full text-sm placeholder:text-white/30 focus:border-white/15 focus:bg-white/[0.1] transition-colors"
        placeholder="Nome da playlist"
        aria-label="Nome da playlist"
        maxlength="100"
        disabled={pending}
        bind:value={creating.name}
      />
      {#if formError}<p role="alert" class="text-xs text-red-300">{formError}</p>{/if}
      <div class="flex gap-2.5">
        <button
          class="flex-1 py-3 rounded-xl border border-white/[0.1] text-white/50 hover:bg-white/[0.06] transition-colors text-sm"
          type="button" disabled={pending}
          on:click={closeSheet}
        >Cancelar</button>
        <button
          class="flex-1 py-3 rounded-xl bg-spotify text-black font-bold text-sm hover:brightness-110 transition-all disabled:opacity-40"
          disabled={pending || !creating.name?.trim()}
          type="submit"
        >{pending ? 'Criando...' : 'Criar'}</button>
      </div>
    </form>
  </div>
{/if}

<!-- bottom sheet: opções da playlist -->
{#if selected}
  <button type="button" tabindex="-1" aria-label="Fechar opções da playlist" disabled={pending}
    class="absolute inset-0 bg-black/60 z-20"
    transition:fade={{ duration: 180 }}
    on:click={closeSheet}
  ></button>

  <div
    class="absolute bottom-0 inset-x-0 z-30 bg-[#161616] border-t border-white/[0.07] overflow-hidden"
    role="dialog" aria-modal="true" aria-label="Opções da playlist"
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
        <p class="text-white/60 text-xs mt-0.5">{selected.songs.length} {selected.songs.length === 1 ? 'música' : 'músicas'}</p>
      </div>
      <button
        class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors flex-shrink-0"
        aria-label="Fechar opções da playlist" disabled={pending}
        on:click={closeSheet}
      >
        <i class="fas fa-times text-white/40 text-sm"></i>
      </button>
    </div>

    {#if formError}<p role="alert" class="px-5 pt-3 text-xs text-red-300">{formError}</p>{/if}
    {#if confirmDelete}
      <div class="px-5 pt-4 pb-8">
        <p class="text-sm text-white/80">Excluir “{selected.name}” da biblioteca?</p>
        <p class="text-xs text-white/60 mt-2">As músicas curtidas serão mantidas.</p>
        <div class="flex gap-3 mt-5">
          <button class="flex-1 py-3 rounded-xl bg-white/10 text-sm" disabled={pending} on:click={() => { confirmDelete = false; formError = ''; }}>Cancelar</button>
          <button class="flex-1 py-3 rounded-xl bg-red-400/15 text-red-300 text-sm font-semibold disabled:opacity-50" disabled={pending} on:click={remove}>{pending ? 'Excluindo...' : 'Excluir'}</button>
        </div>
      </div>
    {:else}
    <div class="py-1 pb-8">
      <button class="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors disabled:opacity-40" disabled={pending || $busy || !selected.songs.length} on:click={play}>
        <i class="far fa-play text-base w-5 text-center text-white/50"></i>
        <span class="text-sm">{pending ? 'Carregando...' : 'Tocar playlist'}</span>
      </button>
      <a href="#/playlists/{selected._id}" on:click={closeSheet} class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors">
          <i class="fal fa-list-music text-base w-5 text-center text-white/50"></i>
          <span class="text-sm">Ver Playlist</span>
      </a>
      <a href="#/playlists/{selected._id}?action=edit" on:click={closeSheet} class="flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors">
          <i class="fal fa-pen-alt text-base w-5 text-center text-white/50"></i>
          <span class="text-sm">Editar Playlist</span>
      </a>
      <button class="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/[0.06] transition-colors" disabled={pending} on:click={() => { confirmDelete = true; formError = ''; }}>
        <i class="far fa-trash-alt text-base w-5 text-center text-red-400/60"></i>
        <span class="text-sm text-red-400/70">Excluir Playlist</span>
      </button>
    </div>
    {/if}
  </div>
{/if}
