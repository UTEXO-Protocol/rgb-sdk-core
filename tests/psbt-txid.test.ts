import { getPsbtTxid, ValidationError } from '../dist/index.mjs';

// The global map of a PSBT that rgb-lib built on regtest for a BTC send. The
// txid was computed separately, with Python's hashlib.
const PSBT =
  'cHNidP8BAIkCAAAAAYIohX/32LENWP3OnIY+p1ATpqbt9xvk3HeE/+kNCxWmBgAAAAD9////AhAnAAAAAAAAIlEgrq5G7rDmZec8fIczcBeD0z/PYF2oVb/OBXQ7fRZhzZzslfUFAAAAACJRIGRAZc4LIRmYx7LWMtqLAdN/N+43kf5VH1tyWrttWsocBwEAAAA=';
const TXID = '4c262e9e5852d9b4657416690d38e94aec7978fe4eae0554abbb64dbc0f3cbfd';

const bytes = () => Buffer.from(PSBT, 'base64');
const encode = (b: Buffer) => b.toString('base64');

describe('getPsbtTxid', () => {
  it('returns the txid', () => {
    expect(getPsbtTxid(PSBT)).toBe(TXID);
  });

  it('ignores what follows the global map, so signatures do not change it', () => {
    for (const extra of [[0x00], [1, 2], [1, 2, 3]])
      expect(
        getPsbtTxid(encode(Buffer.concat([bytes(), Buffer.from(extra)])))
      ).toBe(TXID);
  });

  it('works without Buffer and atob', () => {
    const g = globalThis as Record<string, unknown>;
    const saved = { Buffer: g.Buffer, atob: g.atob };
    let txid: string;
    try {
      g.Buffer = undefined;
      g.atob = undefined;
      txid = getPsbtTxid(PSBT);
    } finally {
      Object.assign(g, saved);
    }
    expect(txid).toBe(TXID);
  });

  it('reads a transaction longer than 252 bytes', () => {
    const tx = Buffer.concat([
      Buffer.from('02000000', 'hex'),
      Buffer.from([1]),
      Buffer.alloc(36, 7),
      Buffer.from('00fdffffff', 'hex'),
      Buffer.from([8]),
      ...Array.from({ length: 8 }, () =>
        Buffer.concat([
          Buffer.alloc(8, 1),
          Buffer.from([34]),
          Buffer.alloc(34, 2),
        ])
      ),
      Buffer.alloc(4),
    ]);
    const size = Buffer.from([0xfd, tx.length & 0xff, tx.length >> 8]);
    const psbt = Buffer.concat([
      Buffer.from('70736274ff0100', 'hex'),
      size,
      tx,
      Buffer.from([0]),
    ]);
    expect(getPsbtTxid(encode(psbt))).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects anything else with a ValidationError', () => {
    const signed = bytes();
    // The scriptSig length of the only input.
    signed[8 + 4 + 1 + 36] = 1;
    const cases: unknown[] = [
      undefined,
      1,
      '',
      'not base64',
      `${PSBT}=`,
      'cHNi',
      encode(Buffer.from('70736274ff00', 'hex')),
      encode(Buffer.concat([Buffer.from([0]), bytes().subarray(1)])),
      encode(bytes().subarray(0, 60)),
      encode(signed),
      encode(
        Buffer.concat([
          bytes().subarray(0, -1),
          bytes().subarray(5, -1),
          Buffer.from([0]),
        ])
      ),
    ];
    for (const value of cases)
      expect(() => getPsbtTxid(value as string)).toThrow(ValidationError);
  });
});
