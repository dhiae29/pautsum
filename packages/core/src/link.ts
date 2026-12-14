import { readProject, type Project, type ReadResult } from './project.ts';

const MAX_BYTES = 2_000_000;

async function run(bytes: BlobPart, through: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out: Uint8Array[] = [];
  let size = 0;
  for await (const part of new Blob([bytes])
    .stream()
    .pipeThrough(through) as unknown as AsyncIterable<Uint8Array>) {
    size += part.length;
    // A few kilobytes can unpack to gigabytes. Stop instead of filling the memory.
    if (size > MAX_BYTES) throw new Error('too large');
    out.push(part);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of out) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** The whole project as text for the part of a link after "#". */
export async function encodeLink(project: Project): Promise<string> {
  const packed = await run(JSON.stringify(project), new CompressionStream('deflate-raw'));
  let text = '';
  for (const b of packed) text += String.fromCharCode(b);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function decodeLink(code: string): Promise<ReadResult> {
  try {
    const text = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
    const packed = Uint8Array.from(text, (c) => c.charCodeAt(0));
    return readProject(new TextDecoder().decode(await run(packed, new DecompressionStream('deflate-raw'))));
  } catch (e) {
    return { ok: false, reason: e instanceof Error && e.message === 'too large' ? 'tooLarge' : 'notProject' };
  }
}
