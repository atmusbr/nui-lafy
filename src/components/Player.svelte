<script>
  // Player / now-playing (orig: gD_T8E / instance gC).
  // Mostra a música atual, controles de play/pause, modo (bluetooth/dj),
  // curtir e barra de volume.
  import { get } from 'svelte/store';
  import { currentSong, volume, likes, errorMessage } from '../lib/stores.js';
  import { toggleLike } from '../lib/api.js';
  import { nui } from '../lib/nui.js';
  import { gameTimer } from '../lib/audio.js';

  // está curtida? (orig: x6R[1] = $likes.includes(currentSong._id))
  $: isLiked = $likes.includes($currentSong?._id);

  // play / pause / resume (orig: b8T)
  async function togglePlay() {
    const song = get(currentSong);
    if (!song) return;

    if (song.paused_at) {
      // retomar: ajusta played_at pelo tempo pausado (relógio do jogo)
      const playedAt = gameTimer() - (song.paused_at - song.played_at);
      currentSong.update(s => ({ ...s, paused_at: undefined, played_at: playedAt }));

      if (!(await nui('server', 'resume'))) {
        const vehicle = await nui('getVehicle');
        const res = await nui('server', 'play', vehicle, song.url, get(volume) / 100, playedAt);
        if (res.error) {
          currentSong.set();
          errorMessage.set(res.error);
        } else {
          currentSong.update(s => ({ ...s, mode: res.mode }));
        }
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

  // alterna o modo de reprodução (bluetooth/dj...) (orig: E9E)
  async function toggleMode() {
    const vehicle = await nui('getVehicle');
    const res = await nui('server', 'toggleMode', vehicle);
    if (res?.error) {
      errorMessage.set(res.error);
    } else if (res) {
      currentSong.update(s => ({ ...s, mode: res }));
    }
  }

  let volTimer;

  // gradiente da barra (verde até o thumb, cinza depois) — reativo ao volume,
  // então pinta no load e ao arrastar (orig: d1g)
  $: volRatio = (Number($volume) - 1) / (100 - 1);
  $: volStyle =
    'background-image: -webkit-gradient(linear, 0% 0%, 100% 0%, color-stop(' +
    volRatio + ', #1ed760), color-stop(' + volRatio + ', #303030));';

  // ao arrastar: envia ao servidor (debounce)
  function onVolumeInput(e) {
    const el = e.currentTarget;
    clearTimeout(volTimer);
    volTimer = setTimeout(() => {
      nui('server', 'setVolume', el.value / 100);
    }, 200);
  }
</script>

{#if $currentSong}
  <div
    class="bg-neutral-700 rounded-xl h-16 hover:h-24 overflow-hidden transition-[height] p-2 absolute inset-x-4 bottom-20"
  >
    <div class="w-full flex items-start space-x-4">
      <img class="h-12 rounded-lg" src={$currentSong.image_url} alt="" />

      <div class="flex flex-col flex-1 overflow-hidden text-xs">
        <h1 class="whitespace-nowrap text-base song-name">{$currentSong.name}</h1>
        <h1 class="opacity-50">{$currentSong.author}</h1>
      </div>

      <div class="ml-4 mr-2 mt-2 flex text-xl">
        <button class="w-8" on:click={toggleMode}>
          <i
            class="far {$currentSong.mode === 'bluetooth' ? 'text-spotify' : ''} fa-bluetooth"
          ></i>
        </button>
        <button class="w-8" on:click={() => toggleLike($currentSong._id)}>
          <i class="{isLiked ? 'fas text-spotify' : 'far'} fa-heart animate-[like_500ms]"></i>
        </button>
        <button class="w-8" on:click={togglePlay}>
          <i class="fas {$currentSong.paused_at ? 'fa-play' : 'fa-pause'}"></i>
        </button>
      </div>
    </div>

    <div>
      <input
        type="range"
        min="1"
        max="100"
        class="w-full h-1 mt-4"
        style={volStyle}
        bind:value={$volume}
        on:input={onVolumeInput}
      />
    </div>
  </div>
{/if}
