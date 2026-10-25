<script>
  import { onMount, onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { currentSong, volume, likes, showNowPlaying, accentColor, queueSongs } from '../lib/stores.js';
  import { toggleLike, skipNext, skipPrev, toggleLoop, toggleShuffle, loopMode, shuffleMode, playbackBusy } from '../lib/api.js';
  import { togglePlayback, togglePlaybackMode, seekPlayback, setPlaybackVolume, modeLabel } from '../lib/playback.js';
  import { gameTimer, getCurrentDuration } from '../lib/audio.js';
  import { imgError } from '../lib/placeholder.js';
  import Marquee from '../components/Marquee.svelte';

  let progress = 0;
  let elapsedSec = 0;
  let durationSec = 0;
  let ticker;

  function tick() {
    const duration = getCurrentDuration();
    const song = get(currentSong);
    durationSec = Number.isFinite(duration) && duration > 0 ? duration : 0;
    if (!durationSec || !song) { progress = 0; elapsedSec = 0; return; }
    const ms = song.paused_at != null
      ? song.paused_at - song.played_at
      : gameTimer() - song.played_at;
    elapsedSec = Math.min(durationSec, Math.max(0, ms / 1000));
    progress = Math.min(elapsedSec / durationSec, 1);
  }

  function fmt(s) {
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }

  onMount(() => { tick(); ticker = setInterval(tick, 500); });
  onDestroy(() => clearInterval(ticker));

  $: isLiked = $likes.includes($currentSong?._id);

  $: volRatio = (Number($volume) - 1) / (100 - 1);
  $: volStyle =
    'background-image: -webkit-gradient(linear, 0% 0%, 100% 0%, color-stop(' +
    volRatio + ', #1ed760), color-stop(' + volRatio + ', #303030));';

  function onVolumeChange(e) {
    setPlaybackVolume(Number(e.currentTarget.value));
  }

  // cor dominante do álbum — extraída via canvas para os efeitos reativos
  let accentR = 60, accentG = 60, accentB = 100;
  $: accent = `${accentR}, ${accentG}, ${accentB}`;

  let showQueue = false;
  let colorSequence = 0;
  onDestroy(() => { colorSequence++; });

  function extractColor(url) {
    const sequence = ++colorSequence;
    accentR = 60; accentG = 60; accentB = 100;
    if (!url) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (sequence !== colorSequence) return;
      try {
        const c = document.createElement('canvas');
        c.width = 12; c.height = 12;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 12, 12);
        const px = ctx.getImageData(0, 0, 12, 12).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < px.length; i += 4) {
          const br = (px[i] + px[i+1] + px[i+2]) / 3;
          if (br < 35 || br > 210) continue;
          const mx = Math.max(px[i], px[i+1], px[i+2]);
          const mn = Math.min(px[i], px[i+1], px[i+2]);
          if (mx === 0 || (mx - mn) / mx < 0.18) continue; // descarta cinzas
          r += px[i]; g += px[i+1]; b += px[i+2]; n++;
        }
        if (n > 0) {
          accentR = Math.round(r/n); accentG = Math.round(g/n); accentB = Math.round(b/n);
          accentColor.set({ r: accentR, g: accentG, b: accentB });
        }
      } catch (_) {}
    };
    img.onerror = () => {};
    img.src = url;
  }

  $: extractColor($currentSong?.image_url);

  // seek
  let seeking = false;
  let seekValue = 0;

  $: if (!seeking) seekValue = Math.round(progress * 100);

  $: seekRatio = seekValue / 100;
  $: seekStyle =
    'background-image: -webkit-gradient(linear, 0% 0%, 100% 0%, color-stop(' +
    seekRatio + ', white), color-stop(' + seekRatio + ', rgba(255,255,255,0.2)));';

  $: seekDisplaySec = seeking
    ? (seekValue / 100) * durationSec
    : elapsedSec;

  async function onSeekChange(e) {
    const frac = Number(e.currentTarget.value) / 100;
    await seekPlayback(frac);
    seeking = false;
    tick();
  }
</script>

<div
  class="absolute inset-0 z-30 flex flex-col overflow-hidden"
  transition:fly={{ y: 600, duration: 400, easing: cubicOut }}
>
{#if $currentSong}
  <!-- Blurred art background (filter:blur works in CEF; backdrop-filter doesn't) -->
  <div
    class="absolute inset-0 bg-cover bg-center scale-150"
    style="background-image: url({$currentSong.image_url}); filter: blur(24px);"
  ></div>
  <div class="absolute inset-0 bg-black/55"></div>

  <!-- Blobs de cor reativos ao álbum -->
  <div class="absolute inset-0 pointer-events-none overflow-hidden">
    <div class="color-blob blob-a" style="background: rgb({accent}); transition: background 1.8s ease;"></div>
    <div class="color-blob blob-b" style="background: rgb({accent}); transition: background 1.8s ease;"></div>
  </div>

  <!-- Content -->
  <div class="relative flex flex-col h-full px-5 pt-8 pb-6 overflow-y-auto">

    <!-- top bar -->
    <div class="flex items-center justify-between">
      <button
        class="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
        title="Recolher player" aria-label="Recolher player"
        on:click={() => showNowPlaying.set(false)}
      >
        <i class="fas fa-chevron-down text-lg"></i>
      </button>
      <div class="text-center">
        <p class="text-[10px] uppercase tracking-widest text-white/60">Reproduzindo em</p>
        <p class="text-xs font-semibold mt-1">{modeLabel($currentSong.mode)}</p>
      </div>
      <button
        class="w-9 h-9 flex items-center justify-center rounded-full transition-colors {showQueue ? 'bg-white/15 text-white' : 'text-white/35 hover:bg-white/10 hover:text-white/60'}"
        on:click={() => (showQueue = !showQueue)}
        title="Próximas músicas" aria-label="Próximas músicas" aria-expanded={showQueue}
      >
        <i class="fas fa-list-music text-base"></i>
      </button>
    </div>

    <!-- Album art -->
    <div class="flex-1 flex items-center justify-center py-5 min-h-0">
      {#key $currentSong._id}
      <img
        class="w-56 h-56 rounded-2xl object-cover {$currentSong.paused_at ? '' : 'album-breathe'}"
        src={$currentSong.image_url}
        alt=""
        on:error={imgError}
        style="box-shadow: 0 24px 72px rgba({accent}, 0.55), 0 4px 20px rgba(0,0,0,0.6); transition: box-shadow 1.8s ease;"
      />
      {/key}
    </div>

    <!-- Song info + like + bluetooth -->
    <div class="flex items-center justify-between mb-6">
      <div class="min-w-0 flex-1 mr-4">
        <Marquee text={$currentSong.name} class="text-2xl font-bold leading-tight" />
        <p class="text-white/65 text-sm mt-1 truncate">{$currentSong.author}</p>
      </div>
      <div class="flex items-center gap-1 flex-shrink-0">
        <button
          class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
          title={$currentSong.mode === 'dj' ? 'Mesa DJ' : 'Alternar caixa de som e Bluetooth'}
          aria-label="Alternar modo de reprodução"
          disabled={$playbackBusy || $currentSong.mode === 'dj'}
          on:click={togglePlaybackMode}
        >
          <i class="far text-xl {$currentSong.mode === 'bluetooth' ? 'text-spotify' : 'text-white/40'} fa-bluetooth"></i>
        </button>
        <button
          class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
          on:click={() => toggleLike($currentSong._id)}
          title={isLiked ? 'Remover das curtidas' : 'Curtir música'}
          aria-label={isLiked ? 'Remover das curtidas' : 'Curtir música'}
          aria-pressed={isLiked}
        >
          <i class="text-xl {isLiked ? 'fas text-spotify animate-[like_500ms]' : 'far text-white/40'} fa-heart"></i>
        </button>
      </div>
    </div>

    <!-- Progress bar (seek) -->
    <div class="mb-5">
      <input
        type="range"
        aria-label="Posição da música"
        disabled={$playbackBusy || !durationSec}
        min="0"
        max="100"
        class="seek-bar w-full"
        style={seekStyle}
        bind:value={seekValue}
        on:mousedown={() => (seeking = true)}
        on:touchstart={() => (seeking = true)}
        on:change={onSeekChange}
      />
      <div class="flex justify-between mt-1.5 text-xs text-white/65 tabular-nums">
        <span>{fmt(seekDisplaySec)}</span>
        <span>{fmt(durationSec)}</span>
      </div>
    </div>

    <!-- Controls: shuffle · prev · play · next · loop -->
    <div class="flex items-center justify-between mb-6 px-2">
      <button
        class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors relative"
        on:click={toggleShuffle}
        title="Reprodução aleatória" aria-label="Reprodução aleatória" aria-pressed={$shuffleMode}
      >
        <i class="fas fa-shuffle text-lg {$shuffleMode ? 'text-spotify' : 'text-white/50'}"></i>
        {#if $shuffleMode}<span class="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-spotify"></span>{/if}
      </button>

      <button
        class="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
        on:click={skipPrev}
        title="Música anterior" aria-label="Música anterior" disabled={$playbackBusy}
      >
        <i class="fas fa-backward-step text-2xl text-white/80"></i>
      </button>

      <button
        class="w-16 h-16 flex items-center justify-center rounded-full bg-white text-black hover:scale-105 active:scale-95 transition-transform shadow-lg"
        on:click={togglePlayback}
        title={$currentSong.paused_at != null ? 'Reproduzir' : $currentSong.mode === 'dj' ? 'Parar' : 'Pausar'}
        aria-label={$currentSong.paused_at != null ? 'Reproduzir' : $currentSong.mode === 'dj' ? 'Parar' : 'Pausar'}
        disabled={$playbackBusy}
      >
        <i class="fas text-xl {$currentSong.paused_at ? 'fa-play ml-1' : 'fa-pause'}"></i>
      </button>

      <button
        class="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
        on:click={skipNext}
        title="Próxima música" aria-label="Próxima música" disabled={$playbackBusy}
      >
        <i class="fas fa-forward-step text-2xl text-white/80"></i>
      </button>

      <button
        class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors relative"
        on:click={toggleLoop}
        title={$loopMode === 'one' ? 'Repetir música' : $loopMode === 'all' ? 'Repetir fila' : 'Repetição desligada'}
        aria-label={$loopMode === 'one' ? 'Repetir música' : $loopMode === 'all' ? 'Repetir fila' : 'Repetição desligada'}
      >
        {#if $loopMode === 'one'}
          <i class="fas fa-repeat-1 text-lg text-spotify"></i>
          <span class="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-spotify"></span>
        {:else if $loopMode === 'all'}
          <i class="fas fa-repeat text-lg text-spotify"></i>
          <span class="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-spotify"></span>
        {:else}
          <i class="fas fa-repeat text-lg text-white/50"></i>
        {/if}
      </button>
    </div>

    <!-- Volume -->
    <div class="flex items-center gap-3">
      <i class="fas fa-volume-low text-white/30 text-sm w-4 text-center"></i>
      <input
        type="range"
        min="1"
        max="100"
        class="vol-bar flex-1"
        style={volStyle}
        value={$volume}
        aria-label="Volume" title="Volume" disabled={$playbackBusy}
        on:change={onVolumeChange}
      />
      <span class="text-xs text-white/65 tabular-nums w-8 text-right">{$volume}%</span>
    </div>
  </div>

  <!-- painel de fila -->
  {#if showQueue}
    <div
      class="absolute inset-0 z-10 flex flex-col"
      style="background: rgba(10,10,10,0.96);"
      transition:fly={{ y: 40, duration: 220, easing: cubicOut }}
    >
      <div class="flex items-center justify-between px-5 pt-10 pb-4">
        <h2 class="font-bold text-base">Próximas músicas</h2>
        <button
          class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
          on:click={() => (showQueue = false)}
          title="Fechar fila" aria-label="Fechar fila"
        >
          <i class="fas fa-times text-white/40 text-sm"></i>
        </button>
      </div>

      {#if $queueSongs.length}
        <ul class="flex-1 overflow-y-auto px-5 pb-8">
          {#each $queueSongs as song, i (song._id)}
            <li class="flex items-center gap-3 py-3 border-b border-white/[0.05] last:border-0">
              <span class="text-xs text-white/25 w-4 text-center flex-shrink-0">{i + 1}</span>
              <img
                class="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                src={song.image_url}
                alt=""
                on:error={imgError}
              />
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium truncate">{song.name}</p>
                <p class="text-xs text-white/40 truncate mt-0.5">{song.author}</p>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <div class="flex-1 flex flex-col items-center justify-center text-center pb-16">
          <i class="fal fa-list-music text-5xl text-white/[0.1] mb-3"></i>
          <p class="text-white/30 text-sm">Fila vazia</p>
        </div>
      {/if}
    </div>
  {/if}
{/if}
</div>

<style>
  /* ── Seek bar ─────────────────────────────────────── */
  .seek-bar {
    -webkit-appearance: none;
    height: 4px;
    border-radius: 9999px;
    outline: none;
    cursor: pointer;
  }
  .seek-bar::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 10px rgba(0, 0, 0, 0.55);
    cursor: pointer;
    transition: transform 130ms ease, box-shadow 130ms ease;
  }
  .seek-bar:hover::-webkit-slider-thumb {
    transform: scale(1.3);
    box-shadow: 0 2px 16px rgba(0, 0, 0, 0.6);
  }
  .seek-bar:active::-webkit-slider-thumb {
    transform: scale(1.15);
  }

  /* ── Volume bar ───────────────────────────────────── */
  .vol-bar {
    -webkit-appearance: none;
    height: 4px;
    border-radius: 9999px;
    outline: none;
    cursor: pointer;
  }
  .vol-bar::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #1ed760;
    box-shadow: 0 0 10px rgba(30, 215, 96, 0.55);
    cursor: pointer;
    transition: transform 130ms ease;
  }
  .vol-bar:hover::-webkit-slider-thumb {
    transform: scale(1.3);
  }

  /* blobs de cor — posicionados e animados independentemente */
  .color-blob {
    position: absolute;
    border-radius: 50%;
    opacity: 0.28;
    filter: blur(72px);
  }
  .blob-a {
    width: 320px; height: 320px;
    top: -100px; left: -80px;
    animation: blob-drift-a 10s ease-in-out infinite;
  }
  .blob-b {
    width: 260px; height: 260px;
    bottom: 40px; right: -90px;
    animation: blob-drift-b 14s ease-in-out infinite;
  }

  @keyframes blob-drift-a {
    0%, 100% { transform: translate(0, 0) scale(1); }
    40%       { transform: translate(50px, 30px) scale(1.18); }
    70%       { transform: translate(-20px, -20px) scale(0.88); }
  }
  @keyframes blob-drift-b {
    0%, 100% { transform: translate(0, 0) scale(1); }
    35%       { transform: translate(-40px, -35px) scale(0.85); }
    65%       { transform: translate(20px, 25px) scale(1.12); }
  }

  /* respiração sutil do álbum durante reprodução */
  .album-breathe {
    animation: breathe 4.5s ease-in-out infinite;
  }
  @keyframes breathe {
    0%, 100% { transform: scale(1); }
    50%       { transform: scale(1.025); }
  }
</style>
