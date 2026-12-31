// Everything the curio machine can put in the back room: the curios, in shelf order, and the tarot decks.
// Prizes are saved by id, so an id must never change. New curios go at the end of ODD and need a spot in room.js.
// Only the house deck is there from the start ("have"): the shelves begin empty.
import { CURIOS as MID, deckOf } from "./curios.js";
import { BIG, SMALL } from "./small.js";
import { ODD } from "./odd.js";
import { DECKS as CARDS } from "./tarot.js";
const held = c => c.size == "small" ? 2.5 * Math.sqrt(c.z) : c.size == "big" ? c.act == "sphere" || c.act == "phono" ? .5 : .8 : 1;      // how big it looks in your hands
export const CURIOS = [...MID, ...BIG, ...SMALL, ...ODD].map(c => ({ ...c, act: c.id, id: c.size == "small" ? c.id : "c-" + c.id })).map(c => ({ ...c, held: held(c) }));
export const DECKS = CARDS.map(d => ({ ...d, held: 1, build: deckOf(d) }));
export const PRIZES = [...CURIOS, ...DECKS].filter(c => !c.have);
