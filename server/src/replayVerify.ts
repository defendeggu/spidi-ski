import { startLane, TIME_TOLERANCE, encodeInputs, verifyRace, type CleanSubmission, type Sim, type SubmitResult } from '@spidi-ski/shared';
import type { JumpBoard } from './jumpBoard';
import type { Leaderboard } from './leaderboard';

/** races waiting to be checked; more are refused */
const MAX_QUEUE = 10;

/**
 * Checks submitted races one after another (concept 6.3) in small pieces, so running network races do
 * not notice. Only the time the server works out itself gets onto the leaderboard.
 */
export class ReplayVerifier {
  private waiting = 0;
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly board: Leaderboard,
    private readonly jumps: JumpBoard,
  ) {}

  get busy() {
    return this.waiting >= MAX_QUEUE;
  }

  submit(sub: CleanSubmission): Promise<SubmitResult[]> {
    this.waiting++;
    const job = this.last.then(async () => {
      try {
        return this.enter(sub, await ride(sub));
      } finally {
        this.waiting--;
      }
    });
    // one broken job must not stop the queue
    this.last = job.catch(() => {});
    return job;
  }

  private enter(sub: CleanSubmission, sim: Sim): SubmitResult[] {
    const results: SubmitResult[] = [];
    // fastest first: the place must still be right when the others are entered
    const order = sub.runs.map((_, i) => i).sort((a, b) => sim.racers[a].finishMs - sim.racers[b].finishMs);
    for (const i of order) results[i] = this.enterOne(sub, sim, i);
    return results;
  }

  private enterOne(sub: CleanSubmission, sim: Sim, i: number): SubmitResult {
    const run = sub.runs[i], r = sim.racers[i];
    const none = (error: string): SubmitResult => ({ rank: 0, id: '', error });
    if (run.bot) return none('Computergegner');
    if (run.help) return none('Mit Hilfe gefahren');
    if (!r.finishMs) return none('Nicht im Ziel');
    if (Math.abs(r.finishMs - run.ms) > TIME_TOLERANCE) return none('Die Zeit passt nicht zur Fahrt');
    const entry = this.board.add({
      name: run.name, trackId: sub.trackId, discipline: sub.discipline, ms: r.finishMs, splits: r.splits, missed: r.missed, online: false,
      // the log of the simulation: with the slipstream it really had, cut at the finish
      replay: { lane: startLane(i, sub.runs.length), inputs: encodeInputs(sim.logs[i].slice(0, r.endTicks)) },
    });
    // the length comes from the server's own ride, too
    return r.bestJump ? { ...entry, jump: this.jumps.add({ name: run.name, trackId: sub.trackId, m: r.bestJump, online: false }) } : entry;
  }
}

async function ride(sub: CleanSubmission) {
  const g = verifyRace(sub);
  for (;;) {
    const step = g.next();
    if (step.done) return step.value;
    await new Promise((r) => setImmediate(r));
  }
}
