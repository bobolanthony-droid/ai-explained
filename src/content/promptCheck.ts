/**
 * Looks for an ingredient in a prompt the user wrote. Runs on the device: the
 * text is never sent anywhere. It only looks for words (see the notes in
 * content/shared/practice.yaml), so it can miss things; the screen says so and
 * lets the user overrule it.
 */

/** Lower case, no accents, plain apostrophes and single ordinary spaces. */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’ʼ]/g, "'")
    .replace(/\s+/g, ' ');
}

/** True if any of the words or patterns appears at the start of a word. */
export function promptHas(prompt: string, match: string[]): boolean {
  return new RegExp(`\\b(?:${match.join('|')})`).test(normalise(prompt));
}
