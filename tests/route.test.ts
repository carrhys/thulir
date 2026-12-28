import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEmbedded, type Db } from '@/lib/db';

/** The web address layer: cookies, wrong requests, and what a phone is told when something fails. */
const jar = new Map<string, string>();
let db: Db;
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined), set: (k: string, v: string) => void jar.set(k, v) }),
}));
vi.mock('next/server', () => ({ after: () => {} }));
vi.mock('@/lib/db', async (real) => ({ ...(await real<typeof import('@/lib/db')>()), getDb: async () => db }));
const { GET, POST } = await import('@/app/api/[...path]/route');

beforeAll(async () => { db = await openEmbedded(); });
beforeEach(() => { jar.clear(); vi.stubEnv('SARVAM_API_KEY', ''); });

const ctx = (path: string) => ({ params: Promise.resolve({ path: path.split('/') }) });
const at = (path: string) => `http://localhost:3000/api/${encodeURI(path)}`;
const get = (path: string, headers: Record<string, string> = {}) => GET(new Request(at(path), { headers }), ctx(path));
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request(at(path), {
    method: 'POST',
    headers: { host: 'localhost:3000', ...(body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body instanceof FormData ? body : typeof body === 'string' ? body : JSON.stringify(body),
  }), ctx(path));
const seed = { name: 'Appa and me', myName: 'Kavi', theirName: 'Appa', circle: 'pair', rhythm: 'weekly' };

describe('requests that are not what the app sends', () => {
  it('are refused politely, never as a crash', async () => {
    for (const body of ['null', '[]', '5', '"a"', '{broken']) expect((await post('plants', body)).status, body).toBe(400);
    expect((await post('plants', 'junk', { 'content-type': 'multipart/form-data; boundary=x' })).status).toBe(400);
    expect((await get('plants/a\0b')).status).toBe(404);
    expect((await get('nothing/here')).status).toBe(404);
  });
  it('lose characters the database cannot keep, and names nobody could see', async () => {
    const made = await (await post('plants', { ...seed, name: 'Ap\0pa' })).json();
    expect((await (await get(`plants/${made.id}`)).json()).name).toBe('Appa');
    expect((await post('plants', { ...seed, myName: '\u200b\u200d' })).status).toBe(400);
    // Joiners inside a word are part of how it is written.
    expect((await post('plants', { ...seed, myName: 'क्\u200dष' })).status).toBe(201);
  });
  it('cannot come from another site, or be too large', async () => {
    for (const origin of ['https://evil.example', 'null']) expect((await post('plants', seed, { origin })).status, origin).toBe(403);
    expect((await post('plants', seed, { origin: 'http://localhost:3000' })).status).toBe(201);
    expect((await post('plants', seed, { 'content-length': '3000000' })).status).toBe(413);
  });
});

describe('a phone', () => {
  it('is remembered by its cookie, and another phone sees nothing', async () => {
    const { id } = await (await post('plants', seed)).json();
    expect((await get(`plants/${id}`)).status).toBe(200);
    jar.clear();
    expect((await get(`plants/${id}`)).status).toBe(404);
    expect(await (await get('plants')).json()).toEqual([]);
  });
  it('can open the same plants with a code, keeping its own cookie, until it is closed again', async () => {
    const { id } = await (await post('plants', seed)).json();
    const { code } = await (await post('link', {})).json();
    const phone = jar.get('thulir_device')!;
    jar.clear();
    expect(await (await get('link')).json()).toEqual({ browsers: 0 });
    expect((await post('link', {})).status).toBe(409);
    expect((await post('link/check', { code: '1' })).status).toBe(404);
    expect((await post('link/use', { code }, { origin: 'https://evil.example' })).status).toBe(403);
    const web = jar.get('thulir_device')!;
    expect((await post('link/use', { code })).status).toBe(200);
    expect(jar.get('thulir_device')).toBe(web);
    expect((await get(`plants/${id}`)).status).toBe(200);
    jar.set('thulir_device', phone);
    expect((await post('link/close', {})).status).toBe(200);
    expect((await get(`plants/${id}`)).status).toBe(200);
    jar.set('thulir_device', web);
    expect((await get(`plants/${id}`)).status).toBe(404);
  });
  it('gets sound in the pieces it asks for', async () => {
    const { id } = await (await post('plants', seed)).json();
    const appa = (await (await get(`plants/${id}`)).json()).people.find((p: { name: string }) => p.name === 'Appa').id;
    const form = new FormData();
    form.set('audio', new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'audio/webm' }), 'a');
    form.set('hearers', JSON.stringify([appa]));
    const story = (await (await post(`plants/${id}/stories`, form)).json()).id;
    const piece = async (range: string) => {
      const r = await get(`plants/${id}/stories/${story}/audio`, { range });
      return [r.status, [...new Uint8Array(await r.arrayBuffer())]];
    };
    expect(await piece('bytes=0-1')).toEqual([206, [1, 2]]);
    expect(await piece('bytes=3-')).toEqual([206, [4, 5]]);
    expect(await piece('bytes=-2')).toEqual([206, [4, 5]]);
    expect(await piece('bytes=9-')).toEqual([416, []]);
  });
});
