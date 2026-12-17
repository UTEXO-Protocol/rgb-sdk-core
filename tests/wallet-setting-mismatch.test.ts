import { findWalletSettingMismatch, isEngineError } from '../dist/index.mjs';

const mismatch = {
  code: 'WALLET_SETTING_MISMATCH',
  message: 'reuseAddresses: the wallet was created with false',
  operation: 'unlock',
  protocol: 'RGB_L1',
  setting: 'reuseAddresses',
  expected: 'false',
  provided: 'true',
};

describe('findWalletSettingMismatch', () => {
  it('returns the error itself', () => {
    expect(findWalletSettingMismatch(mismatch)).toBe(mismatch);
    expect(isEngineError(mismatch, 'WALLET_SETTING_MISMATCH')).toBe(true);
  });

  it('finds it in the cause chain of a wrapping error', () => {
    const restore = Object.assign(new Error('restore rolled back'), {
      code: 'RESTORE_ROLLED_BACK',
      operation: 'restoreFromVss',
      protocol: 'RGB_L1',
      cause: new Error('outer', { cause: mismatch }),
    });
    expect(findWalletSettingMismatch(restore)).toBe(mismatch);
  });

  it.each([
    ['another code', { ...mismatch, code: 'INVALID_PARAMS' }],
    ['a missing detail', { ...mismatch, provided: undefined }],
    ['a non-string detail', { ...mismatch, expected: false }],
    [
      'no engine error shape',
      { code: 'WALLET_SETTING_MISMATCH', message: 'x' },
    ],
    ['null', null],
    ['a string', 'WALLET_SETTING_MISMATCH'],
  ])('is undefined for %s', (_label, value) => {
    expect(findWalletSettingMismatch(value)).toBeUndefined();
  });

  it('stops on a cyclic cause chain', () => {
    const a: { cause?: unknown } = {};
    a.cause = a;
    expect(findWalletSettingMismatch(a)).toBeUndefined();
  });
});
