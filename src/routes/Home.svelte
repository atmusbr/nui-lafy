<script>
  import { link } from 'svelte-spa-router';
  import {
    lastPlayed,
    likes,
    playlists,
    settings,
    isMuted,
    currentSong,
    seekReset,
    playerPos,
    busy,
  } from '../lib/stores.js';
  import { getSongs, pushHistory, playQueue } from '../lib/api.js';
  import Avatar from '../components/Avatar.svelte';

  // svelte-spa-router injeta `params` em todo componente de rota
  export let params = {};

  // Saudação dinâmica pela hora atual.
  const hour = new Date().getHours();
  let greeting = 'Bom dia';
  if (hour >= 12 && hour <= 18) greeting = 'Boa tarde';
  else if (hour < 5 || hour > 18) greeting = 'Boa noite';

  // Resolve o histórico ($lastPlayed) em itens "tocados recentemente",
  // anexando a playlist/música correspondente em `embed`.
  async function buildRecent(history) {
    const songIds = history
      .filter(h => h.type === 'SONG')
      .map(h => h.id);
    const songs = await getSongs(songIds);

    return history
      .map(item => {
        if (item.type === 'PLAYLIST') {
          item.embed =
            $playlists.find(p => p._id == item.id) ?? {
              _id: 'liked',
              name: 'Músicas Curtidas',
              songs: $likes,
            };
        } else {
          item.embed = songs.data.find(s => s._id == item.id);
          if (item.embed) {
            item.embed.name = item.embed.name
              .replace(/\([^)]*\)/, "")
              .trim();
            if ($settings.paranoia) item.embed.image_url = '';
          }
        }
        return item;
      })
      .filter(item => item.embed);
  }

  $: recent = buildRecent(
    Array.isArray($lastPlayed) ? JSON.parse(JSON.stringify($lastPlayed)) : []
  );

  function toggleMute() {
    isMuted.set(!$isMuted);
  }

  function play(item) {
    const ids =
      item.type === 'PLAYLIST' ? item.embed.songs.slice() : [item.id];
    (async () => {
      while ($busy) await new Promise(r => setTimeout(r, 50));
      busy.set(true);
      try {
        await pushHistory(item.type, item.id);
        await playQueue(ids);
        seekReset.set(item.type === 'PLAYLIST' ? item.embed : null);
      } finally {
        busy.set(false);
      }
    })();
  }

  function isActive(item) {
    return (
      $currentSong?._id == item.id || $seekReset?._id == item.id
    );
  }
</script>

<div
  class="p-5 pt-6 h-full overflow-y-auto pb-24"
  style="background-image: linear-gradient(170deg, rgba(67, 56, 202, 0.8), #0f0f0f 20%)"
>
  {#if $playerPos.interior === 'blocked'}
    <p class="bg-red-600/50 text-red-300 p-4 rounded-xl mb-5">
      Na área em que você se encontra, não é possível tocar ou escutar músicas.
    </p>
  {/if}

  <div class="flex justify-between">
    <h1 class="text-2xl font-bold">{greeting}</h1>
    <button on:click={toggleMute}>
      <i class="fal w-6 {$isMuted ? 'fa-volume-slash' : 'fa-volume'}"></i>
    </button>
  </div>

  <div class="mt-5">
    <ul class="grid gap-3 grid-cols-2 text-sm">
      <a href="/playlists/liked" use:link>
        <li class="flex items-center space-x-3">
          <Avatar class="rounded" />
          <h1>Músicas Curtidas</h1>
        </li>
      </a>

      {#each $playlists.slice(0, 5) as playlist (playlist._id)}
        <a href="/playlists/{playlist._id}" use:link>
          <li class="flex items-center space-x-3">
            <img
              src="https://picsum.photos/200?v={playlist._id}"
              alt=""
              class="w-12 h-12 rounded flex-shrink-0"
            />
            <h1 class="overflow-ellipsis overflow-hidden">{playlist.name}</h1>
          </li>
        </a>
      {/each}
    </ul>
  </div>

  <div class="mt-5">
    <h1 class="text-2xl font-bold mb-5">Tocadas recentemente</h1>
    {#await recent then items}
      {#if items.length}
        <ul class="grid gap-3 grid-cols-2 text-sm">
          {#each items as item (item.id)}
            <li
              class="flex items-center space-x-3"
              on:click={() => play(item)}
            >
              {#if item.embed._id === 'liked'}
                <Avatar class="rounded flex-shrink-0" />
              {:else}
                <img
                  src={item.embed.image_url}
                  alt=""
                  class="w-12 h-12 rounded flex-shrink-0"
                />
              {/if}
              <h1
                class="overflow-ellipsis overflow-hidden {isActive(item)
                  ? 'text-spotify'
                  : ''}"
              >
                {item.embed.name}
              </h1>
            </li>
          {/each}
        </ul>
      {:else}
        <div class="text-center">
          <i class="fal fa-history text-8xl opacity-25"></i>
        </div>
      {/if}
    {/await}
  </div>
</div>
