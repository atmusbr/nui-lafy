<script>
  import { onMount } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import Router, { location } from 'svelte-spa-router';
  import routes from './routes.js';

  import { currentSong, busy, showNowPlaying } from './lib/stores.js';
  import { nui } from './lib/nui.js';
  import { http } from './lib/api.js';
  import { setDJ } from './lib/audio.js';
  import { fp, startMessageBus, applySettings } from './lib/messages.js';

  // Componentes globais da cena (singletons, instanciados na raiz)
  import Spinner from './components/Spinner.svelte';
  import SongMenu from './components/SongMenu.svelte';
  import Player from './components/Player.svelte';
  import NowPlaying from './routes/NowPlaying.svelte';
  import ErrorDialog from './components/ErrorDialog.svelte';

  $: if (!$currentSong) showNowPlaying.set(false);

  // cena começa OCULTA e abre no evento 'open' (no CEF o client envia; no dev o
  // mock envia). Assim a animação de abertura (fly slide-up) sempre toca.
  let visible = false;

  let connecting = false;
  let connectionError = '';
  let openSequence = 0;

  // Ao abrir/fechar a cena, sincroniza o estado de reprodução com o servidor.
  async function syncPlayback() {
    try {
      const song = $currentSong;
      const playing = await nui('server', 'isPlaying');
      if (playing === false && song === $currentSong && song?.paused_at == null) currentSong.set();
    } catch { /* Uma falha temporária não deve apagar o estado do player. */ }
  }

  async function open() {
    const sequence = ++openSequence;
    visible = true;
    connecting = true;
    connectionError = '';
    try {
      const token = await nui('server', 'getToken');
      if (sequence !== openSequence) return;
      if (!Array.isArray(token) || token.length < 2) {
        throw new Error(token?.error || 'Não foi possível conectar ao serviço de música.');
      }
      http.defaults.headers.authorization = token[0];
      http.defaults.headers['x-player-id'] = token[1];
      await syncPlayback();
    } catch (error) {
      if (sequence === openSequence) connectionError = error.message || 'Não foi possível conectar.';
    } finally {
      if (sequence === openSequence) connecting = false;
    }
  }

  function close() {
    ++openSequence;
    visible = false;
    setDJ(null);
    nui('close').catch(() => {});
  }

  function handleKeydown(e) {
    if (e.code === 'Escape' && visible && !e.defaultPrevented) close();
  }

  function handleContextmenu() {
    if (visible) nui('toggleKeepInput').catch(() => {});
  }

  onMount(() => {
    fp.open = open;
    fp.close = close;
    const stopMessageBus = startMessageBus();
    nui('getSettings').then(applySettings).catch(() => {});
    return () => {
      ++openSequence;
      stopMessageBus();
      delete fp.open;
      delete fp.close;
    };
  });
</script>

<svelte:window on:keydown={handleKeydown} on:contextmenu={handleContextmenu} />

{#if visible}
  <div
    class="lafy-panel fixed rounded-3xl overflow-hidden text-white"
    transition:fly={{ y: 400, duration: 350, easing: cubicOut }}
  >
    <div class="w-full h-full flex flex-col relative overflow-hidden bg-[#0a0a0a]">
      {#if connecting || connectionError}
        <div class="absolute inset-0 flex flex-col items-center justify-center px-7 gap-4 text-center" aria-live="polite">
          <p class="text-lg font-bold">{connectionError ? 'Conexão indisponível' : 'Conectando ao Lafy'}</p>
          <p class="text-sm text-white/60">{connectionError || 'Preparando suas músicas e playlists...'}</p>
          {#if connectionError}
            <button class="rounded-full bg-spotify px-6 py-3 text-sm font-bold text-black" on:click={open}>Tentar novamente</button>
          {:else}
            <i class="fal fa-spinner-third animate-spin text-2xl text-spotify" aria-hidden="true"></i>
          {/if}
          <button class="text-xs text-white/60 underline underline-offset-4" on:click={close}>Fechar</button>
        </div>
      {:else}
      {#key $location}
        <div
          class="absolute inset-0 overflow-hidden"
          in:fly={{ y: 10, duration: 200, easing: cubicOut }}
          out:fade={{ duration: 100 }}
        >
          <Router {routes} />
        </div>
      {/key}

      {#if $busy}
        <Spinner />
      {/if}

      <Player />
      <SongMenu />
      <ErrorDialog />

      {#if $showNowPlaying && $currentSong}
        <NowPlaying />
      {/if}

      {#if $location !== '/' && $location !== '/error'}
        {@const homeActive    = $location === '/home'}
        {@const searchActive  = $location.startsWith('/search')}
        {@const libActive     = $location.startsWith('/library') || $location.startsWith('/playlists')}
        <nav aria-label="Navegação principal" class="absolute bottom-0 inset-x-0 h-[4.5rem] bg-[#0a0a0a] border-t border-white/[0.07]">
          <ul class="grid grid-cols-3 h-full text-[10px]">
            <li class="relative">
              <a href="#/home" aria-current={homeActive ? 'page' : undefined} class="h-full flex flex-col items-center justify-center gap-1 transition-colors {homeActive ? 'text-white' : 'text-white/60'}">
                {#if homeActive}<span class="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] bg-spotify rounded-full" in:fade={{ duration: 150 }}></span>{/if}
                <i class="fa{homeActive ? 's' : 'l'} fa-home text-xl"></i>
                <span class="font-medium">Início</span>
              </a>
            </li>
            <li class="relative">
              <a href="#/search" aria-current={searchActive ? 'page' : undefined} class="h-full flex flex-col items-center justify-center gap-1 transition-colors {searchActive ? 'text-white' : 'text-white/60'}">
                {#if searchActive}<span class="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] bg-spotify rounded-full" in:fade={{ duration: 150 }}></span>{/if}
                <i class="fa{searchActive ? 's' : 'l'} fa-search text-xl"></i>
                <span class="font-medium">Buscar</span>
              </a>
            </li>
            <li class="relative">
              <a href="#/library" aria-current={libActive ? 'page' : undefined} class="h-full flex flex-col items-center justify-center gap-1 transition-colors {libActive ? 'text-white' : 'text-white/60'}">
                {#if libActive}<span class="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] bg-spotify rounded-full" in:fade={{ duration: 150 }}></span>{/if}
                <i class="fa{libActive ? 's' : 'l'} fa-rectangle-vertical-history text-xl"></i>
                <span class="font-medium">Biblioteca</span>
              </a>
            </li>
          </ul>
        </nav>
      {/if}
      {/if}
    </div>
  </div>
{/if}
