import { copyFileSync, constants, existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import {
  MAX_PROFILES, mergeMedals, parseProfile, parseSubmission, publicName, replayOf, trackById,
  type Profile, type RoomSettings,
} from '@spidi-ski/shared';
import { sameOrigin } from './hub';
import { JsonFile } from './jsonFile';
import { JumpBoard } from './jumpBoard';
import { Leaderboard } from './leaderboard';
import { ParkBoard } from './parkBoard';
import { ReplayVerifier } from './replayVerify';
import type { Run } from './run';
import { fromApp, type SpidiLink, type SpidiState } from './spidiLink';
import { ServerUpdater, type UpdateOptions } from './update';

/** the replays of a race (four players, three computer opponents), far longer than any real one */
const MAX_BODY = 1024 * 1024;
/** changes (rides, profiles) per address: this many at once, one more every RATE_MS */
const RATE_BURST = 12;
const RATE_MS = 5000;

export interface ApiOptions {
  dataDir: string;
  profiles: boolean;
  /** the devices keep their profiles in step with the server on their own (Docker) */
  syncProfiles?: boolean;
  ip: (req: IncomingMessage) => string;
  update?: UpdateOptions;
}

type Link = Pick<SpidiLink, 'changed' | 'state' | 'choose'>;

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Permanent data under /api/: leaderboard, ghosts and profiles (concept 6.3, 6.4). */
export function createApi({ dataDir, profiles: profilesOn, syncProfiles = false, ip, update }: ApiOptions) {
  const updater = new ServerUpdater(dataDir, update);
  const board = new Leaderboard(dataDir);
  const jumps = new JumpBoard(dataDir);
  const park = new ParkBoard(dataDir);
  const verifier = new ReplayVerifier(board, jumps, park);
  const profileFile = join(dataDir, 'profiles.json');
  // once, before the devices start to merge: the state of the days when a profile was stored by hand
  if (syncProfiles && existsSync(profileFile) && !existsSync(`${profileFile}.vor-abgleich`)) copyFileSync(profileFile, `${profileFile}.vor-abgleich`, constants.COPYFILE_EXCL);
  const profiles = new JsonFile<Profile[]>(profileFile, (raw) => (Array.isArray(raw) ? raw.map(parseProfile).filter((p) => p !== null) : []));

  /** to the Spidi Hub, only in Docker and only if one is set up */
  let link: Link | null = null;

  /** changes left per address and when they were counted */
  const budget = new Map<string, { left: number; at: number }>();
  function allow(who: string) {
    const now = Date.now();
    for (const [k, b] of budget) if (now - b.at > RATE_BURST * RATE_MS) budget.delete(k);
    const b = budget.get(who) ?? { left: RATE_BURST, at: now };
    b.left = Math.min(RATE_BURST, b.left + (now - b.at) / RATE_MS);
    b.at = now;
    budget.set(who, b);
    if (b.left < 1) return false;
    b.left--;
    return true;
  }

  /** Reads the JSON body of a change after checking where it comes from. */
  async function change(req: IncomingMessage): Promise<unknown> {
    if (!sameOrigin(req)) throw new HttpError(403, 'Fremde Herkunft');
    // a foreign page cannot send this type without asking first
    if (!/^application\/json\b/.test(String(req.headers['content-type']))) throw new HttpError(415, 'JSON erwartet');
    if (!allow(ip(req))) throw new HttpError(429, 'Zu viele Anfragen, bitte kurz warten');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req as AsyncIterable<Buffer>) {
      size += c.length;
      if (size > MAX_BODY) throw new HttpError(413, 'Zu gross');
      chunks.push(c);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'Kein gültiges JSON');
    }
  }

  /** What the players have earned in the other games; the apps get nothing of it. */
  const extras = (req: IncomingMessage): SpidiState => (link && !fromApp(req.headers['user-agent']) ? link.state() : { on: false });

  async function answer(req: IncomingMessage, url: URL): Promise<unknown> {
    const route = `${req.method} ${url.pathname}`;
    switch (route) {
      case 'GET /api/leaderboard': {
        const def = trackById(url.searchParams.get('track') ?? '');
        const discipline = def?.disciplines.find((d) => d === url.searchParams.get('discipline'));
        if (!def || !discipline) throw new HttpError(400, 'Unbekannte Piste oder Disziplin');
        return { entries: board.top(def.id, discipline) };
      }
      case 'GET /api/jumps': {
        const def = trackById(url.searchParams.get('track') ?? '');
        if (!def) throw new HttpError(400, 'Unbekannte Piste');
        return { entries: jumps.top(def.id) };
      }
      case 'GET /api/park':
        return { entries: park.top() };
      case 'GET /api/ghost': {
        const g = board.ghost(url.searchParams.get('id') ?? '');
        if (!g) throw new HttpError(404, 'Kein Ghost vorhanden');
        return g;
      }
      case 'POST /api/runs': {
        const sub = parseSubmission(await change(req));
        if (!sub) throw new HttpError(400, 'Ungültige Fahrt');
        if (verifier.busy) throw new HttpError(503, 'Zu viele Fahrten in Prüfung');
        return { results: await verifier.submit(sub) };
      }
      case 'GET /api/profiles':
        return { enabled: profilesOn, profiles: profilesOn ? profiles.value : [], ...(profilesOn && syncProfiles ? { sync: true } : {}) };
      case 'POST /api/profiles': {
        if (!profilesOn) throw new HttpError(403, 'Profile auf dem Server sind ausgeschaltet');
        const p = parseProfile(await change(req));
        if (!p) throw new HttpError(400, 'Ungültiges Profil');
        const old = profiles.value.find((x) => x.id === p.id), list = profiles.value.filter((x) => x !== old);
        if (list.length >= MAX_PROFILES) throw new HttpError(409, `Höchstens ${MAX_PROFILES} Profile`);
        // used on another device in the meantime: no medal gets lost
        const kept = old ? { ...p, medals: mergeMedals(old.medals, p.medals) } : p;
        profiles.value = [...list, kept];
        profiles.save();
        link?.changed();
        return { profile: kept };
      }
      case 'DELETE /api/profiles': {
        if (!profilesOn) throw new HttpError(403, 'Profile auf dem Server sind ausgeschaltet');
        const { id } = ((await change(req)) ?? {}) as { id?: unknown };
        profiles.value = profiles.value.filter((x) => x.id !== id);
        profiles.save();
        link?.changed();
        return { ok: true };
      }
      case 'GET /api/spidi':
        return extras(req);
      case 'POST /api/spidi/look': {
        const { profile, slot, item } = ((await change(req)) ?? {}) as Record<string, unknown>;
        if (!link || !extras(req).on) throw new HttpError(404, 'Nicht gefunden');
        if (typeof profile !== 'string' || typeof slot !== 'string' || (typeof item !== 'string' && item !== null)) throw new HttpError(400, 'Ungültige Auswahl');
        if (!link.choose(profile, slot, item)) throw new HttpError(403, 'Dieses Extra ist noch nicht verdient');
        return extras(req);
      }
      case 'GET /api/update':
        return updater.info();
      case 'POST /api/update': {
        const { password } = ((await change(req)) ?? {}) as { password?: unknown };
        if (!updater.info().canUpdate) throw new HttpError(403, 'Updates über die Seite sind auf diesem Server nicht eingerichtet');
        if (!updater.allows(password)) throw new HttpError(403, 'Das Passwort stimmt nicht');
        updater.start();
        return updater.info();
      }
      default:
        throw new HttpError(404, 'Nicht gefunden');
    }
  }

  return {
    async handle(req: IncomingMessage, res: ServerResponse, url: URL) {
      let status = 200, body: unknown;
      try {
        body = await answer(req, url);
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        status = e.status;
        body = { error: e.message };
      }
      if (res.destroyed) return;
      // the rest of a refused upload is not read any more
      if (status === 413) res.setHeader('connection', 'close');
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(JSON.stringify(body));
    },

    /** Rides of a network race: the server has simulated them itself. */
    addNetRace(settings: RoomSettings, runs: readonly Run[]) {
      for (const run of runs) {
        const r = run.racer;
        if (!r.finishMs || run.slot.help || run.slot.ace) continue;
        const k = run.sim.skiers[0].trick;
        if (k) {
          park.add({ name: publicName(run.slot.name), points: k.score, trick: k.best?.name, online: true });
          continue;
        }
        if (r.bestJump) jumps.add({ name: publicName(run.slot.name), trackId: settings.trackId, m: r.bestJump, online: true });
        board.add({
          name: publicName(run.slot.name), trackId: settings.trackId, discipline: settings.discipline, ms: r.finishMs, splits: r.splits, missed: r.missed, online: true,
          replay: replayOf(run.sim, 0, run.slot.lane),
        });
      }
    },

    /** The profiles as they are now. */
    profiles: (): readonly Profile[] => (profilesOn ? profiles.value : []),

    /** From now on the hub hears of changed profiles, and the browsers of extras. */
    connect(to: Link) {
      link = to;
    },

    flushSync() {
      board.flush();
      jumps.flush();
      park.flush();
      profiles.flush();
    },
  };
}
