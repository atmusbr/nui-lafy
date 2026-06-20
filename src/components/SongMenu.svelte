<script>
  // NOTA: o bruto (gx_N7r) NÃO é um "item de playlist", e sim o MENU/MODAL DE
  // OPÇÕES de uma música: curtir, adicionar à playlist e (quando aplicável)
  // remover da playlist atual. Mantém-se o nome de arquivo da tabela, mas o
  // papel segue o bruto.
  import { fly } from 'svelte/transition';
  import { contextMenu, currentPlaylist, playlistTick, likes, playlists } from '../lib/stores.js';
  import { http, toggleLike } from '../lib/api.js';

  // música alvo do menu vem do store global (SongRow faz contextMenu.set(song))
  $: song = $contextMenu;

  // submenu "Adicionar à Playlist" aberto?
  let addOpen = false;

  $: isLiked = ($likes || []).includes(song?._id);

  // fecha o menu
  const close = () => { addOpen = false; contextMenu.set(); };

  const openAdd = () => (addOpen = true);
  const closeAdd = () => (addOpen = false);

  // curtir / descurtir
  const like = () => toggleLike(song);

  // adiciona a música a uma playlist (pula se já estiver lá)
  async function addToPlaylist(playlist) {
    if (playlist.songs.includes(song._id)) return;
    await http.post('playlists/' + playlist._id + '/' + song._id);
    playlist.songs.push(song._id);
    playlistTick.set();
    close();
  }

  // remove a música da playlist atual (ou descurte, se for a lista de curtidas)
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
  class="absolute inset-0 bg-black z-10 pt-32 flex flex-col items-center"
  transition:fly={{ y: 300, duration: 500 }}
>
  <img class="w-24 h-24 mb-2" src={song.image_url} alt={song.name} />
  <h1 class="text-xl text-center font-medium">{song.name}</h1>
  <h3 class="text-xs opacity-50">{song.author}</h3>

  <button class="absolute top-5 right-5 opacity-50" on:click={close}>
    <i class="fas fa-times" />
  </button>

  <ul class="flex flex-col w-full space-y-3 mt-5 px-10">
    <li on:click={like}>
      <i
        class="{isLiked ? 'fas text-spotify' : 'far opacity-50'} fa-heart animate-[like_500ms] mr-4"
      />
      {isLiked ? 'Curtida' : 'Curtir'}
    </li>

    <li on:click={openAdd}>
      <i class="far fa-music mr-4 opacity-50" />
      Adicionar à Playlist
    </li>

    {#if $currentPlaylist && $currentPlaylist.songs.includes(song._id)}
      <li on:click={removeFromPlaylist}>
        <i class="far fa-minus-circle mr-4 opacity-50" />
        Remover desta Playlist
      </li>
    {/if}
  </ul>
</div>

{#if addOpen}
  <div
    class="absolute inset-0 bg-black z-20 pt-12 flex flex-col items-center"
    transition:fly={{ y: 300, duration: 500 }}
  >
    <div class="absolute top-5 inset-x-5 flex">
      <button class="opacity-50" on:click={closeAdd}>
        <i class="fas fa-arrow-left" />
      </button>
      <h1 class="absolute inset-x-20 font-bold text-center">Adicionar à Playlist</h1>
    </div>

    <ul class="flex flex-col w-full space-y-3 mt-5 px-10 overflow-y-auto">
      {#each $playlists as playlist}
        <li class="flex items-center space-x-3" on:click={() => addToPlaylist(playlist)}>
          <img
            class="w-12"
            src={playlist.image_url ?? 'https://picsum.photos/200'}
            alt={playlist.name}
          />
          <div>
            <h1>{playlist.name}</h1>
            <h3 class="opacity-50 text-xs">Playlist • {playlist.songs.length} músicas</h3>
          </div>
        </li>
      {/each}
    </ul>
  </div>
{/if}
{/if}
