// The business's own mark in a name that adds a descriptive tail to it: "Ca-men - Com ca bien", "Harbour | Sport Club",
// "Pho 24 – Nguyen Hue", "Levain: Bakery and Cafe" (dev 29/11/2026, `Ca-men` in Nha Trang). Pure, no imports: the name
// rules (`own-marks.mjs`), the held name (`held-name.mjs`) and the site label (`builds.js`) all read it.

// A dash or a dot between spaces, a bar, or a colon followed by a space; a hyphen inside a word ("Ca-men") or a time
// ("10:30") is no separator. Matched on the name with its whitespace folded to single spaces, so each space is
// a literal one: no run of spaces for the pattern to try in more than one way.
const SEPARATOR = / [-–—·•] | ?\| ?| ?[:：] /u

/**
 * `name` split at its first separator into its mark and its tail; null for a name with no tail, or whose either part
 * holds no letter or number.
 * @param {unknown} name
 * @returns {{ mark: string, tail: string } | null}
 */
export function markSplitOf(name) {
  if (typeof name !== 'string') return null
  const text = name.replace(/\s+/g, ' ').trim()
  const at = SEPARATOR.exec(text)
  if (!at) return null
  const mark = text.slice(0, at.index).trim()
  const tail = text.slice(at.index + at[0].length).trim()
  return /[\p{L}\p{N}]/u.test(mark) && /[\p{L}\p{N}]/u.test(tail) ? { mark, tail } : null
}

/**
 * The part of `name` before its first separator, when a tail follows it (`markSplitOf`), else null.
 * @param {unknown} name
 * @returns {string | null}
 */
export const markPartOf = (name) => markSplitOf(name)?.mark ?? null

/** A name's words as `normalName` (`google-link.mjs`) folds them: no accents, lower case, `&` as "and", no punctuation. */
const foldedWords = (value) =>
  String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)

/**
 * The mark a held name shares with every other name the business's own marks give (`otherNamesOf`), as the held name
 * writes it, else null (product owner, 01/12/2026). The candidate is the held name's mark (`markPartOf`); another name
 * shares it when its leading whole words, folded and joined (`nameKey`), are the candidate's key: "Ca - Men Local Bistro Nha Trang" shares "Ca-men" of "Ca-men - Com ca bien" (dev 30/11/2026). A word boundary
 * is needed ("Harbourside Hotel" does not share "Harbour"), and a mark of fewer than 4 letters is too short to tell
 * (the bar of `own-marks.mjs markWithTail`). 🔒 The held name needs an explicit separator before a tail
 * (`markSplitOf`): without one the end of its brand is unknown, and the words "Saigon Kitchen" and "Saigon Bistro"
 * begin with would be a city, so "Harbour Sport Club" shares nothing with "Harbour Hotel".
 * @param {unknown} held
 * @param {(string | { name?: unknown })[] | null | undefined} otherNames
 * @returns {string | null}
 */
export function sharedMarkOf(held, otherNames) {
  if (typeof held !== 'string') return null
  const others = (Array.isArray(otherNames) ? otherNames : [])
    .map((n) => (typeof n === 'string' ? n : n?.name))
    .filter((n) => typeof n === 'string' && n.trim())
  const mark = markPartOf(held)
  if (!others.length || mark === null) return null
  const key = foldedWords(mark).join('')
  if (key.length < 4) return null
  const leadsWith = (name) => {
    let joined = ''
    for (const word of foldedWords(name)) {
      joined += word
      if (joined.length >= key.length) return joined === key
    }
    return false
  }
  return others.every(leadsWith) ? mark : null
}
