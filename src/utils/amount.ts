/**
 * RGB amounts: one input type, one normaliser to `bigint`.
 *
 * rgb-lib counts every RGB amount in u64 base units. Core returns them as
 * `bigint` and accepts `number | bigint | string`, as rgb-lib-wasm,
 * rgb-lib-nodejs and wdk-wallet-rgb do. Engines normalise every input amount
 * with {@link normalizeAmount} before any engine call, so an amount the
 * runtime would truncate or wrap never reaches it.
 */

import { ValidationError } from '../errors';
import type { AmountInput } from '../types/wallet-model';

/** u64::MAX, the largest RGB amount: 18446744073709551615. */
export const U64_MAX = 18446744073709551615n;

const DECIMAL = /^(0|[1-9][0-9]*)$/;

/**
 * An amount that is not a valid integer for its field: an RGB amount that is
 * not a u64, an issuance whose total is above u64::MAX, or a sat amount or
 * other u64 integer input out of range (engines raise it for those too).
 * Code `INVALID_AMOUNT`; `field` names the input. It has the
 * {@link EngineError} shape (`operation` and `protocol` are `undefined`), so
 * `isEngineError(e, 'INVALID_AMOUNT')` is true for it.
 */
export class InvalidAmountError extends ValidationError {
  readonly operation: string | undefined = undefined;
  readonly protocol: undefined = undefined;

  constructor(message: string, field: string) {
    super(message, field, 'INVALID_AMOUNT');
    this.name = 'InvalidAmountError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

function describe(value: unknown): string {
  if (typeof value === 'bigint') return `${value}n`;
  if (typeof value === 'string') return JSON.stringify(value);
  return String(value);
}

/**
 * Converts an RGB amount to `bigint`. Accepts:
 * - a `number` that is a safe integer (`Number.isSafeInteger`);
 * - a `bigint`;
 * - a `string` of decimal base units without sign, spaces, exponent or
 *   leading zeros (`"0"`, `"18446744073709551615"`).
 *
 * Throws {@link InvalidAmountError} (code `INVALID_AMOUNT`) for anything
 * else, for a negative value and for a value above {@link U64_MAX}. Zero is
 * accepted: whether an operation allows it is the operation's rule.
 *
 * @param field name of the input, reported as the error's `field`.
 */
export function normalizeAmount(
  value: AmountInput,
  field: string = 'amount'
): bigint {
  let result: bigint;
  if (typeof value === 'bigint') {
    result = value;
  } else if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new InvalidAmountError(
        `${field} must be a safe integer number, a bigint or a decimal string; got ${describe(value)}`,
        field
      );
    }
    result = BigInt(value);
  } else if (typeof value === 'string') {
    if (!DECIMAL.test(value)) {
      throw new InvalidAmountError(
        `${field} must be a decimal integer string without sign or leading zeros; got ${describe(value)}`,
        field
      );
    }
    result = BigInt(value);
  } else {
    throw new InvalidAmountError(
      `${field} must be a number, a bigint or a decimal string; got ${typeof value}`,
      field
    );
  }
  if (result < 0n) {
    throw new InvalidAmountError(
      `${field} must not be negative; got ${describe(value)}`,
      field
    );
  }
  if (result > U64_MAX) {
    throw new InvalidAmountError(
      `${field} must be at most u64::MAX (${U64_MAX}); got ${describe(value)}`,
      field
    );
  }
  return result;
}

/**
 * Normalises the amounts of one issuance (`amounts`, `inflationAmounts`) with
 * {@link normalizeAmount}, element by element (`field[i]` in errors), and
 * checks that their total is at most {@link U64_MAX}. Throws
 * {@link InvalidAmountError} with `field` for a total above it or a value
 * that is not an array.
 */
export function normalizeIssuanceAmounts(
  amounts: readonly AmountInput[],
  field: string = 'amounts'
): bigint[] {
  if (!Array.isArray(amounts)) {
    throw new InvalidAmountError(`${field} must be an array`, field);
  }
  // By index, not map(): map() skips the holes of a sparse array ([1, , 2]).
  const result: bigint[] = [];
  for (let i = 0; i < amounts.length; i += 1) {
    result.push(normalizeAmount(amounts[i], `${field}[${i}]`));
  }
  const total = result.reduce((sum, a) => sum + a, 0n);
  if (total > U64_MAX) {
    throw new InvalidAmountError(
      `The total of ${field} (${total}) is above u64::MAX (${U64_MAX})`,
      field
    );
  }
  return result;
}
