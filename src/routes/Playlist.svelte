<script>
  import { onMount, onDestroy } from 'svelte';
  import { fly, scale } from 'svelte/transition';
  import { location } from 'svelte-spa-router';
  import {
    currentSong,
    currentPlaylist,
    likes,
    playlists,
    busy
  } from '../lib/stores.js';
  import { get } from 'svelte/store';
  import { loadPlaylist, pushHistory, playQueue, http } from '../lib/api.js';
  import Avatar from '../components/Avatar.svelte';
  import SongRow from '../components/SongRow.svelte';
  import { imgError } from '../lib/placeholder.js';

  // params da rota (svelte-spa-router): params.playlist = id ou "liked"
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

  // playlist reativa aos params — atualiza se o router reutilizar o componente
  $: playlist = resolvePlaylist(params?.playlist);
  // sincroniza o store (usado por SongMenu, etc.) sem depender dele para renderizar
  $: if (playlist) currentPlaylist.set(playlist);

  // overlay de edição aberto quando ?action=edit está na querystring — original: ctx[4]
  let editing =
    new URLSearchParams($location.split('?')[1] || '').get('action') === 'edit';

  // embaralha um array no lugar (Fisher-Yates) — original: e4
  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // toca a playlist começando por uma música — original: r2v
  function play(songId, allSongs) {
    const queue = [...allSongs];
    if (!queue.length || !queue.includes(songId)) return;
    busy.set(true);
    (async () => {
      try {
        // reordena a fila para começar pela música clicada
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
    if (shuffle) {
      play(all[Math.floor(Math.random() * all.length)], all);
    } else {
      play(all[0], all);
    }
  }

  // salva a edição da playlist (nome / imagem) — original: r6L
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
    if (name) {
      playlist.name = name;
      playlist = playlist;
    }

    await http.put('playlists/' + playlist._id, { name, image_url: imageUrl });
    editing = false;
  }

  // paginação infinita: carrega o próximo lote ao chegar no fim — original: l7E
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
    loadPlaylist(playlist)
      .then((res) => { songs = res.data; })
      .finally(() => busy.set(false));
  });

  onDestroy(() => {
    if (get(currentPlaylist)?._id === playlist._id) currentPlaylist.set();
  });

  // reativo ao store: roda quando SongMenu remove uma música ($currentPlaylist.songs = ...)
  $: if ($currentPlaylist) {
    songs = songs.filter((s) => $currentPlaylist.songs.includes(s._id));
  }
</script>

{#if playlist}
<div class="absolute inset-0 overflow-y-auto {$currentSong ? 'pb-40' : 'pb-20'}" on:scroll={onScroll}>

  <!-- Header -->
  <div class="relative">
    {#if playlist.type === 'LIKES'}
      <div class="w-full h-52 bg-gradient-to-br from-[#4131F4] to-[#C3F0D8] flex items-end p-5">
        <i class="fas fa-heart text-5xl text-white drop-shadow-lg"></i>
      </div>
    {:else}
      <img
        class="w-full h-52 object-cover"
        src={playlist.image_url}
        alt=""
        on:error={imgError}
        on:click={() => (editing = true)}
      />
    {/if}
    <div class="absolute inset-0 bg-gradient-to-b from-black/10 via-black/20 to-[#0f0f0f]"></div>
    <button
      class="absolute top-4 left-4 w-9 h-9 flex items-center justify-center rounded-full bg-black/40 hover:bg-black/60 transition-colors"
      on:click={() => history.back()}
    >
      <i class="fas fa-arrow-left text-sm"></i>
    </button>
  </div>

  <!-- Info + controles -->
  <div class="px-5 pb-2">
    <h1 class="text-2xl font-bold leading-tight">{playlist.name}</h1>
    <p class="text-white/50 text-sm mt-1">{playlist.songs.length} músicas</p>

    {#if playlist.songs.length > 0}
      <div class="mt-5 flex items-center justify-between">
        <div class="flex gap-5">
          <button on:click={() => (loop = !loop)}>
            <i class="fal text-xl {loop ? 'text-spotify animate-[like_500ms]' : 'text-white/40'} fa-repeat-alt"></i>
          </button>
          <button on:click={() => (shuffle = !shuffle)}>
            <i class="fal text-xl {shuffle ? 'text-spotify animate-[like_500ms]' : 'text-white/40'} fa-shuffle"></i>
          </button>
        </div>
        <button
          class="w-14 h-14 rounded-full bg-spotify flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
          style="box-shadow: 0 8px 24px rgba(30,215,96,0.35)"
          on:click={playAll}
        >
          <i class="fas fa-play text-black text-lg ml-1"></i>
        </button>
      </div>
    {:else if playlist.type !== 'LIKES'}
      <div class="mt-8 text-center">
        <p class="text-white/50 mb-4">Você não adicionou nenhuma música ainda</p>
        <a href="#/search" class="bg-white/10 rounded-full py-2 px-5 text-sm">Adicionar músicas</a>
      </div>
    {:else}
      <div class="mt-8 text-center">
        <p class="text-white/50 mb-4">Você não curtiu nenhuma música ainda</p>
        <a href="#/search" class="bg-white/10 rounded-full py-2 px-5 text-sm">Buscar músicas</a>
      </div>
    {/if}
  </div>

  <!-- Lista de músicas -->
  <ul class="px-3 mt-2 space-y-1">
    {#each songs as song (song._id)}
      <SongRow {song} on:click={() => play(song._id, playlist.songs)} />
    {/each}
  </ul>
</div>

{#if editing}
  <div
    class="absolute inset-0 bg-black/60 backdrop-blur-sm z-10 flex items-center justify-center"
    transition:fly={{ y: 0, duration: 150 }}
  >
    <div
      class="bg-[#282828] rounded-2xl p-6 w-72 flex flex-col gap-5 shadow-2xl"
      transition:scale={{ duration: 250, start: 0.92 }}
    >
      <div class="flex items-center gap-4">
        <img class="w-16 h-16 rounded-xl object-cover" src={playlist.image_url} alt="" on:error={imgError} />
        <div>
          <h1 class="font-bold text-base">Editar playlist</h1>
          <p class="text-white/50 text-xs mt-0.5">Altere nome ou capa</p>
        </div>
      </div>

      <form class="flex flex-col gap-3" on:submit={save}>
        <input
          name="image_url"
          value={playlist.image_url}
          placeholder="URL da capa"
          class="bg-white/[0.08] border border-white/[0.1] rounded-xl px-4 py-2.5 w-full text-sm placeholder:text-white/30 focus:border-spotify transition-colors"
        />
        <input
          name="name"
          value={playlist.name}
          placeholder="Nome da playlist"
          class="bg-white/[0.08] border border-white/[0.1] rounded-xl px-4 py-2.5 w-full text-sm placeholder:text-white/30 focus:border-spotify transition-colors"
        />
        <div class="flex gap-3 mt-1">
          <button
            type="button"
            class="flex-1 py-2.5 rounded-xl border border-white/[0.12] text-white/60 hover:bg-white/[0.06] transition-colors text-sm font-medium"
            on:click={() => (editing = false)}
          >Cancelar</button>
          <button
            class="flex-1 py-2.5 rounded-xl bg-spotify text-black font-bold text-sm hover:brightness-110 transition-all"
          >Salvar</button>
        </div>
      </form>
    </div>
  </div>
{/if}
{/if}
