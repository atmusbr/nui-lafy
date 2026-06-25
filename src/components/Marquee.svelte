<script>
  import { afterUpdate } from 'svelte';
  export let text = '';
  let className = '';
  export { className as class };

  let container;
  let sizer;
  let overflow = false;
  let speed = 38; // px/s

  function check() {
    if (!container || !sizer) return;
    const newOverflow = sizer.offsetWidth > container.offsetWidth + 1;
    if (newOverflow !== overflow) overflow = newOverflow;
  }

  afterUpdate(check);

  $: duration = sizer ? Math.max(6, sizer.offsetWidth / speed) : 8;
</script>

<div bind:this={container} class="overflow-hidden relative {className}">
  <!-- elemento oculto só para medir a largura real do texto -->
  <span
    bind:this={sizer}
    class="absolute invisible whitespace-nowrap pointer-events-none top-0 left-0 text-inherit font-inherit"
  >{text}</span>

  {#if overflow}
    <span
      class="whitespace-nowrap inline-block"
      style="animation: marquee-scroll {duration}s linear 1.5s infinite;"
    >{text}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{text}</span>
  {:else}
    <span class="truncate block">{text}</span>
  {/if}
</div>
