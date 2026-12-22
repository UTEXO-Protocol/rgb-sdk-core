// ─── Bitcoin / Network ────────────────────────────────────────────────────────

export type BitcoinNetwork =
  | 'mainnet'
  | 'testnet'
  | 'testnet4'
  | 'regtest'
  | 'signet'
  /** A signet with its own challenge; rgb-lib's `SignetCustom`. */
  | 'signet_custom'
  | 'utexo';

// ─── Wallet backup ────────────────────────────────────────────────────────────

export interface FailTransfersRequest {
  batchTransferIdx?: number;
  noAssetOnly?: boolean;
  skipSync?: boolean;
}

export interface WalletBackupResponse {
  message: string;
  backupPath: string;
}

// ─── VSS (Versioned Storage Service) backup ───────────────────────────────────

/**
 * VSS backup identity — the three values every backup call needs.
 *
 * Encryption is always on (client-side, in the runtime) and the backup
 * schedule is the SDK's own concern, so neither is a parameter here.
 */
export interface VssBackupConfig {
  serverUrl: string;
  storeId: string;
  /** Signing key as a hex-encoded 32-byte secret key string. */
  signingKey: string;
}

/** Information about the current VSS backup status for a wallet. */
export interface VssBackupInfo {
  /** The server holds a backup for this wallet. */
  backupExists: boolean;
  /** Version of the server copy; null when there is none. */
  serverVersion?: number | null;
  /** The local state changed since the last upload. */
  backupRequired: boolean;
  /** Error of the most recent failed upload; null after a success. */
  lastBackupError?: string | null;
}

// ─── RGB amounts ──────────────────────────────────────────────────────────────

/**
 * An RGB amount the caller passes in, in base units (u64): a safe-integer
 * `number`, a `bigint`, or a decimal string such as `"18446744073709551615"`.
 * Engines convert it with `normalizeAmount()` and reject anything that is
 * not an integer in 0..u64::MAX with `INVALID_AMOUNT`, before any engine
 * call.
 *
 * RGB amounts the core types return are always `bigint`. BTC amounts in sats
 * stay `number` (21 × 10^14 sats fit `Number.MAX_SAFE_INTEGER`).
 *
 * `JSON.stringify` throws on `bigint`: convert with `String()` (or a
 * replacer) before serializing.
 */
export type AmountInput = number | bigint | string;

// ─── Core request / response models ──────────────────────────────────────────

export interface WitnessData {
  amountSat: number;
  /** u64: pass a `bigint` or a decimal string above 2^53. */
  blinding?: AmountInput;
}

/** amount is optional — omit to receive any amount */
export interface InvoiceRequest {
  /** RGB base units; omit to receive any amount. */
  amount?: AmountInput;
  assetId?: string;
  minConfirmations?: number;
  /** Invoice lifetime in seconds from now. Ignored when `expirationTimestamp` is set. */
  durationSeconds?: number;
  /**
   * Absolute expiry as a Unix timestamp in **seconds** (UTC). Wins over
   * `durationSeconds` when both are set. rgb-lib takes
   * `now ≤ t ≤ now + 10 years` (`validateReceiveExpiration`); anything else
   * rejects with `INVALID_PARAMS`.
   */
  expirationTimestamp?: number;
  /**
   * Transport endpoints the invoice names (for example
   * `rpcs://proxy.example.com/json-rpc`). Omit for the engine's default.
   * rgb-lib takes **at most one** (`MAX_TRANSPORT_ENDPOINTS`,
   * `validateTransportEndpoints`); more rejects with `INVALID_PARAMS`.
   */
  transportEndpoints?: string[];
}

export interface Recipient {
  recipientId: string;
  witnessData?: WitnessData;
  amount: AmountInput;
  transportEndpoints: string[];
}

export type BatchRecipient = {
  recipientId: string;
  /** `blinding` is u64: pass a `bigint` or a decimal string above 2^53. */
  witnessData?: { amountSat: string; blinding?: AmountInput | null } | null;
  assignment: { Fungible: AmountInput };
  transportEndpoints: string[];
};

export type RecipientMap = Record<string, BatchRecipient[]>;

export interface IssueAssetNiaRequestModel {
  ticker: string;
  name: string;
  /** Base units per allocation; the total must be at most u64::MAX. */
  amounts: AmountInput[];
  precision: number;
}

export interface IssueAssetIfaRequestModel {
  /**
   * Optional (rgb-lib 0.3.0-beta.9). Omit it or pass `null` to issue without
   * a ticker. A given ticker has 1 to 16 Unicode code points
   * (`[...ticker].length`, not `ticker.length`), any case; otherwise the call
   * rejects with `INVALID_PARAMS` (rgb-lib `InvalidTicker`).
   */
  ticker?: string | null;
  name: string;
  precision: number;
  /** Base units per allocation; the total must be at most u64::MAX. */
  amounts: AmountInput[];
  /** Base units per inflation right; the total must be at most u64::MAX. */
  inflationAmounts: AmountInput[];
  rejectListUrl: string | null;
  /** Issue a link right with the asset. Default `false`. */
  linkRight?: boolean;
  /** The contract this asset is linked from (its contract ID). Default none. */
  linkedFromContract?: string | null;
  /**
   * Skip rgb-lib's checks of the linked contract. Default `false`. Only for
   * a linked contract the wallet cannot check (not yet known to it).
   */
  skipContractChecks?: boolean;
}

export interface SendAssetBeginRequestModel {
  invoice: string;
  witnessData?: WitnessData;
  assetId?: string;
  /**
   * RGB base units; required when the invoice names no amount. With an
   * invoice that names one, omit it to send that amount: another amount is
   * sent as given, as rgb-lib does, and the receiver may refuse it.
   */
  amount?: AmountInput;
  donation?: boolean;
  feeRate?: number;
  minConfirmations?: number;
  /** Skip the wallet sync the node performs before building the transfer. */
  skipSync?: boolean;
}

export interface SendAssetEndRequestModel {
  signedPsbt: string;
  skipSync?: boolean;
}

export interface SendResult {
  txid: string;
  batchTransferIdx: number;
  /** rgb-lib's entropy for the transfer's seal blindings (u64). */
  entropy: bigint;
}

export interface OperationResult {
  txid: string;
  batchTransferIdx: number;
  /** rgb-lib's entropy for the transfer's seal blindings (u64). */
  entropy: bigint;
}

export interface CreateUtxosBeginRequestModel {
  upTo?: boolean;
  num?: number;
  size?: number;
  feeRate?: number;
}

export interface CreateUtxosEndRequestModel {
  signedPsbt: string;
  skipSync?: boolean;
}

export interface InflateAssetIfaRequestModel {
  assetId: string;
  /** Base units per new allocation; the total must be at most u64::MAX. */
  inflationAmounts: AmountInput[];
  feeRate?: number;
  minConfirmations?: number;
}

export interface InflateEndRequestModel {
  signedPsbt: string;
}

export interface SendBtcBeginRequestModel {
  address: string;
  amount: number;
  feeRate: number;
  skipSync?: boolean;
}

/** A begun BTC operation that still reserves its inputs. */
export interface PendingVanillaTx {
  txid: string;
  type: 'CreateUtxos' | 'Drain' | 'SendBtc';
}

export interface SendBtcEndRequestModel {
  signedPsbt: string;
  skipSync?: boolean;
}

/** Canonical fee-estimation result. */
export interface GetFeeEstimationResponse {
  feeRate: number;
}

// ─── Transactions & Transfers ─────────────────────────────────────────────────

/**
 * Transaction kinds emitted by RLN.
 *
 * `SendBtc` and `Incoming` are emitted by the node; they previously had no
 * core counterpart and were folded into `'User'`, losing information.
 */
export type TransactionType =
  | 'RgbSend'
  | 'Drain'
  | 'CreateUtxos'
  | 'SendBtc'
  | 'Incoming'
  | 'User';

export interface BlockTime {
  height: number;
  timestamp: number;
}

export interface Transaction {
  transactionType: TransactionType;
  txid: string;
  received: number;
  sent: number;
  fee: number;
  confirmationTime?: BlockTime;
}

export type TransferKind =
  | 'Issuance'
  | 'ReceiveBlind'
  | 'ReceiveWitness'
  | 'Send'
  | 'Inflation'
  | 'Burn';

export type Outpoint = {
  txid: string;
  vout: number;
};

/** rgb-lib `Assignment` variants. */
export type AssignmentType =
  | 'Fungible'
  | 'NonFungible'
  | 'InflationRight'
  | 'LinkRight'
  | 'MintRight'
  | 'Any';

export type Assignment = {
  type: AssignmentType;
  /** RGB base units (u64). */
  amount?: bigint;
};

export interface Transfer {
  idx: number;
  batchTransferIdx: number;
  /** Unix timestamp in **seconds** (UTC). Multiply by 1000 for `new Date()`. */
  createdAt: number;
  /** Unix timestamp in **seconds** (UTC). Multiply by 1000 for `new Date()`. */
  updatedAt: number;
  status: TransferStatus;
  requestedAssignment?: Assignment;
  assignments: Assignment[];
  kind: TransferKind;
  txid?: string;
  recipientId?: string;
  receiveUtxo?: Outpoint;
  changeUtxo?: Outpoint;
  /**
   * Absolute expiry as a Unix timestamp in **seconds** (UTC) — not a duration.
   * Undefined means no expiry.
   */
  expiration?: number;
  transportEndpoints: {
    endpoint: string;
    transportType: string;
    used: boolean;
  }[];
  invoiceString?: string;
  consignmentPath?: string;
}

/**
 * Mirrors rgb-lib `TransferStatus` (src/database/enums.rs).
 * `Settled` and `Failed` are the only final states.
 */
export type TransferStatus =
  | 'WaitingCounterparty'
  | 'WaitingSafeHeight'
  | 'WaitingBroadcast'
  | 'WaitingConfirmations'
  | 'Settled'
  | 'Failed'
  | 'Initiated';

// ─── UTXOs & Balances ─────────────────────────────────────────────────────────

export interface Unspent {
  utxo: Utxo;
  rgbAllocations: RgbAllocation[];
  pendingBlinded: number;
}

export interface Utxo {
  outpoint: {
    txid: string;
    vout: number;
  };
  btcAmount: number;
  colorable: boolean;
  exists: boolean;
}

export interface RgbAllocation {
  assetId?: string;
  assignment: Assignment;
  settled: boolean;
}

/** RGB balance of an asset, in base units (u64). */
export interface Balance {
  settled: bigint;
  future: bigint;
  spendable: bigint;
}

/** BTC balance of one keychain, in sats. */
export interface SatBalance {
  settled: number;
  future: number;
  spendable: number;
}

export interface BtcBalance {
  vanilla: SatBalance;
  colored: SatBalance;
}

// ─── Invoices ─────────────────────────────────────────────────────────────────

export interface InvoiceReceiveData {
  invoice: string;
  recipientId: string;
  /** Unix seconds; rgb-lib always sets one. */
  expirationTimestamp: number;
  batchTransferIdx: number;
  /** The invoice's public key (rgb-lib `ReceiveData.publicKey`). */
  publicKey: string;
  /**
   * A witness receive's address, which a later witness receive can reuse;
   * absent for a blind receive.
   */
  address?: string;
}

export interface InvoiceData {
  invoice: string;
  recipientId: string;
  assetSchema?: AssetSchema;
  assetId?: string;
  network: BitcoinNetwork;
  assignment: Assignment;
  assignmentName?: string;
  expirationTimestamp: number | null;
  transportEndpoints: string[];
}

// ─── Assets ───────────────────────────────────────────────────────────────────

export enum AssetIface {
  RGB20 = 'RGB20',
  RGB21 = 'RGB21',
  RGB25 = 'RGB25',
}

export enum AssetSchema {
  Nia = 'Nia',
  Uda = 'Uda',
  Cfa = 'Cfa',
  /** Core already models IFA (`AssetIfa`, `IssueAssetIfaRequestModel`,
   *  `ListAssets.ifa`); the enum was the one place it was missing. */
  Ifa = 'Ifa',
  Bfa = 'Bfa',
}

/** rgb-lib `Media`: every field is always present. */
export interface Media {
  filePath: string;
  digest: string;
  mime: string;
}

export interface AssetNIA {
  assetId: string;
  assetIface?: AssetIface;
  ticker: string;
  name: string;
  details?: string | null;
  precision: number;
  /** Base units (u64). */
  issuedSupply: bigint;
  timestamp: number;
  addedAt: number;
  balance: Balance;
  media?: Media | null;
}

export interface AssetIfa {
  assetId: string;
  /**
   * `null` when the asset was issued without a ticker (rgb-lib 0.3.0-beta.9),
   * as `AssetMetadata.ticker` for the same asset.
   */
  ticker: string | null;
  name: string;
  details?: string;
  precision: number;
  /** Base units (u64). */
  initialSupply: bigint;
  /** Base units (u64). */
  maxSupply: bigint;
  /** Base units (u64). */
  knownCirculatingSupply: bigint;
  timestamp: number;
  addedAt: number;
  balance: Balance;
  media?: Media;
  rejectListUrl?: string;
}

export type AssetUDA = {
  assetId: string;
  ticker: string;
  name: string;
  details?: string;
  precision: number;
  timestamp: number;
  addedAt: number;
  balance: Balance;
  token?: {
    index: number;
    ticker?: string;
    name?: string;
    details?: string;
    embeddedMedia: boolean;
    media?: Media;
    attachments: Array<{
      key: number;
      filePath: string;
      mime: string;
      digest: string;
    }>;
    reserves: boolean;
  };
};

export type AssetCFA = {
  assetId: string;
  name: string;
  details?: string;
  precision: number;
  /** Base units (u64). */
  issuedSupply: bigint;
  timestamp: number;
  addedAt: number;
  balance: Balance;
  media?: Media;
};

export type ListAssets = {
  nia: AssetNIA[];
  uda: AssetUDA[];
  cfa: AssetCFA[];
  ifa: AssetIfa[];
};

/** RGB balance of an asset, in base units (u64). */
export interface AssetBalance {
  settled?: bigint;
  future?: bigint;
  spendable?: bigint;
  offchainOutbound?: bigint;
  offchainInbound?: bigint;
}

// ─── Public keys ──────────────────────────────────────────────────────────────

export interface PublicKeys {
  xpub: string;
  accountXpubVanilla: string;
  accountXpubColored: string;
  masterFingerprint: string;
}

// ─── UTEXO Protocol — Lightning ───────────────────────────────────────────────

export interface LightningAsset {
  assetId: string;
  amount: number;
}

export interface CreateLightningInvoiceRequestModel {
  amountSats?: number;
  /** Omit for a BTC-only invoice. */
  asset?: LightningAsset;
  expirySeconds?: number;
  /** Pre-image hash for a HODL invoice. */
  paymentHash?: string | null;
  minFinalCltvExpiryDelta?: number | null;
}

export interface LightningReceiveRequest {
  lnInvoice: string;
  expiresAt?: number;
  requestId?: string;
}

export interface LightningSendRequest {
  txid: string;
  status?: string;
  consignmentEndpoint?: string;
}

export interface GetLightningSendFeeEstimateRequestModel {
  invoice: string;
  assetId?: string;
}

export interface PayLightningInvoiceRequestModel {
  lnInvoice: string;
  amount?: number;
  assetId?: string;
  /** RGB asset amount for an asset-denominated payment. */
  assetAmount?: number;
}

export interface ListLightningPaymentsResponse {
  payments: LightningSendRequest[];
}

// ─── UTEXO Protocol — Onchain ─────────────────────────────────────────────────

export interface OnchainReceiveRequestModel extends InvoiceRequest {
  /** RGB base units; omit to receive any amount. */
  amount?: AmountInput;
  assetId?: string;
  /** Witness (vs blinded) receive. Default `true`. */
  witness?: boolean;
}

/** Full receive data — both platforms have all of this available. */
export interface OnchainReceiveResponse {
  invoice: string;
  recipientId?: string;
  expirationTimestamp?: number | null;
  batchTransferIdx?: number;
}

/** Mirrors {@link SendAssetBeginRequestModel} so one model serves both paths. */
export interface OnchainSendRequestModel {
  invoice: string;
  assetId?: string;
  /**
   * RGB base units; required when the invoice names no amount. With an
   * invoice that names one, omit it to send that amount: another amount is
   * sent as given, as rgb-lib does, and the receiver may refuse it.
   */
  amount?: AmountInput;
  witnessData?: WitnessData;
  donation?: boolean;
  feeRate?: number;
  minConfirmations?: number;
  skipSync?: boolean;
}

export interface OnchainSendEndRequestModel {
  invoice: string;
  signedPsbt: string;
}

export interface OnchainSendResponse extends SendResult {}

/**
 * Result of an end step (`onchainSendEnd`, `inflateEnd`). `entropy` is absent
 * when the end is repeated after a lost response: the engine then rebuilds the
 * result from the wallet's transfers, which do not keep the entropy.
 */
export interface OperationEndResult {
  txid: string;
  batchTransferIdx: number;
  /** rgb-lib's entropy for the transfer's seal blindings (u64). */
  entropy?: bigint;
}

/**
 * What `beginEnd.onchainSendBegin` and `onchainSendBatchBegin` return
 * (rgb-lib `SendBeginResult`). The begin reserves the inputs and records the
 * transfers under `batchTransferIdx`: to abandon it without broadcasting,
 * call `failTransfers({ batchTransferIdx })`.
 */
export interface OnchainSendBeginResult {
  /** Unsigned PSBT (base64) to sign and pass to `onchainSendEnd`. */
  psbt: string;
  /** Batch transfer of the begun send. */
  batchTransferIdx: number;
}

/** One recipient of {@link OnchainSendBatchRequestModel}. */
export interface OnchainSendBatchRecipient {
  /** RGB invoice of the recipient. */
  invoice: string;
  /** Required when the invoice names no asset; must match it when it does. */
  assetId?: string;
  /**
   * RGB base units; required when the invoice names no amount. With an
   * invoice that names one, omit it to send that amount: another amount is
   * sent as given, as rgb-lib does, and the receiver may refuse it.
   */
  amount?: AmountInput;
  /** Required for a witness invoice: the BTC the recipient's output gets. */
  witnessData?: WitnessData;
}

/**
 * Several RGB transfers in one Bitcoin transaction (rgb-lib `send` with a
 * recipient map). Recipients of the same asset go into one asset entry of the
 * map; each recipient ID may appear only once.
 */
export interface OnchainSendBatchRequestModel {
  /** At least one. */
  recipients: OnchainSendBatchRecipient[];
  donation?: boolean;
  /** sat/vB. */
  feeRate?: number;
  minConfirmations?: number;
  /**
   * Absolute expiry of the transfers as a Unix timestamp in **seconds**
   * (UTC); omit for the engine's default. rgb-lib takes
   * `now + 5 min ≤ t ≤ now + 10 years` and, unless `donation`,
   * `t ≤ earliest invoice expiry − 10 min` (`validateSendExpiration`);
   * anything else rejects with `INVALID_PARAMS`.
   */
  expirationTimestamp?: number;
}
