import { EV, RACE, RACE_EV, type RacerState, type SkierState, type TrickState } from '@spidi-ski/shared';
import { audio } from '../audio/audio';
import { rumble } from '../input/input';
import { formatDiff, type BestTime } from '../ui/bestTimes';
import { formatPoints } from '../ui/parkRuns';
import { formatTime, type Hud } from '../ui/hud';

/** What the feedback of one player needs to know. */
export interface FeedbackTarget {
  hud: Hud;
  pad: number | null;
  /** plays the shared sounds (countdown) */
  first: boolean;
}

/** Sounds and HUD for countdown, gates, splits and finish. `tail` is added to the finish message; `hurt`: out because of too many falls. */
export function raceFeedback(p: FeedbackTarget, r: RacerState, gates: number, best: BestTime | null, ev: number, now: number, tail: string, hurt = false) {
  // sounds only once in splitscreen for the shared countdown
  if (p.first && ev & RACE_EV.beep) audio.beep();
  if (p.first && ev & RACE_EV.go) audio.beep(true);
  if (ev & (RACE_EV.gate | RACE_EV.miss)) p.hud.setGates(r.nextGate - r.missed, gates, r.missed);
  if (ev & RACE_EV.gate) audio.gate();
  if (ev & RACE_EV.miss) {
    audio.miss();
    p.hud.message(`Tor verpasst! +${RACE.gatePenaltyMs / 1000} s`, now, 2);
    rumble(p.pad, 0.6, 0.2, 250);
  }
  if (ev & RACE_EV.hook) p.hud.message(ev & RACE_EV.miss ? `Eingefädelt! Tor verpasst, +${RACE.gatePenaltyMs / 1000} s` : 'Eingefädelt!', now, 2);
  if (ev & RACE_EV.brush) {
    audio.brush();
    rumble(p.pad, 0.4, 0.3, 120);
    if (!(ev & RACE_EV.miss)) p.hud.message('Stange gestreift', now, 1);
  }
  if (ev & RACE_EV.split) {
    const k = r.splits.length - 1;
    const t = r.splits[k];
    const ref = best?.splits[k];
    audio.split();
    p.hud.showSplit(formatTime(t / 1000, true), ref ? formatDiff(t - ref) : null, ref ? t < ref : false, now);
  }
  if (ev & RACE_EV.dnf) {
    audio.miss();
    p.hud.message(hurt ? 'Sturz Nummer 3! Die Rettung kommt …' : 'Zeit abgelaufen – nicht im Ziel', now, 0);
  }
  if (ev & RACE_EV.finish) {
    audio.finish();
    const diff = best ? `  ${formatDiff(r.finishMs - best.ms)}` : '';
    p.hud.message(`Im Ziel! ${formatTime(r.finishMs / 1000, true)}${diff}${tail}`, now, 0);
  }
}

/** Fun park: scored tricks, rails and the points at the finish. */
export function parkFeedback(p: FeedbackTarget, k: TrickState, ev: number, finish: boolean, now: number) {
  if (ev & EV.rail) {
    audio.brush();
    rumble(p.pad, 0.2, 0.4, 150);
  }
  if (ev & EV.trick && k.last) {
    p.hud.showTrick(formatPoints(k.last.points), k.last.clean ? k.last.name : `${k.last.name} · wacklig`, now);
    // a plain jump is no reason to celebrate
    if (k.last.points >= 100) audio.split();
  }
  if (finish) p.hud.message(`Im Ziel! ${formatPoints(k.score)} Punkte`, now, 0);
}

/** Sounds, vibration and messages from the skier physics. `best`: longest jump of this run so far (m). */
export function skierFeedback(p: FeedbackTarget, sk: SkierState, ev: number, speed: number, now: number, best: number) {
  if (ev & EV.push) audio.push();
  if (ev & (EV.jump | EV.hop)) audio.jump();
  if (ev & EV.start) audio.jump();
  if (ev & EV.measured) p.hud.showJump(sk.jumpM, sk.jumpM >= best, now);
  if (ev & EV.jump) p.hud.message('Pre-Jump!', now, 1);
  if (ev & EV.bump) {
    p.hud.message(ev & EV.crash ? 'Zusammenstoss!' : 'Gerempelt!', now, 1.2);
    if (!(ev & EV.crash)) {
      audio.brush();
      rumble(p.pad, 0.5, 0.4, 140);
    }
  }
  if (ev & EV.crash) {
    audio.crash();
    rumble(p.pad, 1, 0.8, 400);
  } else if (ev & EV.land) {
    audio.land(sk.lastImpact);
    if (sk.lastImpact > 3) rumble(p.pad, Math.min(1, sk.lastImpact / 10), 0.3, 120);
  }
  if (ev & EV.net) {
    audio.net();
    rumble(p.pad, 0.8, 0.5, 200);
  }
  if (sk.slip > 0.4 && sk.grounded && speed > 8) rumble(p.pad, 0, sk.slip * 0.4, 60);
}
