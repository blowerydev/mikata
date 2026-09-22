// Row data shared by every app, following js-framework-benchmark: labels
// are "adjective colour noun", and ids keep increasing across operations.
// A seeded generator keeps runs identical across frameworks.

const ADJECTIVES = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'handsome', 'plain', 'quaint', 'clean', 'elegant', 'easy', 'angry', 'crazy', 'helpful', 'mushy', 'odd', 'unsightly', 'adorable', 'important', 'inexpensive', 'cheap', 'expensive', 'fancy'];
const COLOURS = ['red', 'yellow', 'blue', 'green', 'pink', 'brown', 'purple', 'brown', 'white', 'black', 'orange'];
const NOUNS = ['table', 'chair', 'house', 'bbq', 'desk', 'car', 'pony', 'cookie', 'sandwich', 'burger', 'pizza', 'mouse', 'keyboard'];

let seed = 1;
function random(max) {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed % max;
}

let nextId = 1;

/**
 * Build `count` rows. `make(id, label)` creates the framework's row shape
 * (plain object, or one holding a signal for the label).
 */
export function buildData(count, make) {
  const data = new Array(count);
  for (let i = 0; i < count; i++) {
    const label = `${ADJECTIVES[random(ADJECTIVES.length)]} ${COLOURS[random(COLOURS.length)]} ${NOUNS[random(NOUNS.length)]}`;
    data[i] = make(nextId++, label);
  }
  return data;
}
