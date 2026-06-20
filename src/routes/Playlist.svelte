<script>
  import { onMount, onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import { location } from 'svelte-spa-router';
  import {
    currentSong,
    currentPlaylist,
    likes,
    playlists,
    busy
  } from '../lib/stores.js';
  import { loadPlaylist, pushHistory, playQueue, http } from '../lib/api.js';
  import Avatar from '../components/Avatar.svelte';
  import SongRow from '../components/SongRow.svelte';

  // params da rota (svelte-spa-router): params.playlist = id ou "liked"
  export let params;

  // músicas já carregadas (resolvidas) — original: ctx[0]
  let songs = [];
  // shuffle / loop dos controles — original: ctx[2] / ctx[3]
  let shuffle = false;
  let loop = false;

  // resolve a playlist a partir do id da rota; "liked" => playlist virtual de curtidas
  function resolvePlaylist(id) {
    if (id === 'liked') {
      return { _id: 'liked', name: 'Músicas Curtidas', type: 'LIKES', songs: $likes };
    }
    return $playlists.find((p) => p._id === id);
  }

  // playlist atual desta tela
  let playlist = resolvePlaylist(params.playlist);
  currentPlaylist.set(playlist);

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

  // botão principal de play: respeita o shuffle — original: F1r
  function playAll() {
    const all = $currentPlaylist.songs;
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
      loadPlaylist($currentPlaylist, songs.length)
        .then((res) => { songs = songs.concat(res.data); })
        .finally(() => busy.set(false));
    }
  }

  onMount(() => {
    busy.set(true);
    loadPlaylist($currentPlaylist)
      .then((res) => { songs = res.data; })
      .finally(() => busy.set(false));
  });

  onDestroy(() => currentPlaylist.set());

  // mantém apenas as músicas que ainda pertencem à playlist
  $: if ($currentPlaylist) {
    const ids = $currentPlaylist.songs;
    songs = songs.filter((s) => ids.includes(s._id));
  }
</script>

<div class="p-5 pt-12">
  {#if $currentPlaylist.type === 'LIKES'}
    <Avatar class="h-32 w-32 text-5xl mx-auto mb-5" />
  {:else}
    <img
      class="w-32 h-32 mx-auto mb-5"
      src={$currentPlaylist.image_url}
      alt=""
      on:click={() => (editing = true)}
    />
  {/if}

  <h1 class="font-bold text-center text-xl">{$currentPlaylist.name}</h1>

  {#if $currentPlaylist.songs.length > 0}
    <div class="my-5 flex justify-end space-x-5">
      <button on:click={() => (loop = !loop)}>
        <i class="fal {loop ? 'text-spotify animate-[like_500ms]' : 'opacity-50'} text-2xl fa-repeat-alt"></i>
      </button>
      <button on:click={() => (shuffle = !shuffle)}>
        <i class="fal {shuffle ? 'text-spotify animate-[like_500ms]' : 'opacity-50'} text-2xl fa-shuffle"></i>
      </button>
      <button class="bg-spotify-dark w-10 h-10 rounded-full" on:click={playAll}>
        <i class="fas fa-play"></i>
      </button>
    </div>
  {:else if $currentPlaylist.type !== 'LIKES'}
    <div class="mt-8 text-center">
      <h1 class="opacity-50 mb-4">Você não adicionou nenhuma música ainda</h1>
      <a href="#/search" class="bg-black/50 rounded-full p-2 px-4">Adicionar músicas</a>
    </div>
  {:else}
    <div class="mt-8 text-center">
      <h1 class="opacity-50 mb-4">Você não curtiu nenhuma música ainda</h1>
      <a href="#/search" class="bg-black/50 rounded-full p-2 px-4">Buscar músicas</a>
    </div>
  {/if}

  <ul
    class="space-y-2 overflow-y-auto h-96 {$currentSong ? 'pb-36' : 'pb-16'} rounded"
    on:scroll={onScroll}
  >
    {#each songs as song (song._id)}
      <SongRow {song} on:click={() => play(song._id, $currentPlaylist.songs)} />
    {/each}
  </ul>
</div>

{#if editing}
  <div
    class="absolute inset-0 bg-gradient-to-b from-neutral-500 to-black z-10 pt-32 flex flex-col items-center"
    transition:fly={{ x: 300, duration: 500 }}
  >
    <h1 class="font-bold">Editar playlist</h1>
    <img class="w-32 h-32 mt-4 rounded" src={$currentPlaylist.image_url} alt="" />
    <form class="w-64 mt-4 flex flex-col items-center" on:submit={save}>
      <input
        name="image_url"
        value={$currentPlaylist.image_url}
        placeholder="URL da Imagem"
        class="border-b-[0.5px] border-black placeholder:text-white/20 w-full py-1 text-2xl bg-transparent text-center"
      />
      <input
        name="name"
        value={$currentPlaylist.name}
        class="border-b-[0.5px] mt-4 border-black w-full py-1 underline text-2xl bg-transparent text-center"
      />
      <div class="flex justify-around w-48 text-xs mt-8">
        <button type="button" class="text-neutral-400" on:click={() => (editing = false)}>CANCELAR</button>
        <button class="text-spotify">SALVAR</button>
      </div>
    </form>
  </div>
{/if}
