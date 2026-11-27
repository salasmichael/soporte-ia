export interface ChunkOptions {
  maxChars: number;
  overlap: number;
}

// Un párrafo más largo que maxChars se parte por frases (y, en último caso, por caracteres)
function splitLong(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const out: string[] = [];
  let current = "";
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (sentence.length > maxChars) {
      if (current) {
        out.push(current);
        current = "";
      }
      for (let i = 0; i < sentence.length; i += maxChars) {
        out.push(sentence.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      out.push(current);
      current = sentence;
    }
  }
  if (current) out.push(current);
  return out;
}

// Final del fragmento anterior, sin cortar palabras por la mitad
function overlapTail(text: string, n: number): string {
  if (n <= 0) return "";
  if (text.length <= n) return text;
  const slice = text.slice(-n);
  const i = slice.indexOf(" ");
  return i === -1 ? slice : slice.slice(i + 1);
}

export function chunkText(text: string, { maxChars, overlap }: ChunkOptions): string[] {
  if (maxChars <= 0) throw new Error("maxChars debe ser positivo");
  if (overlap < 0 || overlap >= maxChars) {
    throw new Error("overlap debe estar entre 0 y maxChars - 1");
  }

  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const units = paragraphs.flatMap((p) => splitLong(p, maxChars));

  const chunks: string[] = [];
  let current = "";
  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    chunks.push(current);
    const tail = overlapTail(current, overlap);
    const withTail = tail ? `${tail}\n\n${unit}` : unit;
    current = withTail.length <= maxChars ? withTail : unit;
  }
  if (current) chunks.push(current);
  return chunks;
}