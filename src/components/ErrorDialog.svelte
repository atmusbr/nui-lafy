<script>
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { errorMessage } from '../lib/stores.js';

  function close() { errorMessage.set(); }
</script>

{#if $errorMessage}
  <div
    class="absolute inset-0 bg-black/60 z-50"
    transition:fade={{ duration: 180 }}
    on:click={close}
  ></div>

  <div
    class="absolute bottom-0 inset-x-0 z-50 bg-[#161616] border-t border-white/[0.07]"
    transition:fly={{ y: 300, duration: 280, easing: cubicOut }}
  >
    <div class="px-5 pt-5 pb-8 flex flex-col gap-4">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0">
          <i class="fas fa-exclamation text-red-400 text-sm"></i>
        </div>
        <p class="font-bold text-sm">Ocorreu um erro</p>
      </div>

      <p class="text-sm text-white/55 leading-relaxed">{$errorMessage}</p>

      <button
        class="w-full py-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] transition-colors text-sm font-semibold"
        on:click={close}
      >
        OK
      </button>
    </div>
  </div>
{/if}
