import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseUpdateStatus, type ServerUpdate, type UpdateStatus } from '@spidi-ski/shared';
import { version } from '../package.json';

/** shorter passwords do not switch the update on */
export const MIN_PASSWORD = 8;

export interface UpdateOptions {
  /** the button in the credits needs it; empty: no update from the page */
  password?: string;
  /** folder in which the helper on the host reports (read-only for the server) */
  statusDir?: string;
}

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * Update of the Docker version from the credits (concept M16). The server cannot replace itself and gets no
 * access to Docker: it only leaves a request in its data folder. A helper on the host
 * (scripts/update-docker.sh) notices it, decides itself what to install and reports in `statusDir`.
 */
export class ServerUpdater {
  private readonly request: string;

  constructor(dataDir: string, private readonly opts: UpdateOptions = {}) {
    this.request = join(dataDir, 'update-request');
  }

  private report(): UpdateStatus | null {
    if (!this.opts.statusDir) return null;
    try {
      return parseUpdateStatus(JSON.parse(readFileSync(join(this.opts.statusDir, 'status.json'), 'utf8')));
    } catch {
      return null;
    }
  }

  info(): ServerUpdate {
    const report = this.report();
    const canUpdate = (this.opts.password?.length ?? 0) >= MIN_PASSWORD && !!report;
    // who may not update from here does not need to know more
    if (!canUpdate) return { current: version, canUpdate, status: null };
    const waiting = existsSync(this.request);
    return { current: version, canUpdate, status: waiting ? { state: 'waiting', version: '', text: '' } : report };
  }

  allows(password: unknown) {
    const own = this.opts.password ?? '';
    // digests have the same length, so the comparison tells nothing about the password
    return own.length >= MIN_PASSWORD && typeof password === 'string' && timingSafeEqual(digest(password), digest(own));
  }

  /** Asks the helper for the newest version. The request carries no content: the helper would not believe it anyway. */
  start() {
    writeFileSync(this.request, '');
  }
}
