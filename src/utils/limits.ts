/**
 * rgb-lib limits on invoices and outgoing transfers, checked before any
 * engine call so a value rgb-lib would refuse is an `INVALID_PARAMS` error
 * with the field, not a runtime error after connecting. The values follow
 * rgb-lib 0.3.0-beta.8.
 */

import { ValidationError } from '../errors';

/** At most one transport endpoint per invoice (rgb-lib `MAX_TRANSPORT_ENDPOINTS`). */
export const MAX_TRANSPORT_ENDPOINTS = 1;

/** Farthest expiry, from now: ten 365-day years (rgb-lib `MAX_EXPIRATION_SECS`). */
export const MAX_EXPIRATION_SECONDS = 10 * 365 * 24 * 60 * 60;

/** An outgoing transfer must expire at least this long from now (rgb-lib proxy clock skew margin). */
const SEND_MIN_LEAD_SECONDS = 300;

/** ...and at least this long before the earliest invoice it pays (rgb-lib `INVOICE_EXPIRATION_MARGIN_SECS`). */
const INVOICE_MARGIN_SECONDS = 600;

/**
 * An invalid input value or combination: code `INVALID_PARAMS`, `field`
 * names the input. A `ValidationError` with the {@link EngineError} shape
 * (`operation` and `protocol` are `undefined`), like `InvalidAmountError`.
 */
export class InvalidParamsError extends ValidationError {
  readonly operation: string | undefined = undefined;
  readonly protocol: undefined = undefined;

  constructor(message: string, field: string) {
    super(message, field, 'INVALID_PARAMS');
    this.name = 'InvalidParamsError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

function timestamp(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new InvalidParamsError(
      `${field} must be a Unix timestamp in seconds (a non-negative integer)`,
      field
    );
  }
  return value as number;
}

/**
 * Checks `InvoiceRequest.transportEndpoints`: an array of non-empty strings,
 * at most {@link MAX_TRANSPORT_ENDPOINTS}. Throws {@link InvalidParamsError}.
 */
export function validateTransportEndpoints(
  endpoints: unknown,
  field: string = 'transportEndpoints'
): asserts endpoints is string[] {
  if (!Array.isArray(endpoints)) {
    throw new InvalidParamsError(`${field} must be an array`, field);
  }
  if (endpoints.some((e) => typeof e !== 'string' || e.length === 0)) {
    throw new InvalidParamsError(`${field} must hold non-empty strings`, field);
  }
  if (endpoints.length > MAX_TRANSPORT_ENDPOINTS) {
    throw new InvalidParamsError(
      `rgb-lib takes at most ${MAX_TRANSPORT_ENDPOINTS} transport endpoint per invoice; got ${endpoints.length}`,
      field
    );
  }
}

/**
 * Checks the expiry of an invoice (`InvoiceRequest.expirationTimestamp`), as
 * rgb-lib does: `now ≤ t ≤ now + MAX_EXPIRATION_SECONDS`, in Unix seconds.
 * Throws {@link InvalidParamsError}.
 *
 * @param now Unix seconds; defaults to the local clock.
 */
export function validateReceiveExpiration(
  expirationTimestamp: number,
  now: number = nowSeconds(),
  field: string = 'expirationTimestamp'
): void {
  const t = timestamp(expirationTimestamp, field);
  if (t < now || t > now + MAX_EXPIRATION_SECONDS) {
    throw new InvalidParamsError(
      `${field} must be between now (${now}) and ten years from now (${now + MAX_EXPIRATION_SECONDS}); got ${t}`,
      field
    );
  }
}

/** Options of {@link validateSendExpiration}. */
export interface SendExpirationContext {
  /**
   * Expiry of every invoice the send pays (Unix seconds; `null` or
   * `undefined` for an invoice without one).
   */
  invoiceExpirations?: readonly (number | null | undefined)[];
  /** A donation is not bound by the invoices' expiry. Default `false`. */
  donation?: boolean;
  /** Unix seconds; defaults to the local clock. */
  now?: number;
}

/**
 * Checks the expiry of an outgoing transfer
 * (`OnchainSendBatchRequestModel.expirationTimestamp`), as rgb-lib does:
 * - at least 5 minutes and at most {@link MAX_EXPIRATION_SECONDS} from now;
 * - unless `donation`, at least 10 minutes before the earliest invoice
 *   expiry, so the transaction can only be released while every recipient
 *   still waits for it.
 *
 * Every invoice must also not have expired. Throws {@link InvalidParamsError}.
 */
export function validateSendExpiration(
  expirationTimestamp: number,
  context: SendExpirationContext = {},
  field: string = 'expirationTimestamp'
): void {
  const now = context.now ?? nowSeconds();
  const t = timestamp(expirationTimestamp, field);
  if (t < now + SEND_MIN_LEAD_SECONDS || t > now + MAX_EXPIRATION_SECONDS) {
    throw new InvalidParamsError(
      `${field} must be at least ${SEND_MIN_LEAD_SECONDS} s and at most ten years from now (${now}); got ${t}`,
      field
    );
  }
  const invoices = (context.invoiceExpirations ?? []).filter(
    (e): e is number => e !== null && e !== undefined
  );
  if (invoices.some((e) => e <= now)) {
    throw new InvalidParamsError('An invoice of the send has expired', field);
  }
  if (context.donation || invoices.length === 0) return;
  const earliest = Math.min(...invoices);
  if (t > earliest - INVOICE_MARGIN_SECONDS) {
    throw new InvalidParamsError(
      `${field} must be at least ${INVOICE_MARGIN_SECONDS} s before the earliest invoice expiry (${earliest}); got ${t}`,
      field
    );
  }
}
