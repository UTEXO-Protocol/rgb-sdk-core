import {
  InvalidAmountError,
  ValidationError,
  U64_MAX,
  isEngineError,
  normalizeAmount,
  normalizeIssuanceAmounts,
} from '../dist/index.mjs';

const errorOf = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
};

describe('normalizeAmount', () => {
  it('is u64::MAX', () => {
    expect(U64_MAX).toBe(2n ** 64n - 1n);
  });

  it.each([
    [0, 0n],
    [1, 1n],
    [Number.MAX_SAFE_INTEGER, 9007199254740991n],
    [-0, 0n],
    [0n, 0n],
    [2n ** 53n + 1n, 9007199254740993n],
    [U64_MAX, U64_MAX],
    ['0', 0n],
    ['9007199254740993', 9007199254740993n],
    ['18446744073709551615', U64_MAX],
  ])('accepts %p', (input, expected) => {
    expect(normalizeAmount(input as number | bigint | string)).toBe(expected);
  });

  it.each([
    ['an unsafe number', Number.MAX_SAFE_INTEGER + 1],
    ['a fraction', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['a negative number', -1],
    ['a negative bigint', -1n],
    ['a bigint above u64::MAX', U64_MAX + 1n],
    ['a string above u64::MAX', '18446744073709551616'],
    ['an empty string', ''],
    ['a signed string', '+1'],
    ['a negative string', '-1'],
    ['leading zeros', '01'],
    ['spaces', ' 1'],
    ['an exponent', '1e3'],
    ['hex', '0x10'],
    ['a decimal point', '1.0'],
    ['null', null],
    ['undefined', undefined],
    ['an object', {}],
  ])('rejects %s with INVALID_AMOUNT', (_label, input) => {
    const error = errorOf(() =>
      normalizeAmount(input as unknown as number, 'amounts[2]')
    );
    expect(error).toBeInstanceOf(InvalidAmountError);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error).toMatchObject({
      code: 'INVALID_AMOUNT',
      field: 'amounts[2]',
    });
    expect(isEngineError(error, 'INVALID_AMOUNT')).toBe(true);
  });

  it('names the field `amount` by default', () => {
    expect(errorOf(() => normalizeAmount(-1))).toMatchObject({
      field: 'amount',
    });
  });
});

describe('normalizeIssuanceAmounts', () => {
  it('normalizes every element', () => {
    expect(normalizeIssuanceAmounts([1, 2n, '3'])).toEqual([1n, 2n, 3n]);
    expect(normalizeIssuanceAmounts([])).toEqual([]);
  });

  it('accepts a total of exactly u64::MAX', () => {
    expect(normalizeIssuanceAmounts([U64_MAX - 5n, 5])).toEqual([
      U64_MAX - 5n,
      5n,
    ]);
  });

  it('rejects a total above u64::MAX', () => {
    expect(
      errorOf(() => normalizeIssuanceAmounts([U64_MAX, 1], 'inflationAmounts'))
    ).toMatchObject({ code: 'INVALID_AMOUNT', field: 'inflationAmounts' });
  });

  it('reports the index of a bad element', () => {
    expect(errorOf(() => normalizeIssuanceAmounts([1, '1.5']))).toMatchObject({
      code: 'INVALID_AMOUNT',
      field: 'amounts[1]',
    });
  });

  it('rejects a hole in a sparse array', () => {
    // eslint-disable-next-line no-sparse-arrays
    const sparse = [1, , 2] as unknown as number[];
    expect(errorOf(() => normalizeIssuanceAmounts(sparse))).toMatchObject({
      code: 'INVALID_AMOUNT',
      field: 'amounts[1]',
    });
  });

  it('rejects a non-array', () => {
    expect(
      errorOf(() => normalizeIssuanceAmounts('1' as unknown as string[]))
    ).toMatchObject({ code: 'INVALID_AMOUNT', field: 'amounts' });
  });
});
