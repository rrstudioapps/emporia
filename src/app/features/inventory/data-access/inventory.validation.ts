import { AdjustMode, AdjustReason, ADJUST_MODES, ADJUST_REASONS, INVENTORY_LIMITS } from './inventory.models';

/**
 * Shape rules of a correction, shared by the dialog and the mock (which applies them like a server).
 * Returns the message of the first error, or null if fine. It does not know the current stock:
 * "cannot go below zero" is checked by whoever has the data.
 */
export function validateAdjustment(input: {
  mode: AdjustMode;
  quantity: number;
  reason: AdjustReason;
  note: string;
}): string | null {
  if (!ADJUST_MODES.some((m) => m.value === input.mode)) return 'Choose Add, Remove or Set to.';
  if (!Number.isInteger(input.quantity)) return 'Enter a whole number of units.';
  const min = input.mode === 'set' ? 0 : 1;
  if (input.quantity < min)
    return input.mode === 'set' ? "The stock can't be negative." : 'Enter a quantity greater than zero.';
  if (input.quantity > INVENTORY_LIMITS.quantityMax)
    return `Use at most ${INVENTORY_LIMITS.quantityMax.toLocaleString('en-US')} units.`;
  if (!ADJUST_REASONS.some((r) => r.value === input.reason)) return 'Choose a reason.';
  if (input.note.length > INVENTORY_LIMITS.noteMax) return `Use at most ${INVENTORY_LIMITS.noteMax} characters in the note.`;
  return null;
}
