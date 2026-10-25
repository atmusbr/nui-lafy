<script>
  import { link } from 'svelte-spa-router';
  import {
    lastPlayed, likes, playlists, settings,
    isMuted, currentSong, playerPos, busy, seekReset, errorMessage,
  } from '../lib/stores.js';
  import { fetchSongs, pushHistory, playQueue } from '../lib/api.js';
  import { imgError } from '../lib/placeholder.js';
  import Avatar from '../components/Avatar.svelte';
  import Marquee from '../components/Marquee.svelte';

  export let params = {};

  const hour = new Date().getHours();
  let greeting, gradientFrom;
  if (hour < 12) {
    greeting = 'Bom dia';
    gradientFrom = 'rgba(234,88,12,0.55)'; // laranja manhã
  } else if (hour < 18) {
    greeting = 'Boa tarde';
    gradientFrom = 'rgba(79,70,229,0.60)'; // índigo tarde
  } else {
    greeting = 'Boa noite';
    gradientFrom = 'rgba(30,58,138,0.65)'; // azul noite
  }

  let _buildSeq = 0;
  async function buildRecent(history, playlistList, likedSongs, config) {
    const seq = ++_buildSeq;
    const songIds = history.filter(h => h.type === 'SONG').map(h => h.id);
    const songList = await fetchSongs(songIds);
    if (seq !== _buildSeq) return null; // descarta resultado obsoleto
    return history
      .map(item => {
        if (item.type === 'PLAYLIST') {
          item.embed = item.id === 'liked'
            ? { _id: 'liked', name: 'Músicas Curtidas', songs: likedSongs }
            : playlistList.find(p => p._id == item.id);
        } else {
          const raw = songList.find(s => s._id == item.id);
          if (raw) {
            item.embed = {
              ...raw,
              name: raw.name.replace(/\([^)]*\)/, '').trim(),
              image_url: config.paranoia ? '' : raw.image_url,
            };
          }
        }
        return item;
      })
      .filter(item => item.embed);
  }

  $: recent = buildRecent(
    Array.isArray($lastPlayed) ? $lastPlayed.map(item => ({ ...item })) : [],
    $playlists, $likes, $settings
  );

  function toggleMute() { isMuted.set(!$isMuted); }

  let pendingId = null;

  async function play(item) {
    if ($busy || pendingId !== null) return;
    const ids = item.type === 'PLAYLIST' ? item.embed.songs.slice() : [item.id];
    pendingId = String(item.id);
      busy.set(true);
      try {
        await pushHistory(item.type, item.id);
        if (await playQueue(ids)) seekReset.set(item.type === 'PLAYLIST' ? item.embed : null);
      } catch {
        errorMessage.set('Não foi possível reproduzir este item. Tente novamente.');
      } finally {
        busy.set(false);
        pendingId = null;
      }
  }

  function isActive(item) {
    if (item.type === 'PLAYLIST') {
      if (!$currentSong) return false;
      return Array.isArray(item.embed?.songs) && item.embed.songs.some(id => String(id) === String($currentSong._id));
    }
    const activeId = pendingId ?? ($currentSong ? String($currentSong._id) : null);
    return activeId !== null && activeId === String(item.id);
  }
</script>

<div
  class="h-full overflow-y-auto flex flex-col {$currentSong ? 'pb-40' : 'pb-24'}"
  style="background-image: linear-gradient(180deg, {gradientFrom} 0%, rgba(10,10,10,0) 38%)"
>
  <!-- header -->
  <div class="flex items-center justify-between px-5 pt-10 pb-5">
    <div>
      <h1 class="text-2xl font-bold">{greeting}</h1>
      {#if $playerPos.interior === 'blocked'}
        <p class="flex items-center gap-1.5 text-xs text-red-400/80 mt-1">
          <i class="fas fa-ban text-[10px]"></i>
          Área bloqueada para reprodução
        </p>
      {/if}
    </div>
    <button
      class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
      title={$isMuted ? 'Ativar som' : 'Silenciar som'}
      aria-label={$isMuted ? 'Ativar som' : 'Silenciar som'}
      on:click={toggleMute}
    >
      <i class="fal text-xl {$isMuted ? 'fa-volume-slash text-white/40' : 'fa-volume'}"></i>
    </button>
  </div>

  <!-- acesso rápido -->
  <div class="px-5">
    <ul class="grid grid-cols-2 gap-2">
      <a href="/playlists/liked" use:link class="contents">
        <li class="flex items-center bg-white/[0.12] rounded-lg overflow-hidden h-[3.25rem] hover:bg-white/[0.18] transition-colors cursor-pointer">
          <Avatar class="w-[3.25rem] h-[3.25rem] flex-shrink-0 rounded-none" />
          <span class="text-sm font-semibold truncate px-3">Curtidas</span>
        </li>
      </a>
      {#each $playlists.slice(0, 5) as pl (pl._id)}
        <a href="/playlists/{pl._id}" use:link class="contents">
          <li class="flex items-center bg-white/[0.12] rounded-lg overflow-hidden h-[3.25rem] hover:bg-white/[0.18] transition-colors cursor-pointer">
            <img src={pl.image_url} alt="" class="w-[3.25rem] h-[3.25rem] flex-shrink-0 object-cover" on:error={imgError} />
            <span class="text-sm font-semibold truncate px-3">{pl.name}</span>
          </li>
        </a>
      {/each}
    </ul>
  </div>

  <!-- tocadas recentemente: grid de cards -->
  {#await recent}
    <p class="px-5 mt-8 text-sm text-white/60" role="status">Carregando seu histórico...</p>
  {:then items}
    {#if items && items.length}
      <div class="mt-8 px-5">
        <p class="text-xs font-bold text-white/60 uppercase tracking-widest mb-4">Tocadas recentemente</p>
        <div class="grid grid-cols-3 gap-3">
          {#each items as item (`${item.type}:${item.id}`)}
            <button class="text-left group disabled:opacity-60" title={`Tocar ${item.embed.name}`} disabled={$busy || pendingId !== null} on:click={() => play(item)}>
              <div class="relative mb-2 rounded-xl overflow-hidden">
                {#if item.embed._id === 'liked'}
                  <Avatar class="w-full h-24 rounded-none" />
                {:else}
                  <img
                    src={item.embed.image_url}
                    alt=""
                    class="w-full h-24 object-cover"
                    on:error={imgError}
                  />
                {/if}
                <!-- overlay -->
                <div class="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                  <div class="w-10 h-10 rounded-full bg-spotify flex items-center justify-center shadow-xl opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all">
                    <i class="fas fa-play text-black text-sm ml-0.5"></i>
                  </div>
                </div>
                {#if isActive(item)}
                  <div class="absolute inset-0 flex items-center justify-center bg-black/30">
                    <i class="fas fa-volume-up text-white text-lg animate-pulse drop-shadow"></i>
                  </div>
                {/if}
              </div>
              <Marquee text={item.embed.name} class="text-xs font-semibold {isActive(item) ? 'text-spotify' : ''}" />
              <p class="text-xs text-white/60 mt-0.5">{item.type === 'PLAYLIST' ? 'Playlist' : 'Música'}</p>
            </button>
          {/each}
        </div>
      </div>

    {:else}
      <div class="flex-1 flex flex-col items-center justify-center text-center {$currentSong ? 'pb-[10.5rem]' : 'pb-[4.5rem]'}">
        <i class="fal fa-music text-5xl text-white/[0.08] mb-3"></i>
        <p class="text-white/75 text-sm">Sua próxima música está por aqui</p>
        <p class="text-white/55 text-xs mt-1 px-5">Busque um artista para começar seu histórico.</p>
        <a href="#/search" class="mt-4 rounded-full bg-spotify px-5 py-2.5 text-sm font-bold text-black">Buscar músicas</a>
      </div>
    {/if}
  {:catch}
    <div class="px-5 mt-8 text-sm text-white/60">
      <p>Não foi possível carregar seu histórico.</p>
      <button class="mt-3 text-spotify underline underline-offset-4" on:click={() => recent = buildRecent($lastPlayed.map(item => ({ ...item })), $playlists, $likes, $settings)}>Tentar novamente</button>
    </div>
  {/await}

</div>
