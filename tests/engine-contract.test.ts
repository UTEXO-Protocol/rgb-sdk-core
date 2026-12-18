import {
  assertEngineContract,
  EngineContractError,
  isEngineError,
  WalletError,
} from '../dist/index.mjs';
import type {
  BackupExportApi,
  BackupRestoreApi,
  BurnApi,
  ConsignmentApi,
  EngineCapabilities,
  FileBackupApi,
  RestartableWalletApi,
  SharedWalletApi,
  VssBackupApi,
  VssBackupInfoApi,
  VssRestoreApi,
} from '../dist/index.mjs';
import {
  ENGINE_CONTRACT_VERSION_UNDER_TEST,
  runEngineConformanceChecks,
} from '../dist/conformance/index.mjs';

type Unlock = { indexerUrl: string };

const notUsed = (): never => {
  throw new Error('not used in these tests');
};

/**
 * A minimal engine. `implements` makes the compiler check it against the
 * base and the extensions it declares.
 */
class FakeEngine
  implements
    SharedWalletApi<Unlock>,
    RestartableWalletApi<Unlock>,
    FileBackupApi,
    BackupExportApi,
    BackupRestoreApi,
    BurnApi,
    ConsignmentApi,
    VssBackupApi,
    VssRestoreApi,
    VssBackupInfoApi
{
  readonly protocol = 'RGB_L1' as const;
  readonly contractVersion = '2' as const;
  readonly psbt = undefined;
  readonly beginEnd = undefined;
  initCalls = 0;

  constructor(private readonly watchOnly = false) {}

  get capabilities(): EngineCapabilities {
    return {
      psbtSigning: this.psbt !== undefined,
      beginEndFlows: this.beginEnd !== undefined,
      canSignTransactions: !this.watchOnly,
    };
  }

  async init() {
    this.initCalls += 1;
  }
  async unlock(_params: Unlock) {}
  async destroy() {}
  isDisposed() {
    return false;
  }
  getNetwork() {
    return 'regtest' as const;
  }
  getNetworkInfo = notUsed;
  getWalletIdentity = notUsed;
  getAddress = notUsed;
  getBtcBalance = notUsed;
  listUnspents = notUsed;
  sendBtc = notUsed;
  createUtxos = notUsed;
  estimateFeeRate = notUsed;
  listAssets = notUsed;
  getAssetBalance = notUsed;
  issueAssetNia = notUsed;
  issueAssetIfa = notUsed;
  inflate = notUsed;
  blindReceive = notUsed;
  witnessReceive = notUsed;
  decodeRGBInvoice = notUsed;
  failTransfers = notUsed;
  onchainReceive = notUsed;
  onchainSend = notUsed;
  onchainSendBatch = notUsed;
  listTransfers = notUsed;
  listTransactions = notUsed;
  refresh = notUsed;
  refreshWallet = notUsed;
  syncWallet = notUsed;
  shutdown = notUsed;
  reinit = notUsed;
  exportBackupToFile = notUsed;
  exportBackup = notUsed;
  restoreBackup = notUsed;
  backupToVss = notUsed;
  restoreFromVss = notUsed;
  getVssBackupInfo = notUsed;
  getBfaCapabilities = notUsed;
  burn = notUsed;
  getConsignment = notUsed;
}

/**
 * The prototype checks need real prototype methods; class fields live on the
 * instance. Copy the instance's functions onto a prototype for the suite.
 */
function asClass(instance: object): { prototype: object } {
  const proto = Object.create(Object.getPrototypeOf(instance));
  for (const [key, value] of Object.entries(instance)) {
    if (typeof value === 'function') proto[key] = value;
  }
  return { prototype: proto };
}

const extensions = [
  'restartable',
  'fileBackup',
  'backupExport',
  'backupRestore',
  'burn',
  'consignment',
  'vssBackup',
  'vssRestore',
  'vssBackupInfo',
] as const;

runEngineConformanceChecks({
  name: 'FakeEngine',
  engineClass: asClass(new FakeEngine()),
  createEngineSync: () =>
    new FakeEngine() as unknown as Record<string, unknown>,
  extensions,
});

/** Runs the suite with a recording runner and returns the failing test names. */
function failuresOf(
  options: Omit<
    Parameters<typeof runEngineConformanceChecks>[0],
    'describe' | 'it' | 'expect'
  >
): string[] {
  const failures: string[] = [];
  const prefix: string[] = [];
  runEngineConformanceChecks({
    ...options,
    describe: (name, fn) => {
      prefix.push(name);
      fn();
      prefix.pop();
    },
    it: (name, fn) => {
      try {
        void fn();
      } catch {
        failures.push([...prefix, name].join(' › '));
      }
    },
    expect: (actual) => ({
      toBe: (expected) => {
        if (actual !== expected) throw new Error('toBe');
      },
      toContain: (expected) => {
        if (!(actual as unknown[]).includes(expected))
          throw new Error('toContain');
      },
    }),
  });
  return failures;
}

describe('runEngineConformanceChecks catches', () => {
  it('a method of an undeclared extension (a stub)', () => {
    const engine = new FakeEngine() as unknown as Record<string, unknown>;
    engine.signMessage = notUsed;
    const failures = failuresOf({
      name: 'stub',
      engineClass: asClass(engine),
      extensions,
    });
    expect(failures).toEqual([
      'stub — engine contract › extensions › messageSigning (not declared): signMessage() is absent',
    ]);
  });

  it('a declared extension with a method missing', () => {
    const engine = new FakeEngine() as unknown as Record<string, unknown>;
    delete engine.restoreBackup;
    const failures = failuresOf({
      name: 'half',
      engineClass: asClass(engine),
      extensions,
    });
    expect(failures).toEqual([
      'half — engine contract › extensions › backupRestore: exposes restoreBackup()',
    ]);
  });

  it('a missing base method', () => {
    const engine = new FakeEngine() as unknown as Record<string, unknown>;
    delete engine.syncWallet;
    const failures = failuresOf({
      name: 'gap',
      engineClass: asClass(engine),
      extensions,
    });
    expect(failures).toEqual([
      'gap — engine contract › base surface › exposes syncWallet()',
    ]);
  });

  it('a wrong contract version', () => {
    const failures = failuresOf({
      name: 'old',
      engineClass: asClass(new FakeEngine()),
      createEngineSync: () =>
        Object.assign(new FakeEngine(), {
          contractVersion: '0',
        }) as unknown as Record<string, unknown>,
      extensions,
    });
    expect(failures).toEqual([
      "old — engine contract › instance › declares contractVersion '2'",
      'old — engine contract › instance › passes assertEngineContract()',
    ]);
  });
});

// ── Call checks (createEngine) ───────────────────────────────────────────────

const engineError = (code: string, operation: string) =>
  Object.assign(new Error(code), { code, operation, protocol: 'RGB_L1' });

/** A ready engine over fake data that follows the v2 rules. */
function readyEngine(): Record<string, unknown> {
  const engine = new FakeEngine() as unknown as Record<string, unknown>;
  Object.assign(engine, {
    drainTo: async (p: { destroyAssets?: unknown }) => {
      if (p?.destroyAssets !== true)
        throw engineError('INVALID_PARAMS', 'drainTo');
      return 'txid';
    },
    deleteTransfers: async () => true,
    blindReceive: async (p: { amount?: number }) => ({
      invoice: `rgb:fake?amount=${p.amount}`,
      recipientId: 'r',
      expirationTimestamp: null,
      batchTransferIdx: 2,
    }),
    onchainSendBatch: async (p: {
      recipients?: { invoice: string; amount?: unknown }[];
    }) => {
      if (!p?.recipients?.length)
        throw engineError('INVALID_PARAMS', 'onchainSendBatch');
      for (const r of p.recipients) {
        const invoiced = /amount=(\d+)/.exec(r.invoice)?.[1];
        if (invoiced && r.amount !== undefined && String(r.amount) !== invoiced)
          throw engineError('INVALID_PARAMS', 'onchainSendBatch');
      }
      return { txid: 'txid', batchTransferIdx: 1 };
    },
    refresh: async (p?: { filter?: { status: string }[] }) => {
      for (const f of p?.filter ?? []) {
        if (
          ![
            'WaitingCounterparty',
            'WaitingSafeHeight',
            'WaitingBroadcast',
            'WaitingConfirmations',
          ].includes(f.status)
        )
          throw engineError('INVALID_PARAMS', 'refresh');
      }
      return { transfers: {} };
    },
    listAssets: async () => ({
      nia: [
        {
          assetId: 'rgb:nia',
          ticker: 'NIA',
          issuedSupply: 2n ** 64n - 1n,
          balance: { settled: 1n, future: 1n, spendable: 1n },
        },
      ],
      ifa: [
        {
          assetId: 'rgb:ifa',
          ticker: 'ifa ünicode',
          initialSupply: 1n,
          maxSupply: 2n,
          knownCirculatingSupply: 1n,
          balance: { settled: 0n, future: 0n, spendable: 0n },
        },
      ],
      cfa: [],
      uda: [],
      bfa: [
        {
          assetId: 'rgb:bfa',
          ticker: null,
          balance: { settled: 0n, future: 0n, spendable: 0n },
        },
      ],
    }),
    getAssetBalance: async () => ({
      settled: 1n,
      future: 1n,
      spendable: 1n,
      offchainOutbound: 0n,
    }),
    getBtcBalance: async () => ({
      vanilla: { settled: 1, future: 1, spendable: 1 },
      colored: { settled: 0, future: 0, spendable: 0 },
    }),
  });
  return engine;
}

/** Runs the suite with a recording runner, awaiting async tests. */
async function asyncFailuresOf(
  options: Omit<
    Parameters<typeof runEngineConformanceChecks>[0],
    'describe' | 'it' | 'expect'
  >
): Promise<string[]> {
  const failures: string[] = [];
  const pending: Promise<void>[] = [];
  const prefix: string[] = [];
  runEngineConformanceChecks({
    ...options,
    describe: (name, fn) => {
      prefix.push(name);
      fn();
      prefix.pop();
    },
    it: (name, fn) => {
      const title = [...prefix, name].join(' › ');
      pending.push(
        (async () => fn())().catch(() => {
          failures.push(title);
        })
      );
    },
    expect: (actual) => ({
      toBe: (expected) => {
        if (actual !== expected) throw new Error('toBe');
      },
      toContain: (expected) => {
        if (!(actual as unknown[]).includes(expected))
          throw new Error('toContain');
      },
    }),
  });
  await Promise.all(pending);
  return failures.filter((f) => f.includes(' › calls › ')).sort();
}

runEngineConformanceChecks({
  name: 'ReadyFakeEngine',
  engineClass: asClass(readyEngine()),
  createEngine: async () => readyEngine(),
  extensions: [...extensions, 'maintenance'],
});

describe('runEngineConformanceChecks calls catch', () => {
  const run = (patch: Record<string, unknown>) =>
    asyncFailuresOf({
      name: 'bad',
      engineClass: asClass(readyEngine()),
      createEngine: async () => Object.assign(readyEngine(), patch),
      extensions: [...extensions, 'maintenance'],
    });

  it('a drainTo that runs without destroyAssets', async () => {
    expect(await run({ drainTo: async () => 'txid' })).toEqual([
      'bad — engine contract › calls › drainTo without destroyAssets rejects with INVALID_PARAMS',
    ]);
  });

  it('a drainTo that rejects with a plain Error', async () => {
    expect(
      await run({
        drainTo: async () => {
          throw new Error('no');
        },
      })
    ).toEqual([
      'bad — engine contract › calls › drainTo without destroyAssets rejects with INVALID_PARAMS',
    ]);
  });

  it('a beginEnd.drainToBegin that runs without destroyAssets', async () => {
    expect(
      await run({ beginEnd: { drainToBegin: async () => 'psbt' } })
    ).toEqual([
      'bad — engine contract › calls › beginEnd.drainToBegin, when present, rejects without destroyAssets',
    ]);
  });

  it('an empty batch send that is accepted', async () => {
    expect(
      await run({
        onchainSendBatch: async () => ({ txid: 't', batchTransferIdx: 0 }),
      })
    ).toEqual([
      'bad — engine contract › calls › onchainSendBatch rejects an amount that differs from the invoice with INVALID_PARAMS',
      'bad — engine contract › calls › onchainSendBatch with no recipients rejects with INVALID_PARAMS',
    ]);
  });

  it('a batch send that overrides the invoice amount', async () => {
    expect(
      await run({
        onchainSendBatch: async (p: { recipients: unknown[] }) => {
          if (!p.recipients.length)
            throw engineError('INVALID_PARAMS', 'onchainSendBatch');
          return { txid: 't', batchTransferIdx: 0 };
        },
      })
    ).toEqual([
      'bad — engine contract › calls › onchainSendBatch rejects an amount that differs from the invoice with INVALID_PARAMS',
    ]);
  });

  it('a refresh that refuses assetId', async () => {
    expect(
      await run({
        refresh: async (p?: {
          assetId?: string;
          filter?: { status: string }[];
        }) => {
          if (p?.assetId) throw engineError('INVALID_PARAMS', 'refresh');
          if (p?.filter?.some((f) => f.status === 'Settled'))
            throw engineError('INVALID_PARAMS', 'refresh');
          return { transfers: {} };
        },
      })
    ).toEqual([
      'bad — engine contract › calls › refresh accepts assetId with a filter',
    ]);
  });

  it('a drainToBegin that accepts destroyAssets: false', async () => {
    expect(
      await run({
        beginEnd: {
          drainToBegin: async (p: { destroyAssets?: unknown }) => {
            if (p.destroyAssets === undefined)
              throw engineError('INVALID_PARAMS', 'drainToBegin');
            return 'psbt';
          },
        },
      })
    ).toEqual([
      'bad — engine contract › calls › beginEnd.drainToBegin, when present, rejects without destroyAssets',
    ]);
  });

  it('a refresh that ignores filter statuses', async () => {
    expect(await run({ refresh: async () => ({ transfers: {} }) })).toEqual([
      'bad — engine contract › calls › refresh rejects an unknown filter status with INVALID_PARAMS',
    ]);
  });

  it('a refresh that accepts only two of the four statuses', async () => {
    expect(
      await run({
        refresh: async (p?: { filter?: { status: string }[] }) => {
          for (const f of p?.filter ?? []) {
            if (
              !['WaitingCounterparty', 'WaitingConfirmations'].includes(
                f.status
              )
            )
              throw engineError('INVALID_PARAMS', 'refresh');
          }
          return { transfers: {} };
        },
      })
    ).toEqual([
      'bad — engine contract › calls › refresh accepts every rgb-lib refresh status in filter',
    ]);
  });

  it('RGB amounts returned as number', async () => {
    expect(
      await run({
        getAssetBalance: async () => ({ settled: 1, future: 1n }),
        listAssets: async () => ({
          nia: [
            {
              assetId: 'rgb:n',
              ticker: 'N',
              issuedSupply: 5,
              balance: { settled: 1n },
            },
          ],
        }),
      })
    ).toEqual([
      'bad — engine contract › calls › listAssets and getAssetBalance return RGB amounts as bigint',
    ]);
  });

  const tickerCheck =
    'bad — engine contract › calls › listAssets gives IFA/BFA a string or null ticker, NIA/UDA a string';
  const listing = (ticker: Record<string, unknown>) => ({
    listAssets: async () => ({
      nia: [{ assetId: 'rgb:n', ticker: 'N', ...ticker.nia }],
      ifa: [{ assetId: 'rgb:i', ticker: null, ...ticker.ifa }],
      bfa: [{ assetId: 'rgb:b', ticker: 'B', ...ticker.bfa }],
      uda: [{ assetId: 'rgb:u', ticker: 'U', ...ticker.uda }],
      cfa: [{ assetId: 'rgb:c', ...ticker.cfa }],
    }),
  });

  it('a null IFA/BFA ticker mapped to undefined or an empty string', async () => {
    expect(await run(listing({ ifa: { ticker: undefined } }))).toEqual([
      tickerCheck,
    ]);
    expect(await run(listing({ bfa: { ticker: '' } }))).toEqual([tickerCheck]);
  });

  it('a null NIA ticker', async () => {
    expect(await run(listing({ nia: { ticker: null } }))).toEqual([
      tickerCheck,
    ]);
  });

  it('a null or missing UDA ticker', async () => {
    expect(await run(listing({ uda: { ticker: null } }))).toEqual([
      tickerCheck,
    ]);
    expect(await run(listing({ uda: { ticker: undefined } }))).toEqual([
      tickerCheck,
    ]);
  });

  it('a null IFA and BFA ticker passes', async () => {
    expect(
      await run(listing({ ifa: { ticker: null }, bfa: { ticker: null } }))
    ).toEqual([]);
  });

  it('sats returned as bigint', async () => {
    expect(
      await run({
        getBtcBalance: async () => ({
          vanilla: { settled: 1n, future: 1, spendable: 1 },
          colored: { settled: 0, future: 0, spendable: 0 },
        }),
      })
    ).toEqual([
      'bad — engine contract › calls › getBtcBalance returns sats as number',
    ]);
  });

  it('nothing on a conforming engine', async () => {
    expect(await run({})).toEqual([]);
  });
});

describe('assertEngineContract', () => {
  it('accepts the embedded version', () => {
    expect(() =>
      assertEngineContract(new FakeEngine(), [
        ENGINE_CONTRACT_VERSION_UNDER_TEST,
      ])
    ).not.toThrow();
  });

  it.each([
    ['a wrong version', { contractVersion: '2', protocol: 'RGB_L1' }],
    ['a missing version', { protocol: 'RGB_L1' }],
    ['a non-string version', { contractVersion: 1, protocol: 'RGB_L1' }],
  ])('rejects %s without calling init()', (_label, fields) => {
    const engine = Object.assign(new FakeEngine(), fields);
    if (!('contractVersion' in fields)) {
      Object.defineProperty(engine, 'contractVersion', { value: undefined });
    }
    let error: unknown;
    try {
      assertEngineContract(engine, ['1']);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(EngineContractError);
    expect(isEngineError(error, 'ENGINE_CONTRACT_MISMATCH')).toBe(true);
    expect((error as EngineContractError).protocol).toBe('RGB_L1');
    expect(engine.initCalls).toBe(0);
  });

  it('rejects a non-object', () => {
    expect(() => assertEngineContract(null, ['1'])).toThrow(
      EngineContractError
    );
  });
});

describe('isEngineError', () => {
  const shape = {
    code: 'UNSUPPORTED_CAPABILITY',
    message: 'no',
    operation: 'burn',
    protocol: 'RGB_L1',
  };

  it('accepts a plain object with the shape (another core copy)', () => {
    expect(isEngineError({ ...shape })).toBe(true);
    expect(isEngineError({ ...shape, operation: undefined })).toBe(true);
    expect(isEngineError({ ...shape, protocol: undefined })).toBe(true);
  });

  it('filters by code', () => {
    expect(isEngineError(shape, 'UNSUPPORTED_CAPABILITY')).toBe(true);
    expect(isEngineError(shape, 'WALLET_OFFLINE')).toBe(false);
  });

  it('rejects other values', () => {
    const { operation: _o, ...noOperation } = shape;
    const { protocol: _p, ...noProtocol } = shape;
    expect(isEngineError(noOperation)).toBe(false);
    expect(isEngineError(noProtocol)).toBe(false);
    expect(isEngineError({ ...shape, protocol: 'BTC' })).toBe(false);
    expect(isEngineError({ ...shape, code: 7 })).toBe(false);
    expect(isEngineError(new Error('plain'))).toBe(false);
    expect(isEngineError(null)).toBe(false);
    expect(isEngineError('ENGINE_CONTRACT_MISMATCH')).toBe(false);
  });

  it("does not treat core's older WalletError class as an engine error", () => {
    expect(isEngineError(new WalletError('legacy', 'WALLET_ERROR'))).toBe(
      false
    );
  });
});

describe('FakeEngine capabilities', () => {
  it('watch-only cannot sign transactions', () => {
    expect(new FakeEngine(true).capabilities.canSignTransactions).toBe(false);
    expect(new FakeEngine(false).capabilities.canSignTransactions).toBe(true);
  });
});
