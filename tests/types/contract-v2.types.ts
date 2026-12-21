/**
 * Compile-time checks of the v2 engine contract, against the built
 * declarations. Run by `npm run test:types` (part of `npm test`); a line that
 * stops failing makes its `@ts-expect-error` an error.
 */
import type {
  AddressReuseOptions,
  AssetSchema,
  AssignmentType,
  InvoiceReceiveData,
  Media,
  WitnessData,
  AmountInput,
  AssetBalance,
  AssetMetadata,
  Balance,
  BtcBalance,
  BurnParams,
  DrainToParams,
  IBeginEndFlows,
  InvoiceRequest,
  IssueAssetIfaRequestModel,
  AssetIfa,
  AssetBfa,
  AssetNIA,
  AssetUDA,
  IssueAssetNiaRequestModel,
  OnchainSendBatchRequestModel,
  OnchainSendBeginResult,
  RefreshOptions,
  SatBalance,
  SharedWalletApi,
  SharedWalletContractVersion,
  TransferAmount,
  WalletAssignment,
  WalletMaintenanceApi,
  WalletSettingMismatchError,
  SharedEngineErrorCode,
} from '../../dist/index';

// ── Amounts: bigint out, number | bigint | string in ─────────────────────────

export const inputs: AmountInput[] = [1, 1n, '1'];
export const balance: Balance = { settled: 1n, future: 1n, spendable: 1n };
// @ts-expect-error RGB balances are bigint
export const numberBalance: Balance = { settled: 1, future: 1, spendable: 1 };
export const sats: SatBalance = { settled: 1, future: 1, spendable: 1 };
export const btc: BtcBalance = { vanilla: sats, colored: sats };
// @ts-expect-error BTC balances stay sats as number
export const bigintSats: BtcBalance = { vanilla: balance, colored: balance };
export const assetBalance: AssetBalance = { settled: 1n, offchainInbound: 0n };
export const transfer: TransferAmount = { amount: 2n ** 64n - 1n };
// @ts-expect-error amountBaseUnits is gone; amount is exact
export const oldTransfer: TransferAmount = { amountBaseUnits: '1' };
export const assignment: WalletAssignment = { type: 'Fungible', amount: 1n };
export const supply: AssetMetadata['maxSupply'] = 1n;
export const burn: BurnParams['amount'][] = [1, 1n, '1'];

// ── C1 drain ─────────────────────────────────────────────────────────────────

export const drain: DrainToParams = { address: 'a', destroyAssets: true };
// @ts-expect-error consent is required
export const noConsent: DrainToParams = { address: 'a' };
// @ts-expect-error false is not consent
export const refused: DrainToParams = { address: 'a', destroyAssets: false };
export type DrainResult = ReturnType<WalletMaintenanceApi['drainTo']>;
export const drainEnd: Parameters<IBeginEndFlows['drainToEnd']>[0] = {
  signedPsbt: 'psbt',
};

// ── C3, C4, C5, C6 ───────────────────────────────────────────────────────────

export const ifa: IssueAssetIfaRequestModel = {
  ticker: 'T',
  name: 'T',
  precision: 0,
  amounts: ['18446744073709551615'],
  inflationAmounts: [],
  rejectListUrl: null,
  linkRight: true,
  linkedFromContract: null,
  skipContractChecks: false,
};

export const batch: OnchainSendBatchRequestModel = {
  recipients: [
    { invoice: 'rgb:a', amount: 1n },
    { invoice: 'rgb:b', assetId: 'rgb:x', amount: '2' },
  ],
  feeRate: 2,
  expirationTimestamp: 1_800_000_000,
};
export type BatchSend = SharedWalletApi['onchainSendBatch'];
export const batchSkipSync: OnchainSendBatchRequestModel = {
  recipients: [{ invoice: 'rgb:a' }],
  // @ts-expect-error rgb-lib send has no skipSync
  skipSync: true,
};
export type BatchBegin = IBeginEndFlows['onchainSendBatchBegin'];
export const begun: Awaited<ReturnType<BatchBegin>> = {
  psbt: 'cHNidP8=',
  batchTransferIdx: 3,
};
export const sendBegun: Awaited<
  ReturnType<IBeginEndFlows['onchainSendBegin']>
> = { psbt: 'cHNidP8=', batchTransferIdx: 4 } satisfies OnchainSendBeginResult;
// @ts-expect-error the begin returns { psbt, batchTransferIdx }, not a string
export const psbtOnly: Awaited<ReturnType<BatchBegin>> = 'cHNidP8=';
// a drain has no batch transfer: its begin returns the PSBT only
export const drainPsbt: Awaited<ReturnType<IBeginEndFlows['drainToBegin']>> =
  'cHNidP8=';

export const refresh: RefreshOptions = {
  assetId: 'rgb:x',
  filter: [{ status: 'WaitingConfirmations', incoming: false }],
  skipSync: true,
};
export const allStatuses: RefreshOptions = {
  filter: [
    { status: 'WaitingCounterparty', incoming: true },
    { status: 'WaitingSafeHeight', incoming: true },
    { status: 'WaitingBroadcast', incoming: false },
    { status: 'WaitingConfirmations', incoming: false },
  ],
};
export const badRefresh: RefreshOptions = {
  // @ts-expect-error only the four pending statuses rgb-lib refreshes
  filter: [{ status: 'Settled', incoming: true }],
};

export const invoice: InvoiceRequest = {
  amount: '1',
  expirationTimestamp: 1_800_000_000,
  transportEndpoints: ['rpcs://proxy.example/json-rpc'],
};

// ── Contract version ─────────────────────────────────────────────────────────

export const version: SharedWalletContractVersion = '2';
// @ts-expect-error v1 engines are not v2 engines
export const oldVersion: SharedWalletContractVersion = '1';

// ── Wallet settings ──────────────────────────────────────────────────────────

export const reuse: AddressReuseOptions = {};
export const strictReuse: AddressReuseOptions = {
  reuseAddresses: false,
  reuseColoredAddresses: true,
};
export const mismatchCode: SharedEngineErrorCode = 'WALLET_SETTING_MISMATCH';
export const settingOf = (e: WalletSettingMismatchError): string =>
  `${e.setting}: ${e.expected} -> ${e.provided}`;

// ── rgb-lib 0.3.0-beta.9: IFA/BFA ticker is optional ─────────────────────────

export const ifaNoTicker: IssueAssetIfaRequestModel = {
  name: 'T',
  precision: 0,
  amounts: [1],
  inflationAmounts: [],
  rejectListUrl: null,
};
export const ifaNullTicker: IssueAssetIfaRequestModel = {
  ...ifaNoTicker,
  ticker: null,
};
export const ifaTicker: AssetIfa['ticker'] = null;
export const bfaTicker: AssetBfa['ticker'] = null;
// @ts-expect-error a listed IFA ticker is string | null, never undefined
export const ifaUndefinedTicker: AssetIfa['ticker'] = undefined;
// @ts-expect-error NIA keeps a required string ticker
export const niaTicker: AssetNIA['ticker'] = null;
// @ts-expect-error a listed BFA ticker is string | null, never undefined
export const bfaUndefinedTicker: AssetBfa['ticker'] = undefined;
// @ts-expect-error UDA keeps a required string ticker
export const udaTicker: AssetUDA['ticker'] = null;
// @ts-expect-error NIA issue still requires a ticker
export const niaNoTicker: IssueAssetNiaRequestModel = {
  name: 'N',
  amounts: [1],
  precision: 0,
};
// AssetMetadata.ticker is null without a ticker, as in rgb-lib; never absent
export const metadataNullTicker: AssetMetadata['ticker'] = null;
// @ts-expect-error AssetMetadata.ticker is not optional
export const metadataTicker: AssetMetadata['ticker'] = undefined;

// rgb-lib shapes: BFA in the schema enum, rgb-lib's assignment variants,
// Media with its digest, the receive's public key, u64 blinding.
export const bfaSchema: `${AssetSchema}` = 'Bfa';
export const linkRight: AssignmentType = 'LinkRight';
export const mintRight: AssignmentType = 'MintRight';
// @ts-expect-error rgb-lib has no ReplaceRight
export const replaceRight: AssignmentType = 'ReplaceRight';
export const media: Media = { filePath: '/m', digest: 'd', mime: 'image/png' };
// @ts-expect-error Media.digest is required
export const mediaNoDigest: Media = { filePath: '/m', mime: 'image/png' };
export const blindData: InvoiceReceiveData = {
  invoice: 'rgb:i',
  recipientId: 'r',
  expirationTimestamp: 1,
  batchTransferIdx: 1,
  publicKey: 'pk',
};
export const witnessData: InvoiceReceiveData = {
  ...blindData,
  address: 'tb1q',
};
const nullExpiry = { ...blindData, expirationTimestamp: null };
// @ts-expect-error rgb-lib always sets an expiration
export const noExpiry: InvoiceReceiveData = nullExpiry;
export const bigBlinding: WitnessData = {
  amountSat: 1000,
  blinding: 2n ** 63n,
};
export const bfaCirculating: AssetBfa['knownCirculatingSupply'] = 0n;
// @ts-expect-error AssetBfa.knownCirculatingSupply is always present
export const bfaNoCirculating: AssetBfa['knownCirculatingSupply'] = undefined;

// rgb-lib OperationResult: every operation result carries its entropy.
export const sendEntropy: import('../../dist/index').SendResult['entropy'] = 1n;
// @ts-expect-error entropy is a u64 bigint
export const sendEntropyText: import('../../dist/index').SendResult['entropy'] =
  '1';
export const inflateIdx: import('../../dist/index').InflateResult['batchTransferIdx'] = 1;
// An end result may lack the entropy (repeated end after a lost response).
export const endEntropy: import('../../dist/index').OperationEndResult['entropy'] =
  undefined;
