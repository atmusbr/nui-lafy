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
  import { imgError } from '../lib/placeholder.js';
  import Avatar from '../components/Avatar.svelte';

  export let params = {};

  const hour = new Date().getHours();
  let greeting = 'Bom dia';
  if (hour >= 12 && hour <= 18) greeting = 'Boa tarde';
  else if (hour < 5 || hour > 18) greeting = 'Boa noite';

  async function buildRecent(history) {
    const songIds = history.filter(h => h.type === 'SONG').map(h => h.id);
    const songs = await getSongs(songIds);

    return history
      .map(item => {
        if (item.type === 'PLAYLIST') {
          item.embed =
            $playlists.find(p => p._id == item.id) ??
            { _id: 'liked', name: 'Músicas Curtidas', songs: $likes };
        } else {
          item.embed = songs.data.find(s => s._id == item.id);
          if (item.embed) {
            item.embed.name = item.embed.name.replace(/\([^)]*\)/, '').trim();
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

  function toggleMute() { isMuted.set(!$isMuted); }

  function play(item) {
    const ids = item.type === 'PLAYLIST' ? item.embed.songs.slice() : [item.id];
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
    return $currentSong?._id == item.id || $seekReset?._id == item.id;
  }
</script>

<div
  class="h-full overflow-y-auto flex flex-col {$currentSong ? 'pb-40' : 'pb-24'}"
  style="background-image: linear-gradient(180deg, rgba(67,56,202,0.65) 0%, rgba(15,15,15,0) 40%)"
>
  {#if $playerPos.interior === 'blocked'}
    <p class="bg-red-600/40 text-red-300 mx-4 mt-4 p-3 rounded-xl text-sm">
      Na área em que você se encontra, não é possível tocar músicas.
    </p>
  {/if}

  <!-- Greeting -->
  <div class="flex items-center justify-between px-5 pt-10 pb-5">
    <h1 class="text-2xl font-bold tracking-tight">{greeting}</h1>
    <button
      class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
      on:click={toggleMute}
    >
      <i class="fal text-lg {$isMuted ? 'fa-volume-slash text-white/40' : 'fa-volume'}"></i>
    </button>
  </div>

  <!-- Quick access -->
  <div class="px-4">
    <ul class="grid grid-cols-2 gap-2">
      <a href="/playlists/liked" use:link class="contents">
        <li class="flex items-center gap-0 bg-white/[0.1] rounded-xl overflow-hidden h-[3.25rem] hover:bg-white/[0.16] transition-colors cursor-pointer">
          <Avatar class="flex-shrink-0 h-full" />
          <span class="font-semibold text-sm truncate px-3">Curtidas</span>
        </li>
      </a>

      {#each $playlists.slice(0, 5) as playlist (playlist._id)}
        <a href="/playlists/{playlist._id}" use:link class="contents">
          <li class="flex items-center bg-white/[0.1] rounded-xl overflow-hidden h-[3.25rem] hover:bg-white/[0.16] transition-colors cursor-pointer">
            <img
              src={playlist.image_url}
              alt=""
              class="w-[3.25rem] h-[3.25rem] flex-shrink-0 object-cover"
              on:error={imgError}
            />
            <span class="font-semibold text-sm truncate px-3">{playlist.name}</span>
          </li>
        </a>
      {/each}
    </ul>
  </div>

  <!-- Recently played -->
  <div class="mt-7 px-5 flex-1 flex flex-col">
    <h2 class="text-xs font-bold text-white/50 uppercase tracking-widest mb-3">
      Tocadas recentemente
    </h2>

    {#await recent then items}
      {#if items.length}
        <ul class="space-y-0.5">
          {#each items as item (item.id)}
            <li
              class="flex items-center gap-3 rounded-xl hover:bg-white/[0.07] active:bg-white/[0.1] cursor-pointer transition-colors px-2 py-2"
              on:click={() => play(item)}
            >
              {#if item.embed._id === 'liked'}
                <Avatar class="w-14 h-14 flex-shrink-0 rounded-lg" />
              {:else}
                <img
                  src={item.embed.image_url}
                  alt=""
                  class="w-14 h-14 flex-shrink-0 rounded-lg object-cover"
                  on:error={imgError}
                />
              {/if}
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium truncate {isActive(item) ? 'text-spotify' : ''}">
                  {item.embed.name}
                </p>
                <p class="text-xs text-white/40 mt-0.5">
                  {item.type === 'PLAYLIST' ? 'Playlist' : 'Música'}
                </p>
              </div>
              {#if isActive(item)}
                <i class="fas fa-volume-up text-spotify text-xs mr-1 flex-shrink-0 animate-pulse"></i>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <div class="flex-1 flex flex-col items-center justify-center text-center pb-8">
          <i class="fal fa-history text-5xl text-white/[0.12] mb-3"></i>
          <p class="text-white/30 text-sm">Nada por aqui ainda</p>
          <p class="text-white/20 text-xs mt-1">Toque alguma música para aparecer aqui</p>
        </div>
      {/if}
    {/await}
  </div>
</div>
