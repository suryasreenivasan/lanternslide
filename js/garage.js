// The six cars, one for each rank from E to S: how they drive, how they look, and which road gets which. No drawing here.
import { CAR } from './physics.js';
export const GRADES = ['E', 'D', 'C', 'B', 'A', 'S'];
const TOP = [104, 118, 134, 150, 168, 190], POWER = [140, 160, 184, 212, 246, 285], TORQUE = [3500, 3750, 4000, 4300, 4650, 5000], GRIP = [1, 1.025, 1.05, 1.08, 1.11, 1.145], QUICK = [1, 1.06, 1.12, 1.19, 1.26, 1.34];
/** A car's numbers for the driving model. */
export const specOf = n => ({ ...CAR, power: POWER[n] * 1e3, torque: TORQUE[n], top: TOP[n] / 3.6, muF: CAR.muF * GRIP[n], muR: CAR.muR * GRIP[n], quick: QUICK[n] });
/** For the garage: name, value to show, and how full the bar is. */
export const statsOf = n => [['Acceleration', `${POWER[n]} kW`, POWER[n] / 285], ['Top speed', `${TOP[n]} km/h`, TOP[n] / 190], ['Handling', `${Math.round(GRIP[n] * 100)}% grip`, .4 + .12 * n]];
/** The car for a road: the road's own rank, or a worse one if you asked for it. Never a better one. */
export const carFor = (def, worse) => Math.min(def.rank || 0, Number.isInteger(worse) && worse >= 0 ? worse : 9);

const list = a => a.map(([name, c]) => ({ name, c }));
export const PAINTS = list([['Night white', 0xd8dce0], ['Lantern red', 0xe2452c], ['Harbour blue', 0x2f62c8], ['Moss', 0x3f8a5a], ['Yolk', 0xf2b72e], ['Plum', 0x7a3f9a], ['Dusk grey', 0x7c879c], ['Soot', 0x23262f]]);
export const TRIMS = list([['Soot', 0x1d2029], ['Cream', 0xf3e6cc], ['Red', 0xd23a28], ['Blue', 0x2f62c8], ['Gold', 0xc9963e], ['Silver', 0xa9b4c6]]);
export const RIMCOLS = list([['Silver', 0xd3d9e4], ['Gold', 0xd9b052], ['White', 0xf4f4f0], ['Black', 0x3a3f4e], ['Red', 0xd0402c]]);
const names = (...a) => a.map(name => ({ name }));
export const LOOKS = [['paint', 'Paint', PAINTS], ['trim', 'Second colour', TRIMS], ['style', 'Pattern', names('Two-tone', 'Bonnet', 'Stripes', 'One colour')], ['rims', 'Wheels', names('Four spoke', 'Eight spoke', 'Dish')], ['rimc', 'Wheel colour', RIMCOLS], ['wing', 'Wing', names('None', 'Lip', 'Low', 'Tall', 'Twin')]];
const look = (paint, trim, style, rims, rimc, wing) => ({ paint, trim, style, rims, rimc, wing });
// roof: how tall the cabin is. nose, tail: how far they reach. Each rank sits lower and longer than the last.
export const CARS = [
  { name: 'Spark', look: look(0, 0, 0, 1, 0, 1), roof: 1.06, nose: .9, tail: .92 }, { name: 'Ember', look: look(1, 1, 1, 0, 1, 2), roof: 1, nose: 1, tail: 1 }, { name: 'Torch', look: look(2, 5, 2, 1, 1, 2), roof: .97, nose: 1.12, tail: 1.05 },
  { name: 'Blaze', look: look(4, 0, 1, 1, 3, 3), roof: .93, nose: 1.25, tail: 1.15 }, { name: 'Beacon', look: look(7, 2, 0, 2, 4, 3), roof: .89, nose: 1.4, tail: 1.3 }, { name: 'Wildfire', look: look(6, 4, 2, 2, 1, 4), roof: .85, nose: 1.6, tail: 1.45 }];
/** Makes looks read from storage safe to use. */
export const checked = a => CARS.map((c, i) => { const o = { ...c.look }, s = a?.[i]; if (s) for (const [k, , l] of LOOKS) if (Number.isInteger(s[k]) && l[s[k]]) o[k] = s[k]; return o; });
