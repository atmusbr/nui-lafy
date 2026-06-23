<script>
  import { get } from 'svelte/store';
  import { onMount, onDestroy } from 'svelte';
  import { currentSong, volume, likes, errorMessage, showNowPlaying } from '../lib/stores.js';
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

  let volTimer;
  $: volRatio = (Number($volume) - 1) / 99;
  $: volStyle =
    'background-image: -webkit-gradient(linear, 0% 0%, 100% 0%, color-stop(' +
    volRatio + ', #1ed760), color-stop(' + volRatio + ', rgba(255,255,255,0.12)));';

  function onVolumeInput(e) {
    clearTimeout(volTimer);
    const val = Number(e.currentTarget.value);
    volTimer = setTimeout(() => nui('server', 'setVolume', val / 100), 200);
  }
</script>

{#if $currentSong}
  <div class="absolute inset-x-0 bottom-20 overflow-hidden shadow-2xl group">

    <!-- fundo ambiente do álbum -->
    <div
      class="absolute inset-0 bg-cover bg-center opacity-[0.15]"
      style="background-image: url({$currentSong.image_url}); filter: blur(24px); transform: scale(1.5);"
    ></div>
    <div class="absolute inset-0 bg-[#0d0d0d]/90"></div>
    <div class="absolute inset-0 border-t border-white/[0.08] pointer-events-none"></div>

    <!-- conteúdo -->
    <div class="relative px-3 pt-3 pb-3">

      <!-- linha principal: álbum + info + controles -->
      <div class="flex items-center gap-3">
        <button
          class="flex items-center gap-3 flex-1 min-w-0 text-left"
          on:click={() => showNowPlaying.set(true)}
        >
          <img
            class="w-12 h-12 rounded-xl object-cover flex-shrink-0 shadow-lg"
            src={$currentSong.image_url}
            alt=""
            on:error={imgError}
          />
          <div class="flex-1 min-w-0">
            <p class="text-sm font-semibold truncate leading-snug">{$currentSong.name}</p>
            <p class="text-xs text-white/50 truncate mt-0.5">{$currentSong.author}</p>
          </div>
        </button>

        <div class="flex items-center gap-0.5 flex-shrink-0">
          <button
            class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            on:click={() => toggleLike($currentSong._id)}
          >
            <i class="text-sm {isLiked ? 'fas text-spotify animate-[like_500ms]' : 'far text-white/40'} fa-heart"></i>
          </button>
          <button
            class="w-10 h-10 flex items-center justify-center rounded-full bg-white text-black hover:scale-105 active:scale-95 transition-transform"
            on:click={togglePlay}
          >
            <i class="fas text-sm {$currentSong.paused_at ? 'fa-play ml-0.5' : 'fa-pause'}"></i>
          </button>
          <button
            class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            on:click={skipNext}
          >
            <i class="fas fa-forward-step text-sm text-white/60"></i>
          </button>
        </div>
      </div>

      <!-- progresso -->
      <div class="mt-2 h-[3px] rounded-full bg-white/[0.1] overflow-hidden">
        <div
          class="h-full bg-white/70 rounded-full"
          style="width: {progress * 100}%; transition: width 500ms linear;"
        ></div>
      </div>

      <!-- volume — aparece só no hover -->
      <div class="mt-2 flex items-center gap-2 overflow-hidden max-h-0 group-hover:max-h-10 transition-[max-height] duration-300">
        <i class="fas fa-volume-low text-white/30 text-[10px] w-3 text-center"></i>
        <input
          type="range"
          min="1"
          max="100"
          class="vol-bar flex-1"
          style={volStyle}
          bind:value={$volume}
          on:input={onVolumeInput}
        />
        <i class="fas fa-volume-high text-white/30 text-[10px] w-3 text-center"></i>
      </div>
    </div>
  </div>
{/if}

<style>
  .vol-bar {
    -webkit-appearance: none;
    height: 3px;
    border-radius: 9999px;
    outline: none;
    cursor: pointer;
  }
  .vol-bar::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: #1ed760;
    box-shadow: 0 0 6px rgba(30, 215, 96, 0.5);
    cursor: pointer;
  }
</style>
