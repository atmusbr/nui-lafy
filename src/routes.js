// Mapa de rotas (svelte-spa-router). Original (App/gT):
//  / -> gL(Bootstrap), /error -> gN, /home -> fO, /search -> fY,
//  /library -> g5, /playlists/:playlist -> gh
import Bootstrap from './components/Bootstrap.svelte';
import Home from './routes/Home.svelte';
import Search from './routes/Search.svelte';
import Library from './routes/Library.svelte';
import Playlist from './routes/Playlist.svelte';
import ErrorPage from './routes/ErrorPage.svelte';

export default {
  '/': Bootstrap,
  '/home': Home,
  '/search': Search,
  '/library': Library,
  '/playlists/:playlist': Playlist,
  '/error': ErrorPage,
};
