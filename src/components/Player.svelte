<script>
  import { get } from 'svelte/store';
  import { onMount, onDestroy } from 'svelte';
  import { currentSong, volume, likes, errorMessage, showNowPlaying } from '../lib/stores.js';
  import Marquee from './Marquee.svelte';
  import { imgError } from '../lib/placeholder.js';
  import { toggleLike, skipNext } from '../lib/api.js';
  import { nui } from '../lib/nui.js';
  import { gameTimer, getCurrentDuration } from '../lib/audio.js';

  let progress = 0;
  let ticker;

  function tick() {
    const duration = getCurrentDuration();
    const song = get(currentSong);
    if (!duration || !song) { progress = 0; return; }
    const ms = song.paused_at
      ? song.paused_at - song.played_at
      : gameTimer() - song.played_at;
    progress = Math.min(Math.max(ms / 1000 / duration, 0), 1);
  }

  onMount(() => { tick(); ticker = setInterval(tick, 500); });
  onDestroy(() => clearInterval(ticker));

  $: isLiked = $likes.includes($currentSong?._id);

  $: volRatio = (Number($volume) - 1) / 99;
  $: volStyle =
    'background-image: -webkit-gradient(linear, 0% 0%, 100% 0%, color-stop(' +
    volRatio + ', #1ed760), color-stop(' + volRatio + ', rgba(255,255,255,0.1)));';

  function onVolumeChange(e) {
    nui('server', 'setVolume', Number(e.currentTarget.value) / 100);
  }

  async function togglePlay() {
    const song = get(currentSong);
    if (!song) return;
    if (song.paused_at) {
      const playedAt = gameTimer() - (song.paused_at - song.played_at);
      currentSong.update(s => ({ ...s, paused_at: undefined, played_at: playedAt }));
      if (!(await nui('server', 'resume'))) {
        const vehicle = await nui('getVehicle');
        const res = await nui('server', 'play', vehicle, song.url, get(volume) / 100, playedAt);
        if (res.error) { currentSong.set(); errorMessage.set(res.error); }
        else { currentSong.update(s => ({ ...s, mode: res.mode })); }
      }
    } else if (song.mode === 'dj') {
      await nui('server', 'stop');
      currentSong.set(null);
    } else {
      const paused = await nui('isInHand');
      currentSong.update(s => ({ ...s, paused_at: gameTimer() }));
      await nui('server', paused ? 'stop' : 'pause');
    }
  }
</script>

{#if $currentSong}
  <div class="absolute inset-x-0 bottom-[4.5rem] overflow-hidden">

    <!-- fundo ambiente -->
    <div
      class="absolute inset-0 bg-cover bg-center"
      style="background-image: url({$currentSong.image_url}); filter: blur(28px); transform: scale(1.6); opacity: 0.18;"
    ></div>
    <div class="absolute inset-0 bg-[#0c0c0c]/85"></div>

    <!-- barra de progresso no topo -->
    <div class="relative h-[2px] bg-white/[0.08]">
      <div
        class="h-full bg-spotify"
        style="width: {progress * 100}%; transition: width 500ms linear;"
      ></div>
    </div>

    <!-- conteúdo principal -->
    <div class="relative group flex flex-col px-4 pt-3 pb-2">

      <!-- linha principal -->
      <div class="flex items-center gap-3">
        <!-- capa -->
        <button class="flex-shrink-0" on:click={() => showNowPlaying.set(true)}>
          <img
            class="w-11 h-11 rounded-lg object-cover shadow-lg"
            src={$currentSong.image_url}
            alt=""
            on:error={imgError}
          />
        </button>

        <!-- info -->
        <button class="flex-1 min-w-0 text-left" on:click={() => showNowPlaying.set(true)}>
          <Marquee text={$currentSong.name} class="text-sm font-semibold leading-tight" />
          <p class="text-xs text-white/40 truncate mt-0.5">{$currentSong.author}</p>
        </button>

        <!-- controles -->
        <div class="flex items-center gap-0.5 flex-shrink-0">
          <button
            class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            on:click={() => toggleLike($currentSong._id)}
          >
            <i class="text-sm {isLiked ? 'fas text-spotify' : 'far text-white/40'} fa-heart"></i>
          </button>
          <button
            class="w-10 h-10 flex items-center justify-center hover:opacity-80 transition-opacity"
            on:click={togglePlay}
          >
            <i class="fas text-xl {$currentSong.paused_at ? 'fa-play ml-0.5' : 'fa-pause'}"></i>
          </button>
          <button
            class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            on:click={skipNext}
          >
            <i class="fas fa-forward-step text-sm text-white/55"></i>
          </button>
        </div>
      </div>

      <!-- volume no hover -->
      <div class="max-h-0 overflow-hidden group-hover:max-h-8 transition-[max-height] duration-300 ease-in-out">
        <div class="flex items-center gap-2 pt-2 pb-1">
          <i class="fal fa-volume-low text-white/30 text-xs flex-shrink-0"></i>
          <input type="range" min="1" max="100" class="vol-player flex-1" style={volStyle} bind:value={$volume} on:change={onVolumeChange} />
          <i class="fal fa-volume-high text-white/30 text-xs flex-shrink-0"></i>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .vol-player {
    -webkit-appearance: none;
    height: 3px;
    border-radius: 9999px;
    outline: none;
    cursor: pointer;
  }
  .vol-player::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: #1ed760;
    cursor: pointer;
  }
</style>
