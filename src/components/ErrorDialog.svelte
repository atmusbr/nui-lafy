<script>
  import { fade, scale } from 'svelte/transition';
  import { errorMessage } from '../lib/stores.js';

  function close() {
    errorMessage.set();
  }
</script>

{#if $errorMessage}
  <div
    class="absolute grid-center inset-0 bg-black/50 z-50"
    transition:fade
  >
    <div class="bg-neutral-800 w-3/4 rounded p-2" transition:scale>
      <h1 class="mb-2">Lafy</h1>
      <h3 class="opacity-60 text-sm">{$errorMessage}</h3>
      <div class="text-center mt-2">
        <button class="text-blue-600 font-bold" on:click={close}>OK</button>
      </div>
    </div>
  </div>
{/if}
