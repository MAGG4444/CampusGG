const previewLength = 100;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function closingDelimiter(
  text: string,
  start: number,
  open: string,
  close: string,
) {
  let depth = 1;
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return i;
  }
  return -1;
}

// Keep link labels, including ones containing images, without exposing destinations or image alt text.
function linkLabels(text: string): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const image = text.startsWith('![', i);
    if (!image && text[i] !== '[') {
      result += text[i];
      continue;
    }
    const labelStart = image ? i + 1 : i;
    const labelEnd = closingDelimiter(text, labelStart, '[', ']');
    const next = labelEnd < 0 ? '' : text[labelEnd + 1];
    const end =
      next === '(' || next === '['
        ? closingDelimiter(text, labelEnd + 1, next, next === '(' ? ')' : ']')
        : -1;
    if (labelEnd >= 0 && (image || end >= 0)) {
      result += image ? ' ' : linkLabels(text.slice(labelStart + 1, labelEnd));
      i = end >= 0 ? end : labelEnd;
    } else result += text[i];
  }
  return result;
}

export function forumReplyPreview(content: string | null): string | null {
  if (!content) return null;
  const text = linkLabels(content)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(
      /<(video|audio|picture|svg|iframe|object|figure|script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      ' ',
    )
    .replace(/<\/?[a-z][\w:-]*(?:\s(?:[^"'<>]|"[^"]*"|'[^']*')*)?\/?>/gi, ' ')
    .replace(/^[ \t]{0,3}\[[^\]\n]+\]:[^\n]*/gm, ' ')
    .replace(
      /<?(?:https?:\/\/|blob:|data:[\w.+-]+\/|\/(?:api\/)?forum\/media\/)[^\s<>]+>?/gi,
      ' ',
    )
    .replace(/\s+/gu, ' ')
    .trim();
  if (!text) return null;
  const characters = Array.from(
    graphemes.segment(text),
    (part) => part.segment,
  );
  if (characters.length <= previewLength) return text;
  return (
    characters
      .slice(0, previewLength - 1)
      .join('')
      .trimEnd() + '…'
  );
}
