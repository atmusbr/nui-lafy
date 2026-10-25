<script>
  import { get } from 'svelte/store';
  import { onMount, onDestroy } from 'svelte';
  import { currentSong, volume, likes, showNowPlaying } from '../lib/stores.js';
  import Marquee from './Marquee.svelte';
  import { imgError } from '../lib/placeholder.js';
  import { toggleLike, skipNext, playbackBusy } from '../lib/api.js';
  import { togglePlayback, setPlaybackVolume, modeLabel } from '../lib/playback.js';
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
    setPlaybackVolume(Number(e.currentTarget.value));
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
    <div class="relative flex flex-col px-4 pt-3 pb-2">

      <!-- linha principal -->
      <div class="flex items-center gap-3">
        <!-- capa -->
        <button class="flex-shrink-0" title="Abrir player" aria-label="Abrir player" on:click={() => showNowPlaying.set(true)}>
          <img
            class="w-11 h-11 rounded-lg object-cover shadow-lg"
            src={$currentSong.image_url}
            alt=""
            on:error={imgError}
          />
        </button>

        <!-- info -->
        <button class="flex-1 min-w-0 text-left" title="Abrir player" on:click={() => showNowPlaying.set(true)}>
          <Marquee text={$currentSong.name} class="text-sm font-semibold leading-tight" />
          <p class="text-xs text-white/60 truncate mt-0.5">{$currentSong.author}</p>
        </button>

        <!-- controles -->
        <div class="flex items-center gap-0.5 flex-shrink-0">
          <button
            class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            title={isLiked ? 'Remover das curtidas' : 'Curtir música'}
            aria-label={isLiked ? 'Remover das curtidas' : 'Curtir música'}
            aria-pressed={isLiked}
            on:click={() => toggleLike($currentSong._id)}
          >
            <i class="text-sm {isLiked ? 'fas text-spotify' : 'far text-white/40'} fa-heart"></i>
          </button>
          <button
            class="w-10 h-10 flex items-center justify-center hover:opacity-80 transition-opacity"
            title={$currentSong.paused_at != null ? 'Reproduzir' : $currentSong.mode === 'dj' ? 'Parar' : 'Pausar'}
            aria-label={$currentSong.paused_at != null ? 'Reproduzir' : $currentSong.mode === 'dj' ? 'Parar' : 'Pausar'}
            disabled={$playbackBusy}
            on:click={togglePlayback}
          >
            <i class="fas text-xl {$currentSong.paused_at ? 'fa-play ml-0.5' : 'fa-pause'}"></i>
          </button>
          <button
            class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
            title="Próxima música"
            aria-label="Próxima música"
            disabled={$playbackBusy}
            on:click={skipNext}
          >
            <i class="fas fa-forward-step text-sm text-white/55"></i>
          </button>
        </div>
      </div>

      <div class="flex items-center gap-3 pt-3 pb-1">
        <span class="text-[11px] font-medium text-white/60 whitespace-nowrap">{modeLabel($currentSong.mode)}</span>
        <input aria-label="Volume" title="Volume" type="range" min="1" max="100" class="vol-player flex-1 min-w-0" style={volStyle} value={$volume} disabled={$playbackBusy} on:change={onVolumeChange} />
        <span class="text-[11px] text-white/60 tabular-nums w-8 text-right">{$volume}%</span>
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
