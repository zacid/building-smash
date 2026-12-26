// What each weapon is. `ammo` is what a crate gives; the rocket launcher never runs out.
export const WEAPONS = [
  { id: 'rocket', name: 'Rocket', ammo: Infinity, cooldown: .35, speed: 60, radius: 3.4 },
  { id: 'cluster', name: 'Cluster', ammo: 10, cooldown: .7, speed: 45, radius: 2.8 },
  { id: 'mega', name: 'Mega Bomb', ammo: 4, cooldown: 1.2, speed: 30, radius: 9 },
  { id: 'laser', name: 'Laser', ammo: 6, cooldown: 1.6, duration: 1.5, radius: 1.6 },
  { id: 'meteor', name: 'Meteors', ammo: 3, cooldown: 2, count: 14, radius: 3.6 },
  { id: 'hole', name: 'Black Hole', ammo: 3, cooldown: 2.5, speed: 35, duration: 3.5, radius: 9 },
];
export const weapon = id => WEAPONS.find(w => w.id === id);
