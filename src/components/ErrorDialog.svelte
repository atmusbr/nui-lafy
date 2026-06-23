<script>
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { errorMessage } from '../lib/stores.js';

  function close() { errorMessage.set(); }
</script>

{#if $errorMessage}
  <div
    class="absolute inset-0 z-50 flex items-center justify-center bg-black/60"
    transition:fade={{ duration: 150 }}
    on:click|self={close}
  >
    <div
      class="bg-[#1a1a1a] border border-white/[0.1] rounded-2xl w-64 p-5 shadow-2xl"
      transition:scale={{ duration: 200, easing: cubicOut, start: 0.92 }}
    >
      <!-- ícone de aviso -->
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0">
          <i class="fas fa-exclamation text-red-400 text-sm"></i>
        </div>
        <h1 class="font-semibold text-sm">Lafy</h1>
      </div>

      <p class="text-sm text-white/60 leading-snug">{$errorMessage}</p>

      <button
        class="mt-4 w-full py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] transition-colors text-sm font-semibold"
        on:click={close}
      >
        OK
      </button>
    </div>
  </div>
{/if}
