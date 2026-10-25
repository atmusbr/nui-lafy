// Bridge NUI FiveM. Original: fm(action, ...args)
// POST http://<resourceName>/<action> com body JSON dos args, retorna .json()

export function getResourceName() {
  return (typeof window !== 'undefined' && window.GetParentResourceName)
    ? window.GetParentResourceName()
    : 'lafy';
}

// fm(action, ...args)
export async function nui(action, ...args) {
  const res = getResourceName();
  const controller = new AbortController();
  // O RPC Lua encerra em 20s; permita que sua resposta de erro chegue primeiro.
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const r = await fetch(`http://${res}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: controller.signal,
    });
    if (!r.ok) throw new Error('Não foi possível comunicar com o jogo.');
    return await r.json();
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('O jogo demorou para responder. Tente novamente.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// alias compat
export const fm = nui;
