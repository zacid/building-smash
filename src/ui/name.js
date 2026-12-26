// The player's name is never part of the code. It comes from the link (…/#name=Sam) and is remembered in this browser.
const clean = s => (s || '').replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 12);

export function playerName() {
  let name = clean(new URLSearchParams(location.hash.slice(1)).get('name'));
  try {
    if (name) localStorage.setItem('smash-name', name);
    else name = clean(localStorage.getItem('smash-name'));
  } catch { /* private window */ }
  return name;
}
