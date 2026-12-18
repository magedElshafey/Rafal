const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function countPersonalizationGraphemes(value: string): number {
  return Array.from(segmenter.segment(value)).length;
}

export function truncatePersonalizationGraphemes(value: string, maximum: number): string {
  let result = "";
  let count = 0;
  for (const { segment } of segmenter.segment(value)) {
    if (count >= maximum) break;
    result += segment;
    count++;
  }
  return result;
}

export function limitPersonalizationEdit(previous: string, proposed: string, maximum: number, caret: number) {
  if (countPersonalizationGraphemes(proposed) <= maximum) {
    return { text: proposed, caret };
  }

  let prefix = 0;
  while (prefix < previous.length && prefix < proposed.length && previous[prefix] === proposed[prefix]) prefix++;
  let suffix = 0;
  while (suffix < previous.length - prefix && suffix < proposed.length - prefix &&
    previous[previous.length - 1 - suffix] === proposed[proposed.length - 1 - suffix]) suffix++;

  const before = previous.slice(0, prefix);
  const after = previous.slice(previous.length - suffix);
  const inserted = proposed.slice(prefix, proposed.length - suffix);
  let accepted = "";
  for (const { segment } of segmenter.segment(inserted)) {
    if (countPersonalizationGraphemes(before + accepted + segment + after) > maximum) break;
    accepted += segment;
  }
  const text = before + accepted + after;
  return { text, caret: Math.min(text.length, Math.max(0, caret - inserted.length + accepted.length)) };
}
