/**
 * Reasons that can stop "Continue". Systems raise them through ctx.interrupt();
 * the engine stops only for reasons enabled in world.settings.interrupts.
 *
 * To add a reason: append it here, add its default in balance/time.json
 * (continue.defaultInterrupts) and its label key `interrupt.<reason>` in i18n.
 * Old saves get the default through a save migration.
 */
export const INTERRUPT_REASONS = ['importantMessage', 'decision', 'matchday', 'deadline'] as const;

export type InterruptReason = (typeof INTERRUPT_REASONS)[number];

export type InterruptSettings = Record<InterruptReason, boolean>;

/** Why a Continue call stopped. 'maxDays' = safety cap from balance/time.json. */
export type StopReason = InterruptReason | 'maxDays';

export interface RaisedInterrupt {
  reason: InterruptReason;
  /** Optional reference (message id, agenda entry id...) for the UI to focus on. */
  refId?: string;
}
