import type { BoardEntry, Discipline, JumpEntry, ParkEntry, Profile, Replay, ServerUpdate, Submission, SubmitResult } from '@spidi-ski/shared';
import { isBundled } from '../android';

/** Permanent data on the game server: leaderboard, ghosts, profiles. Errors carry a text to show. */
async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (isBundled()) throw new Error('Dafür braucht es einen Server (Hauptmenü → Server).');
  let res: Response;
  try {
    res = await fetch(path, { method, cache: 'no-store', ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  } catch {
    throw new Error('Der Server ist nicht erreichbar.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Fehler ${res.status}`);
  return data;
}

export const fetchBoard = (track: string, discipline: Discipline) =>
  call<{ entries: BoardEntry[] }>(`/api/leaderboard?track=${encodeURIComponent(track)}&discipline=${discipline}`).then((r) => r.entries);
export const fetchJumps = (track: string) => call<{ entries: JumpEntry[] }>(`/api/jumps?track=${encodeURIComponent(track)}`).then((r) => r.entries);
export const fetchPark = () => call<{ entries: ParkEntry[] }>('/api/park').then((r) => r.entries);
export const fetchGhost = (id: string) => call<BoardEntry & Replay>(`/api/ghost?id=${encodeURIComponent(id)}`);
export const submitRace = (sub: Submission) => call<{ results: SubmitResult[] }>('/api/runs', 'POST', sub).then((r) => r.results);
export const fetchProfiles = () => call<{ enabled: boolean; profiles: Profile[]; /** keep them in step without being asked */ sync?: boolean }>('/api/profiles');
export const storeProfile = (p: Profile) => call('/api/profiles', 'POST', p);
export const removeProfile = (id: string) => call('/api/profiles', 'DELETE', { id });
export const fetchServerUpdate = () => call<ServerUpdate>('/api/update');
export const startServerUpdate = (password: string) => call<ServerUpdate>('/api/update', 'POST', { password });
