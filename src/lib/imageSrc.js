// Action de imagem (orig: eY). Respeita o modo "paranoia" das settings: se ligado,
// não carrega a imagem real (usa um gif transparente de 1px), senão usa a url.
import { get } from 'svelte/store';
import { settings } from './stores.js';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';

// uso: <img use:src={url} />
export function src(node, url) {
  const apply = (u) => node.setAttribute('src', get(settings).paranoia ? BLANK : u);
  apply(url);
  return {
    update(u) { apply(u); },
  };
}
