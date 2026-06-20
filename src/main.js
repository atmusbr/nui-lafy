import './app.css';
import App from './App.svelte';

const isBrowser = () => typeof window !== 'undefined' && !window.invokeNative;

async function bootstrap() {
  // Em dev + navegador, ativa o mock do ambiente NUI ANTES do mount (patch de
  // fetch/adapter precisa estar ativo antes do App rodar). Em produção este
  // branch é removido e o mock nem entra no bundle.
  if (import.meta.env.DEV && isBrowser()) {
    await import('./mock/browser.js');
  }
  return new App({ target: document.getElementById('app') });
}

export default bootstrap();
