<script>
  import { onMount, onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import Router, { location } from 'svelte-spa-router';
  import routes from './routes.js';

  import { currentSong, busy } from './lib/stores.js';
  import { nui } from './lib/nui.js';
  import { http } from './lib/api.js';
  import { setDJ } from './lib/audio.js';
  import { fp, startMessageBus, applySettings } from './lib/messages.js';

  // Componentes globais da cena (singletons, instanciados na raiz)
  import Spinner from './components/Spinner.svelte';
  import SongMenu from './components/SongMenu.svelte';
  import Player from './components/Player.svelte';
  import ErrorDialog from './components/ErrorDialog.svelte';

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
    class="fixed bottom-8 right-8 w-[25rem] h-[45rem] border-4 rounded-xl overflow-hidden border-black text-white"
    transition:fly={{ y: 400, duration: 400, easing: cubicOut }}
  >
    <div class="w-full h-full flex flex-col bg-[#0f0f0f] relative">
      <Router {routes} />

      {#if $busy}
        <Spinner />
      {/if}

      <Player />
      <SongMenu />
      <ErrorDialog />

      {#if $location !== '/' && $location !== '/error'}
        <ul class="absolute bottom-0 w-full grid grid-cols-3 pt-4 mt-auto bg-gradient-to-b from-transparent via-black/75 to-black text-sm h-20">
          <a href="#/home" class="flex flex-col items-center">
            <i class="fal fa-home text-3xl"></i>
            Início
          </a>
          <a href="#/search" class="flex flex-col items-center">
            <i class="fal fa-search text-3xl"></i>
            Buscar
          </a>
          <a href="#/library" class="flex flex-col items-center">
            <i class="fal fa-rectangle-vertical-history text-3xl"></i>
            Biblioteca
          </a>
        </ul>
      {/if}
    </div>
  </div>
{/if}
