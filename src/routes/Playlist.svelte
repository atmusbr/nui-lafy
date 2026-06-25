<script>
  import { onMount, onDestroy } from 'svelte';
  import { fly, scale, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { location } from 'svelte-spa-router';
  import { currentSong, currentPlaylist, likes, playlists, busy } from '../lib/stores.js';
  import { get } from 'svelte/store';
  import { loadPlaylist, pushHistory, playQueue, http } from '../lib/api.js';
  import Avatar from '../components/Avatar.svelte';
  import SongRow from '../components/SongRow.svelte';
  import { imgError } from '../lib/placeholder.js';

  export let params;

  let songs = [];
  let shuffle = false;
  let loop = false;

  function resolvePlaylist(id) {
    if (id === 'liked') {
      return { _id: 'liked', name: 'Músicas Curtidas', type: 'LIKES', songs: get(likes) };
    }
    return get(playlists).find((p) => String(p._id) === String(id));
  }

  $: playlist = resolvePlaylist(params?.playlist);
  $: if (playlist) currentPlaylist.set(playlist);

  let editing = new URLSearchParams($location.split('?')[1] || '').get('action') === 'edit';

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function play(songId, allSongs) {
    const queue = [...allSongs];
    if (!queue.length || !queue.includes(songId)) return;
    busy.set(true);
    (async () => {
      try {
        let head;
        while ((head = queue.shift()) !== songId) {
          if (loop || shuffle) queue.push(head);
        }
        if (shuffle) shuffleArray(queue);
        queue.unshift(songId);
        await pushHistory('PLAYLIST', playlist._id);
        await playQueue(queue, loop);
      } finally {
        busy.set(false);
      }
    })();
  }

  function playAll() {
    const all = playlist.songs;
    if (shuffle) { play(all[Math.floor(Math.random() * all.length)], all); }
    else { play(all[0], all); }
  }

  async function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const imageUrl = data.get('image_url').trim();
    const name = data.get('name').trim();
    if (imageUrl) {
      const res = await fetch(imageUrl);
      if (res.status < 200 || res.status >= 300) return;
      if (!res.headers.get('content-type').includes('image/')) return;
      playlist.image_url = imageUrl;
      playlist = playlist;
    }
    if (name) { playlist.name = name; playlist = playlist; }
    await http.put('playlists/' + playlist._id, { name, image_url: imageUrl });
    editing = false;
  }

  function onScroll(e) {
    const el = e.currentTarget;
    if (el.scrollTop >= el.scrollHeight - el.clientHeight) {
      busy.set(true);
      loadPlaylist(playlist, songs.length)
        .then((res) => { songs = songs.concat(res.data); })
        .finally(() => busy.set(false));
    }
  }

  onMount(() => {
    busy.set(true);
    loadPlaylist(playlist).then((res) => { songs = res.data; }).finally(() => busy.set(false));
  });

  onDestroy(() => {
    if (get(currentPlaylist)?._id === playlist._id) currentPlaylist.set();
  });

  $: if ($currentPlaylist) {
    songs = songs.filter((s) => $currentPlaylist.songs.includes(s._id));
  }
</script>

{#if playlist}
<div class="absolute inset-0 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-20'}" on:scroll={onScroll}>

  <!-- capa -->
  <div class="relative">
    {#if playlist.type === 'LIKES'}
      <div class="w-full h-56 bg-gradient-to-br from-[#4131F4] to-[#C3F0D8] flex items-center justify-center">
        <i class="fas fa-heart text-6xl text-white drop-shadow-lg"></i>
      </div>
    {:else}
      <img
        class="w-full h-56 object-cover"
        src={playlist.image_url}
        alt=""
        on:error={imgError}
        on:click={() => (editing = true)}
      />
    {/if}
    <div class="absolute inset-0 bg-gradient-to-b from-black/5 via-black/30 to-[#0a0a0a]"></div>
    <button
      class="absolute top-5 left-5 w-9 h-9 flex items-center justify-center rounded-full bg-black/50 hover:bg-black/70 transition-colors"
      on:click={() => history.back()}
    >
      <i class="fas fa-arrow-left text-sm"></i>
    </button>
  </div>

  <!-- info -->
  <div class="px-5 pt-3 pb-4">
    <h1 class="text-2xl font-bold leading-tight">{playlist.name}</h1>
    <p class="text-white/40 text-xs mt-1 uppercase tracking-widest">{playlist.songs.length} músicas</p>

    {#if playlist.songs.length > 0}
      <div class="mt-5 flex items-center justify-between">
        <div class="flex items-center gap-4">
          <button
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            on:click={() => (loop = !loop)}
          >
            <i class="fal text-xl {loop ? 'text-spotify' : 'text-white/35'} fa-repeat-alt"></i>
          </button>
          <button
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            on:click={() => (shuffle = !shuffle)}
          >
            <i class="fal text-xl {shuffle ? 'text-spotify' : 'text-white/35'} fa-shuffle"></i>
          </button>
        </div>
        <button
          class="w-14 h-14 rounded-full bg-spotify flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-lg"
          style="box-shadow: 0 8px 28px rgba(30,215,96,0.4)"
          on:click={playAll}
        >
          <i class="fas fa-play text-black text-lg ml-1"></i>
        </button>
      </div>

    {:else if playlist.type !== 'LIKES'}
      <div class="flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}" style="min-height:40vh">
        <p class="text-white/40 text-sm mb-4">Nenhuma música ainda</p>
        <a href="#/search" class="bg-white/[0.08] border border-white/[0.08] rounded-full py-2 px-6 text-sm hover:bg-white/[0.12] transition-colors">
          Adicionar músicas
        </a>
      </div>
    {:else}
      <div class="flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}" style="min-height:40vh">
        <p class="text-white/40 text-sm mb-4">Nenhuma música curtida</p>
        <a href="#/search" class="bg-white/[0.08] border border-white/[0.08] rounded-full py-2 px-6 text-sm hover:bg-white/[0.12] transition-colors">
          Buscar músicas
        </a>
      </div>
    {/if}
  </div>

  <!-- lista -->
  {#if songs.length > 0}
    <ul class="px-5 pb-2">
      {#each songs as song (song._id)}
        <SongRow {song} on:click={() => play(song._id, playlist.songs)} />
      {/each}
    </ul>
  {/if}
</div>

<!-- modal editar -->
{#if editing}
  <div
    class="absolute inset-0 bg-black/60 z-10 flex items-center justify-center"
    transition:fade={{ duration: 150 }}
    on:click|self={() => (editing = false)}
  >
    <div
      class="bg-[#1c1c1c] border border-white/[0.08] rounded-2xl p-6 w-72 flex flex-col gap-5 shadow-2xl"
      transition:scale={{ duration: 220, easing: cubicOut, start: 0.93 }}
    >
      <div class="flex items-center gap-4">
        <img class="w-14 h-14 rounded-xl object-cover flex-shrink-0" src={playlist.image_url} alt="" on:error={imgError} />
        <div>
          <p class="font-bold text-sm">Editar playlist</p>
          <p class="text-white/40 text-xs mt-0.5">Altere nome ou capa</p>
        </div>
      </div>

      <form class="flex flex-col gap-3" on:submit={save}>
        <input
          name="image_url"
          value={playlist.image_url}
          placeholder="URL da capa"
          class="bg-white/[0.07] border border-white/[0.08] rounded-xl px-4 py-2.5 w-full text-sm placeholder:text-white/30 focus:border-white/20 focus:bg-white/[0.1] transition-colors"
        />
        <input
          name="name"
          value={playlist.name}
          placeholder="Nome da playlist"
          class="bg-white/[0.07] border border-white/[0.08] rounded-xl px-4 py-2.5 w-full text-sm placeholder:text-white/30 focus:border-white/20 focus:bg-white/[0.1] transition-colors"
        />
        <div class="flex gap-2.5 mt-1">
          <button
            type="button"
            class="flex-1 py-2.5 rounded-xl border border-white/[0.1] text-white/50 hover:bg-white/[0.05] transition-colors text-sm"
            on:click={() => (editing = false)}
          >Cancelar</button>
          <button class="flex-1 py-2.5 rounded-xl bg-spotify text-black font-bold text-sm hover:brightness-110 transition-all">
            Salvar
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
{/if}
