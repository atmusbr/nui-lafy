<script>
  import { onMount, onDestroy } from 'svelte';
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

  // Aplica credenciais do token retornado pelo client (original: eA)
  function applyToken([authorization, playerId]) {
    http.defaults.headers.authorization = authorization;
    http.defaults.headers['x-player-id'] = playerId;
  }

  // Ao abrir/fechar a cena, sincroniza o estado de reprodução com o servidor.
  async function syncPlayback() {
    const playing = await nui('server', 'isPlaying');
    if (!playing && !$currentSong?.paused_at) currentSong.set();
  }

  function handleKeydown(e) {
    if (e.code === 'Escape' && $location !== '/') {
      visible = false;
      setDJ(null);
      nui('close');
    }
  }

  function handleContextmenu() {
    nui('toggleKeepInput');
  }

  // Reage à mudança de visibilidade (original: bloco reativo do instance)
  $: visible, syncPlayback();

  onMount(() => {
    // Registra open/close no dispatcher global (fp) — mesmas ações do client.
    fp.open = () => {
      nui('server', 'getToken').then(applyToken).finally(() => { visible = true; });
    };
    fp.close = () => {
      visible = false;
      setDJ(null);
      nui('close');
    };
    startMessageBus();                              // window.onmessage → fp[action]
    nui('getSettings').then(applySettings);         // pega config do client (orig: load)
  });
</script>

<svelte:window on:keydown={handleKeydown} on:contextmenu={handleContextmenu} />

{#if visible}
  <div
    class="fixed bottom-8 right-8 w-[25rem] h-[45rem] rounded-3xl overflow-hidden text-white ring-1 ring-white/[0.07]"
    style="box-shadow: 0 30px 80px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.04) inset"
    transition:fly={{ y: 400, duration: 350, easing: cubicOut }}
  >
    <div class="w-full h-full flex flex-col relative overflow-hidden" style="background: radial-gradient(ellipse at 50% 0%, #1a1a2e 0%, #0f0f0f 60%)">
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
        <nav class="absolute bottom-0 inset-x-0 h-20 bg-[#0f0f0f] border-t border-white/[0.06]">
          <ul class="grid grid-cols-3 h-full text-[11px]">
            <li class="relative">
              <a href="#/home" class="h-full flex flex-col items-center justify-center gap-1.5 transition-colors {homeActive ? 'text-white' : 'text-white/40'}">
                {#if homeActive}<span class="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-white rounded-full" in:fade={{ duration: 150 }}></span>{/if}
                <i class="fa{homeActive ? 's' : 'l'} fa-home text-[1.35rem]"></i>
                <span>Início</span>
              </a>
            </li>
            <li class="relative">
              <a href="#/search" class="h-full flex flex-col items-center justify-center gap-1.5 transition-colors {searchActive ? 'text-white' : 'text-white/40'}">
                {#if searchActive}<span class="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-white rounded-full" in:fade={{ duration: 150 }}></span>{/if}
                <i class="fa{searchActive ? 's' : 'l'} fa-search text-[1.35rem]"></i>
                <span>Buscar</span>
              </a>
            </li>
            <li class="relative">
              <a href="#/library" class="h-full flex flex-col items-center justify-center gap-1.5 transition-colors {libActive ? 'text-white' : 'text-white/40'}">
                {#if libActive}<span class="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] bg-white rounded-full" in:fade={{ duration: 150 }}></span>{/if}
                <i class="fa{libActive ? 's' : 'l'} fa-rectangle-vertical-history text-[1.35rem]"></i>
                <span>Biblioteca</span>
              </a>
            </li>
          </ul>
        </nav>
      {/if}
    </div>
  </div>
{/if}
