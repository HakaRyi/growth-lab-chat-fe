const PICTOGRAPHIC_REGEX = /\p{Extended_Pictographic}/u;
const LETTER_OR_DIGIT_REGEX = /[\p{L}\p{N}]/u;

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), (item) => item.segment);
  }
  return Array.from(text);
}

/**
 * Returns true when a message consists solely of 1 to 3 emoji grapheme clusters
 * (allowing whitespace between them), matching Messenger's jumbo emoji behavior.
 */
export function isJumboEmojiMessage(content: string | null | undefined): boolean {
  if (!content) return false;
  const trimmed = content.trim();
  if (!trimmed) return false;

  const nonWhitespaceGraphemes = splitGraphemes(trimmed).filter(
    (segment) => segment.trim().length > 0,
  );

  if (nonWhitespaceGraphemes.length < 1 || nonWhitespaceGraphemes.length > 3) {
    return false;
  }

  return nonWhitespaceGraphemes.every(
    (segment) =>
      PICTOGRAPHIC_REGEX.test(segment) && !LETTER_OR_DIGIT_REGEX.test(segment),
  );
}
