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
  const r = await fetch(`http://${res}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  return r.json();
}

// alias compat
export const fm = nui;
