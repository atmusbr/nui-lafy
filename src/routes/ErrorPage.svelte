<script>
  export let params = {};
  import { errorMessage } from '../lib/stores.js';
</script>

<div class="absolute inset-0 grid-center">
  <div class="text-center space-y-4">
    <h1>{$errorMessage ?? 'O sistema não foi iniciado corretamente'}</h1>
    <h3></h3>
  </div>
</div>
