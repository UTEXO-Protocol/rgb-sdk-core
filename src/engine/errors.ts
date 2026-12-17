/**
 * Engine errors, checked by shape rather than by class.
 *
 * An app can end up with two copies of core (or of an engine package), and
 * then `instanceof` fails across them. Every engine error therefore carries
 * own `code`, `operation` and `protocol` properties, and code across packages
 * checks them with `isEngineError()`.
 *
 * Not to be confused with core's older `WalletError` class, which has no
 * `operation` or `protocol`.
 */

import { SDKError } from '../errors';
import type {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- doc link
  AddressReuseOptions,
  WalletProtocol,
} from '../types/engine-model';

/** Codes with the same meaning in every engine. Engines may add their own. */
export type SharedEngineErrorCode =
  /** The engine implements a contract version the caller does not accept. */
  | 'ENGINE_CONTRACT_MISMATCH'
  /** A valid input or operation this engine, build or wallet cannot perform. */
  | 'UNSUPPORTED_CAPABILITY'
  /** An invalid input value or combination. */
  | 'INVALID_PARAMS'
  /**
   * An amount that is not a valid integer for its field: an RGB amount
   * outside 0..u64::MAX, an issuance whose total is above u64::MAX, or a sat
   * amount or other u64 integer input out of its range
   * (`InvalidAmountError`). Other invalid inputs are `INVALID_PARAMS`.
   */
  | 'INVALID_AMOUNT'
  /** The call is not allowed in the current lifecycle state. */
  | 'WALLET_INVALID_STATE'
  /**
   * The wallet, or the backup being restored, was created with another value
   * of a setting that cannot change (rgb-lib `WalletSettingMismatch`). The
   * error is a {@link WalletSettingMismatchError}: `setting`, `expected`,
   * `provided`. See {@link AddressReuseOptions} for the address reuse rule.
   */
  | 'WALLET_SETTING_MISMATCH'
  | 'WALLET_NOT_INITIALIZED'
  | 'WALLET_OFFLINE'
  | 'WALLET_DISPOSED';

export interface EngineError {
  readonly code: string;
  readonly message: string;
  /** Public operation name, e.g. `sendBtc`; `undefined` if not tied to one. */
  readonly operation: string | undefined;
  readonly protocol: WalletProtocol | undefined;
  readonly cause?: unknown;
}

/**
 * `WALLET_SETTING_MISMATCH`: a setting given when opening or restoring a
 * wallet differs from the one the wallet (or its backup) was created with.
 * The details are own properties, like the rest of the engine error shape.
 */
export interface WalletSettingMismatchError extends EngineError {
  readonly code: 'WALLET_SETTING_MISMATCH';
  /**
   * The engine's option name when it has one (`reuseAddresses`,
   * `reuseColoredAddresses`); otherwise the runtime's setting name as it
   * reports it (rgb-lib: the snake_case field, e.g. `supported_schemas`).
   */
  readonly setting: string;
  /** Value the wallet or backup was created with, as text (`"false"`). */
  readonly expected: string;
  /** Value the caller passed, as text (`"true"`). */
  readonly provided: string;
}

const PROTOCOLS: readonly (WalletProtocol | undefined)[] = [
  'RGB_L1',
  'RGB_LN',
  undefined,
];

/**
 * True for any engine error, from any copy of core or an engine package.
 * With `code`, also requires that code.
 */
export function isEngineError(
  value: unknown,
  code?: string
): value is EngineError {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.code !== 'string' || typeof v.message !== 'string') return false;
  if (!('operation' in v) || !('protocol' in v)) return false;
  if (v.operation !== undefined && typeof v.operation !== 'string')
    return false;
  if (!PROTOCOLS.includes(v.protocol as WalletProtocol | undefined))
    return false;
  return code === undefined || v.code === code;
}

/**
 * The {@link WalletSettingMismatchError} in `value` or in its `cause` chain
 * (an engine may wrap it, e.g. in a failed restore), or `undefined`.
 */
export function findWalletSettingMismatch(
  value: unknown
): WalletSettingMismatchError | undefined {
  let current = value;
  for (let depth = 0; depth < 8 && current != null; depth += 1) {
    if (isEngineError(current, 'WALLET_SETTING_MISMATCH')) {
      const v = current as unknown as Record<string, unknown>;
      if (
        typeof v.setting === 'string' &&
        typeof v.expected === 'string' &&
        typeof v.provided === 'string'
      )
        return current as WalletSettingMismatchError;
    }
    current =
      typeof current === 'object'
        ? (current as { cause?: unknown }).cause
        : undefined;
  }
  return undefined;
}

/** Raised by `assertEngineContract()`; also a valid `EngineError`. */
export class EngineContractError extends SDKError implements EngineError {
  readonly operation = 'contractCheck';
  readonly protocol: WalletProtocol | undefined;

  constructor(
    message: string,
    readonly contractVersion: unknown,
    protocol: WalletProtocol | undefined
  ) {
    super(message, 'ENGINE_CONTRACT_MISMATCH');
    this.protocol = protocol;
    this.name = 'EngineContractError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Checks an engine's embedded `contractVersion` against the versions the
 * caller accepts (exact match). Reads only `contractVersion` and `protocol`;
 * call it before `init()`, so a mismatch never opens wallet state.
 */
export function assertEngineContract(
  engine: unknown,
  accepted: readonly string[]
): asserts engine is { readonly contractVersion: string } {
  const e =
    typeof engine === 'object' && engine !== null
      ? (engine as Record<string, unknown>)
      : undefined;
  const version = e?.contractVersion;
  const protocol = PROTOCOLS.includes(e?.protocol as WalletProtocol)
    ? (e?.protocol as WalletProtocol | undefined)
    : undefined;
  if (typeof version !== 'string') {
    throw new EngineContractError(
      'The engine does not declare a contractVersion',
      version,
      protocol
    );
  }
  if (!accepted.includes(version)) {
    throw new EngineContractError(
      `Engine contract ${version} is not accepted; expected one of: ${accepted.join(', ')}`,
      version,
      protocol
    );
  }
}
