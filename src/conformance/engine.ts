/**
 * Engine contract conformance — base plus declared extensions.
 *
 * Separate from the legacy `runConformanceChecks()` (`IUTEXOProtocol`), which
 * stays unchanged. These checks cover what can be checked without a native or
 * WASM runtime: method presence, honest absence of undeclared extensions,
 * the embedded contract version, and capability flags. Behavior under load
 * (shutdown ordering, cleanup after a failed init, error normalization) needs
 * engine-specific mocks and lives in each engine package's own tests.
 *
 * ```ts
 * runEngineConformanceChecks({
 *   name: 'rgb-sdk-rn',
 *   engineClass: RgbLibRn,
 *   createEngineSync: () => new RgbLibRn(params, keys, fakeBinding),
 *   extensions: ['restartable', 'fileBackup', 'maintenance', 'burn', 'consignment', 'consignmentFile'],
 *   createEngine: async () => readyEngineWithFakeBinding(),
 * });
 * ```
 *
 * With `createEngine`, the suite also calls the engine: refusals that must
 * happen before any side effect (a drain without `destroyAssets: true`, an
 * empty batch send, an unknown refresh filter status), the `refresh` options,
 * and that RGB amounts come back as `bigint` and BTC amounts as `number`.
 */

import { assertEngineContract, isEngineError } from '../engine/errors';
import { CARRIER_GROUPS } from './index';
import { resolveRunner } from './runner';
import type { RunnerBindings } from './runner';

/** The contract version this core release defines. Test tooling only. */
export const ENGINE_CONTRACT_VERSION_UNDER_TEST = '2';

/** Methods of `SharedWalletApi`, as data: interfaces are erased at runtime. */
export const SHARED_WALLET_METHODS = [
  // lifecycle
  'init',
  'unlock',
  'destroy',
  'isDisposed',
  // network
  'getNetwork',
  'getNetworkInfo',
  'getWalletIdentity',
  // bitcoin
  'getAddress',
  'getBtcBalance',
  'listUnspents',
  'sendBtc',
  'createUtxos',
  'estimateFeeRate',
  // rgb assets
  'listAssets',
  'getAssetBalance',
  'issueAssetNia',
  'issueAssetIfa',
  'inflate',
  'blindReceive',
  'witnessReceive',
  'decodeRGBInvoice',
  'failTransfers',
  // on-chain
  'onchainReceive',
  'onchainSend',
  'onchainSendBatch',
  // history
  'listTransfers',
  'listTransactions',
  'refresh',
  'refreshWallet',
  'syncWallet',
] as const;

/** Extension name → its methods. Mirrors `interfaces/engine/extensions.ts`. */
export const ENGINE_EXTENSIONS = {
  restartable: ['shutdown', 'reinit'],
  fileBackup: ['exportBackupToFile'],
  backupExport: ['exportBackup'],
  backupRestore: ['restoreBackup'],
  maintenance: ['drainTo', 'deleteTransfers'],
  burn: ['getBfaCapabilities', 'burn'],
  consignment: ['getBfaCapabilities', 'getConsignment'],
  consignmentFile: ['getConsignmentPath'],
  vssBackup: ['backupToVss'],
  vssRestore: ['restoreFromVss'],
  vssBackupInfo: ['getVssBackupInfo'],
  vssFence: ['clearVssFence'],
  messageSigning: ['signMessage', 'verifyMessage'],
  indexerCheck: ['checkIndexerUrl'],
  assetMetadata: ['getAssetMetadata'],
  receivedMint: ['getReceivedMint'],
  fileIssuance: ['issueAssetCfa', 'issueAssetUda'],
  txidLookup: ['listTransfersByTxid', 'listTransactionsByTxid'],
  addressRotation: ['rotateVanillaAddress'],
} as const;

export type EngineExtensionName = keyof typeof ENGINE_EXTENSIONS;

export interface EngineConformanceOptions extends RunnerBindings {
  /** Package name, used in the test titles. */
  name: string;
  /** The engine class; method presence is checked on its prototype. */
  engineClass: { prototype: object };
  /**
   * Builds an engine without initializing it. Construction must not open
   * state or touch the network, so this is safe in unit tests. Without it
   * the instance checks (version, protocol, capabilities) are skipped.
   */
  createEngineSync?: () => Record<string, unknown>;
  /** Extensions the engine implements. All others must be absent. */
  extensions: readonly EngineExtensionName[];
  /**
   * Builds an engine that is initialized and unlocked, usually over a fake
   * runtime. It must be able to answer `listAssets()`, `getAssetBalance()`
   * for each listed asset, `getBtcBalance({ skipSync: true })`, `refresh()`
   * (also with the first listed asset as `assetId`) and `blindReceive()` for
   * the first listed NIA asset. Without it the call checks are skipped.
   * Checks that need a listed asset are skipped when none is listed. List at
   * least one IFA and one BFA with `ticker: null` (and NIA/UDA with a ticker),
   * or the ticker check passes without checking anything.
   */
  createEngine?: () => Promise<Record<string, unknown>>;
}

/** rgb-lib `RefreshTransferStatus`, every one of which `refresh` must accept. */
export const REFRESH_FILTER_STATUSES = [
  'WaitingCounterparty',
  'WaitingSafeHeight',
  'WaitingBroadcast',
  'WaitingConfirmations',
] as const;

/** Fields of a listed asset, or of its `balance`, that hold RGB amounts. */
const RGB_SUPPLY_FIELDS = [
  'issuedSupply',
  'initialSupply',
  'maxSupply',
  'knownCirculatingSupply',
] as const;
const RGB_BALANCE_FIELDS = [
  'settled',
  'future',
  'spendable',
  'offchainOutbound',
  'offchainInbound',
] as const;

type AnyFn = (...args: unknown[]) => Promise<unknown>;

/** Calls `engine[method](...args)` and returns what it rejected with. */
async function rejectionOf(
  engine: Record<string, unknown>,
  method: string,
  ...args: unknown[]
): Promise<unknown> {
  try {
    await (engine[method] as AnyFn).call(engine, ...args);
  } catch (e) {
    return e;
  }
  return undefined;
}

/** ID of the first asset `listAssets()` returns, in the given schema lists. */
async function firstAssetId(
  engine: Record<string, unknown>,
  schemas?: readonly string[]
): Promise<string | undefined> {
  const listed = (await (engine.listAssets as AnyFn).call(engine)) as Record<
    string,
    { assetId?: unknown }[] | undefined
  >;
  for (const [schema, assets] of Object.entries(listed ?? {})) {
    if (schemas && !schemas.includes(schema)) continue;
    const id = assets?.[0]?.assetId;
    if (typeof id === 'string') return id;
  }
  return undefined;
}

/** Engine error code of `value`, or a description of what it is instead. */
function codeOf(value: unknown): string {
  if (value === undefined) return '(resolved)';
  return isEngineError(value) ? value.code : `(not an engine error: ${value})`;
}

/** Names of the RGB amount fields of `record` that are present and not `bigint`. */
function nonBigintFields(
  record: Record<string, unknown> | undefined,
  fields: readonly string[],
  prefix: string
): string[] {
  if (!record) return [];
  return fields
    .filter((f) => record[f] !== undefined && typeof record[f] !== 'bigint')
    .map((f) => `${prefix}${f}: ${typeof record[f]}`);
}

/**
 * `listAssets()` lists whose tickers may be `null` (rgb-lib 0.3.0-beta.9:
 * IFA and BFA may be issued without one), and lists whose tickers are always
 * a string. CFA has no ticker.
 */
const NULLABLE_TICKER_SCHEMAS = ['ifa', 'bfa'] as const;
const REQUIRED_TICKER_SCHEMAS = ['nia', 'uda'] as const;

/**
 * The ticker check means something only if the engine's fake runtime lists
 * at least one IFA and one BFA with `ticker: null`, and NIA/UDA with a
 * ticker: with empty lists it passes without checking anything.
 *
 * Descriptions of the listed assets whose `ticker` breaks the schema's rule:
 * a non-empty string, or for IFA/BFA also `null`. A missing ticker or `''`
 * (a mapper that turned `null` into `undefined` or `''`) is wrong.
 */
function wrongTickers(
  listed: Record<string, Record<string, unknown>[] | undefined> | undefined
): string[] {
  const wrong: string[] = [];
  for (const [schema, assets] of Object.entries(listed ?? {})) {
    const nullable = (NULLABLE_TICKER_SCHEMAS as readonly string[]).includes(
      schema
    );
    if (
      !nullable &&
      !(REQUIRED_TICKER_SCHEMAS as readonly string[]).includes(schema)
    )
      continue;
    for (const asset of assets ?? []) {
      const t = asset.ticker;
      const ok =
        (typeof t === 'string' && t !== '') || (nullable && t === null);
      if (!ok)
        wrong.push(
          `${schema} ${String(asset.assetId)} ticker: ${t === null ? 'null' : t === '' ? "''" : typeof t}`
        );
    }
  }
  return wrong;
}

export function runEngineConformanceChecks(
  opts: EngineConformanceOptions
): void {
  const { describe, it, expect } = resolveRunner(
    'runEngineConformanceChecks',
    opts
  );
  const proto = () => opts.engineClass.prototype as Record<string, unknown>;

  const declared = new Set<string>(
    opts.extensions.flatMap((name) => [...ENGINE_EXTENSIONS[name]])
  );
  const undeclared = (
    Object.keys(ENGINE_EXTENSIONS) as EngineExtensionName[]
  ).filter((name) => !opts.extensions.includes(name));

  describe(`${opts.name} — engine contract`, () => {
    describe('base surface', () => {
      for (const method of SHARED_WALLET_METHODS) {
        it(`exposes ${method}()`, () => {
          expect(typeof proto()[method]).toBe('function');
        });
      }
    });

    describe('extensions', () => {
      for (const name of opts.extensions) {
        for (const method of ENGINE_EXTENSIONS[name]) {
          it(`${name}: exposes ${method}()`, () => {
            expect(typeof proto()[method]).toBe('function');
          });
        }
      }
      // An extension that is not declared must not be half-present: that is
      // where always-throwing stubs would hide.
      for (const name of undeclared) {
        for (const method of ENGINE_EXTENSIONS[name]) {
          if (declared.has(method)) continue; // shared with a declared one
          it(`${name} (not declared): ${method}() is absent`, () => {
            expect(typeof proto()[method]).toBe('undefined');
          });
        }
      }
    });

    const build = opts.createEngineSync;
    if (build) describeInstance(build);
    if (opts.createEngine) describeCalls(opts.createEngine);
  });

  function describeInstance(build: () => Record<string, unknown>): void {
    describe('instance', () => {
      it(`declares contractVersion '${ENGINE_CONTRACT_VERSION_UNDER_TEST}'`, () => {
        expect(build().contractVersion).toBe(
          ENGINE_CONTRACT_VERSION_UNDER_TEST
        );
      });

      it('passes assertEngineContract()', () => {
        let error: unknown;
        try {
          assertEngineContract(build(), [ENGINE_CONTRACT_VERSION_UNDER_TEST]);
        } catch (e) {
          error = e;
        }
        expect(error).toBe(undefined);
      });

      it('declares a known protocol', () => {
        expect(['RGB_L1', 'RGB_LN']).toContain(build().protocol);
      });

      it('capabilities.canSignTransactions is a boolean', () => {
        const caps = build().capabilities as Record<string, unknown>;
        expect(typeof caps?.canSignTransactions).toBe('boolean');
      });

      for (const group of CARRIER_GROUPS) {
        it(`capabilities.${group.flag} matches presence of .${group.property}`, () => {
          const engine = build();
          const caps = engine.capabilities as Record<string, unknown>;
          expect(caps[group.flag]).toBe(engine[group.property] !== undefined);
        });
      }
    });
  }

  function describeCalls(ready: () => Promise<Record<string, unknown>>): void {
    describe('calls', () => {
      const address = 'bcrt1qconformance0000000000000000000000000000';

      if (opts.extensions.includes('maintenance')) {
        it('drainTo without destroyAssets rejects with INVALID_PARAMS', async () => {
          const engine = await ready();
          expect(
            codeOf(await rejectionOf(engine, 'drainTo', { address }))
          ).toBe('INVALID_PARAMS');
          expect(
            codeOf(
              await rejectionOf(engine, 'drainTo', {
                address,
                destroyAssets: false,
              })
            )
          ).toBe('INVALID_PARAMS');
        });
      }

      it('beginEnd.drainToBegin, when present, rejects without destroyAssets', async () => {
        const engine = await ready();
        const carrier = engine.beginEnd as Record<string, unknown> | undefined;
        if (carrier === undefined) return;
        expect(
          codeOf(await rejectionOf(carrier, 'drainToBegin', { address }))
        ).toBe('INVALID_PARAMS');
        expect(
          codeOf(
            await rejectionOf(carrier, 'drainToBegin', {
              address,
              destroyAssets: false,
            })
          )
        ).toBe('INVALID_PARAMS');
      });

      it('onchainSendBatch rejects an amount that differs from the invoice with INVALID_PARAMS', async () => {
        const engine = await ready();
        const assetId = await firstAssetId(engine, ['nia']);
        if (assetId === undefined) return;
        const { invoice } = (await (engine.blindReceive as AnyFn).call(engine, {
          assetId,
          amount: 5,
        })) as { invoice: string };
        expect(
          codeOf(
            await rejectionOf(engine, 'onchainSendBatch', {
              recipients: [{ invoice, assetId, amount: 6 }],
            })
          )
        ).toBe('INVALID_PARAMS');
      });

      it('onchainSendBatch with no recipients rejects with INVALID_PARAMS', async () => {
        const engine = await ready();
        expect(
          codeOf(
            await rejectionOf(engine, 'onchainSendBatch', { recipients: [] })
          )
        ).toBe('INVALID_PARAMS');
      });

      it('refresh accepts every rgb-lib refresh status in filter', async () => {
        const engine = await ready();
        const result = (await (engine.refresh as AnyFn).call(engine, {
          skipSync: true,
          filter: REFRESH_FILTER_STATUSES.flatMap((status) => [
            { status, incoming: true },
            { status, incoming: false },
          ]),
        })) as Record<string, unknown>;
        expect(typeof result?.transfers).toBe('object');
      });

      it('refresh accepts assetId with a filter', async () => {
        const engine = await ready();
        const assetId = await firstAssetId(engine);
        if (assetId === undefined) return;
        const result = (await (engine.refresh as AnyFn).call(engine, {
          skipSync: true,
          assetId,
          filter: [{ status: 'WaitingCounterparty', incoming: true }],
        })) as Record<string, unknown>;
        expect(typeof result?.transfers).toBe('object');
      });

      it('refresh rejects an unknown filter status with INVALID_PARAMS', async () => {
        const engine = await ready();
        expect(
          codeOf(
            await rejectionOf(engine, 'refresh', {
              skipSync: true,
              filter: [{ status: 'Settled', incoming: true }],
            })
          )
        ).toBe('INVALID_PARAMS');
      });

      it('listAssets and getAssetBalance return RGB amounts as bigint', async () => {
        const engine = await ready();
        const listed = (await (engine.listAssets as AnyFn).call(
          engine
        )) as Record<string, Record<string, unknown>[] | undefined>;
        const wrong: string[] = [];
        for (const [schema, assets] of Object.entries(listed ?? {})) {
          for (const asset of assets ?? []) {
            const at = `${schema} ${String(asset.assetId)} `;
            wrong.push(...nonBigintFields(asset, RGB_SUPPLY_FIELDS, at));
            wrong.push(
              ...nonBigintFields(
                asset.balance as Record<string, unknown> | undefined,
                RGB_BALANCE_FIELDS,
                `${at}balance.`
              )
            );
            const balance = (await (engine.getAssetBalance as AnyFn).call(
              engine,
              asset.assetId
            )) as Record<string, unknown>;
            wrong.push(
              ...nonBigintFields(
                balance,
                RGB_BALANCE_FIELDS,
                `${at}getAssetBalance.`
              )
            );
          }
        }
        expect(wrong.join(', ')).toBe('');
      });

      it('listAssets gives IFA/BFA a string or null ticker, NIA/UDA a string', async () => {
        const engine = await ready();
        const listed = (await (engine.listAssets as AnyFn).call(
          engine
        )) as Record<string, Record<string, unknown>[] | undefined>;
        expect(wrongTickers(listed).join(', ')).toBe('');
      });

      it('getBtcBalance returns sats as number', async () => {
        const engine = await ready();
        const btc = (await (engine.getBtcBalance as AnyFn).call(engine, {
          skipSync: true,
        })) as Record<string, Record<string, unknown>>;
        const wrong: string[] = [];
        for (const keychain of ['vanilla', 'colored']) {
          for (const f of ['settled', 'future', 'spendable']) {
            if (typeof btc?.[keychain]?.[f] !== 'number')
              wrong.push(`${keychain}.${f}`);
          }
        }
        expect(wrong.join(', ')).toBe('');
      });
    });
  }
}
