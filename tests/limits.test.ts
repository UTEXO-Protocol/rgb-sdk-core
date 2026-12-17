import {
  InvalidParamsError,
  MAX_EXPIRATION_SECONDS,
  MAX_TRANSPORT_ENDPOINTS,
  ValidationError,
  isEngineError,
  validateReceiveExpiration,
  validateSendExpiration,
  validateTransportEndpoints,
} from '../dist/index.mjs';

const now = 1_800_000_000;

const errorOf = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
};

const expectInvalid = (fn: () => unknown, field = 'expirationTimestamp') => {
  const error = errorOf(fn);
  expect(error).toBeInstanceOf(InvalidParamsError);
  expect(error).toBeInstanceOf(ValidationError);
  expect(error).toMatchObject({ code: 'INVALID_PARAMS', field });
  expect(isEngineError(error, 'INVALID_PARAMS')).toBe(true);
};

describe('rgb-lib limits', () => {
  it('match rgb-lib 0.3.0-beta.8', () => {
    expect(MAX_TRANSPORT_ENDPOINTS).toBe(1);
    expect(MAX_EXPIRATION_SECONDS).toBe(315_360_000);
  });
});

describe('validateTransportEndpoints', () => {
  it('accepts none or one endpoint', () => {
    expect(() => validateTransportEndpoints([])).not.toThrow();
    expect(() =>
      validateTransportEndpoints(['rpcs://proxy.example/json-rpc'])
    ).not.toThrow();
  });

  it.each([
    ['two endpoints', ['rpcs://a/json-rpc', 'rpcs://b/json-rpc']],
    ['an empty string', ['']],
    ['a non-string', [1]],
    ['a non-array', 'rpcs://a/json-rpc'],
  ])('rejects %s', (_label, value) => {
    expectInvalid(
      () => validateTransportEndpoints(value),
      'transportEndpoints'
    );
  });
});

describe('validateReceiveExpiration', () => {
  it.each([now, now + 1, now + MAX_EXPIRATION_SECONDS])('accepts %p', (t) => {
    expect(() => validateReceiveExpiration(t, now)).not.toThrow();
  });

  it.each([
    now - 1,
    now + MAX_EXPIRATION_SECONDS + 1,
    1.5,
    -1,
    Number.NaN,
    '1800000100' as unknown as number,
  ])('rejects %p', (t) => {
    expectInvalid(() => validateReceiveExpiration(t, now));
  });

  it('uses the local clock by default', () => {
    expectInvalid(() => validateReceiveExpiration(1));
    expect(() =>
      validateReceiveExpiration(Math.floor(Date.now() / 1000) + 3600)
    ).not.toThrow();
  });
});

describe('validateSendExpiration', () => {
  const invoice = now + 3600;

  it('accepts 5 minutes from now up to 10 minutes before the earliest invoice', () => {
    expect(() =>
      validateSendExpiration(now + 300, { now, invoiceExpirations: [invoice] })
    ).not.toThrow();
    expect(() =>
      validateSendExpiration(invoice - 600, {
        now,
        invoiceExpirations: [invoice, invoice + 100, null],
      })
    ).not.toThrow();
  });

  it('accepts up to ten years without invoice expiries or for a donation', () => {
    expect(() =>
      validateSendExpiration(now + MAX_EXPIRATION_SECONDS, { now })
    ).not.toThrow();
    expect(() =>
      validateSendExpiration(invoice, {
        now,
        donation: true,
        invoiceExpirations: [invoice],
      })
    ).not.toThrow();
  });

  it.each([
    ['too soon', now + 299, {}],
    ['too far', now + MAX_EXPIRATION_SECONDS + 1, {}],
    [
      'too close to an invoice',
      invoice - 599,
      { invoiceExpirations: [invoice] },
    ],
    [
      'too close to the earliest invoice',
      invoice - 600,
      { invoiceExpirations: [invoice + 100, invoice - 1] },
    ],
    ['an expired invoice', now + 300, { invoiceExpirations: [now] }],
    [
      'an expired invoice in a donation',
      now + 300,
      { donation: true, invoiceExpirations: [now - 1] },
    ],
    ['a fraction', now + 300.5, {}],
  ])('rejects %s', (_label, t, context) => {
    expectInvalid(() => validateSendExpiration(t, { now, ...context }));
  });
});
