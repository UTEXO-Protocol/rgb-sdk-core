/**
 * Data types of the engine contract (`SharedWalletApi`).
 *
 * These are adapter models: what an engine adapter returns after mapping its
 * runtime's output, not raw native or WASM data. They cover RGB 0.11.2 data:
 * Mint/Link transfer kinds, the BFA schema, and exact base-unit amounts for
 * transfers and assignments. An engine does not have to produce every variant
 * of a union.
 *
 * Amounts: every RGB amount an adapter returns is a `bigint` in base units
 * (u64), exact. Every RGB amount it takes is an `AmountInput` (`number |
 * bigint | string`), normalised with `normalizeAmount()`. BTC amounts in sats
 * stay `number`.
 *
 * The older `Transfer` / `Unspent` / `InvoiceData` / `ListAssets` types are
 * still those of `IUTEXOProtocol`; they follow the same amount rule.
 */

import type { Network } from '../crypto/types';
import type {
  AmountInput,
  AssetSchema,
  AssignmentType,
  Balance,
  InvoiceData,
  InvoiceRequest,
  ListAssets,
  OnchainReceiveRequestModel,
  Outpoint,
  Transfer,
  TransferKind,
  TransferStatus,
  Unspent,
} from './wallet-model';

/** Which engine family a wallet instance belongs to. */
export type WalletProtocol = 'RGB_L1' | 'RGB_LN';

export interface WalletIdentity {
  /** Stable wallet ID reported by the engine. */
  id: string;
  protocol: WalletProtocol;
  network: Network;
}

/** `getNetworkInfo()` result: the chain as the engine's indexer sees it. */
export interface WalletNetworkInfo {
  network: string;
  /** Absent when the engine's indexer reports no height. */
  blockHeight?: number;
}

/**
 * Address reuse options of an rgb-lib engine (rgb-lib `addressReuseVanilla`
 * and `addressReuseColoredAuto`). Engines take them in their own open or
 * restore parameters; this type fixes what they mean.
 *
 * Both settings are part of the wallet's identity: rgb-lib stores them with
 * the wallet and in its backups and never changes them.
 * - **Omitted:** the engine uses the value stored in the wallet or the backup
 *   being restored. A new wallet gets `false`.
 * - **Given:** checked strictly. A value that differs from the stored one
 *   rejects with `WALLET_SETTING_MISMATCH` (`setting` is the option name
 *   below, `expected` the stored value, `provided` the given one), before
 *   the wallet opens or the restore replaces any state.
 */
export interface AddressReuseOptions {
  /** Reuse one vanilla (BTC) receive address. */
  reuseAddresses?: boolean;
  /** Reuse colored addresses automatically. */
  reuseColoredAddresses?: boolean;
}

/** Read options for balance, unspent and transaction listings. */
export interface ReadOptions {
  /**
   * Read the local wallet state without syncing first. Default `false`.
   *
   * It forbids synchronization only, not all network access. An engine must
   * honor it: one whose runtime never syncs on read must sync explicitly when
   * the flag is `false`.
   */
  skipSync?: boolean;
}

/** Asset schema names as the engines report them. */
export type AssetSchemaName = 'Nia' | 'Cfa' | 'Uda' | 'Ifa' | 'Bfa';

/** Amount a transfer moves. */
export interface TransferAmount {
  /** Base units (u64), exact. */
  amount?: bigint;
}

export interface WalletAssignment {
  type: AssignmentType | 'MintRight' | 'LinkRight';
  /** Base units (u64), exact; for `Fungible` and `InflationRight`. */
  amount?: bigint;
}

export type WalletTransfer = Omit<
  Transfer,
  'kind' | 'assignments' | 'requestedAssignment' | 'changeUtxo'
> &
  TransferAmount & {
    kind: TransferKind | 'Mint' | 'Link';
    assignments: WalletAssignment[];
    requestedAssignment?: WalletAssignment;
    /**
     * Every change output of the transfer; empty when it has none. Optional
     * in the contract: engines that do not report change omit it.
     */
    changeUtxos?: Outpoint[];
    /** @deprecated A transfer can have several change outputs; use `changeUtxos`. This is its first element. */
    changeUtxo?: Outpoint;
  };

export type WalletUnspent = Omit<Unspent, 'rgbAllocations'> & {
  rgbAllocations: {
    assetId?: string;
    assignment: WalletAssignment;
    settled: boolean;
  }[];
};

export type WalletInvoiceData = Omit<
  InvoiceData,
  'assignment' | 'assetSchema'
> & {
  assignment: WalletAssignment;
  assetSchema?: AssetSchema | 'Bfa';
  publicKey?: string;
  encryption?: 'Required' | 'Optional' | 'Unsupported';
  unknownQueryParams?: Readonly<Record<string, string>>;
};

/**
 * Assignment an RGB invoice requests. `Fungible` and `InflationRight` need
 * `amount`; the others take none. Omitted: `Fungible` when `amount` is set,
 * otherwise `Any`.
 */
export type ReceiveAssignmentKind =
  | 'Fungible'
  | 'NonFungible'
  | 'InflationRight'
  | 'MintRight'
  | 'Any';

export type ReceiveParams = InvoiceRequest & {
  assignmentKind?: ReceiveAssignmentKind;
};

export type OnchainReceiveParams = OnchainReceiveRequestModel & {
  assignmentKind?: ReceiveAssignmentKind;
};

/** BFA asset as listed by the engine. */
export interface AssetBfa {
  assetId: string;
  /**
   * `null` when the asset was issued without a ticker (rgb-lib 0.3.0-beta.9).
   * The same asset has no `ticker` in `AssetMetadata`: lists give `null`,
   * metadata leaves the field out.
   */
  ticker: string | null;
  name: string;
  details?: string;
  precision: number;
  /** Supply issued at creation, in base units, when the engine reports it (current rgb-lib does not). */
  initialSupply?: bigint;
  /** Supply known to circulate, in base units, as read from the bridge contract, when the engine reports it. */
  knownCirculatingSupply?: bigint;
  timestamp: number;
  addedAt: number;
  balance: Balance & { offchainOutbound?: bigint; offchainInbound?: bigint };
  media?: { filePath: string; digest: string; mime: string };
  rejectListUrl?: string;
}

export type WalletListAssets = ListAssets & { bfa: AssetBfa[] };

export interface ListAssetsOptions {
  filterAssetSchemas?: AssetSchemaName[];
}

// ── BFA extension ────────────────────────────────────────────────────────────

/** What this engine build and session can do right now. */
export interface BfaCapabilities {
  burn: boolean;
  consignment: boolean;
  bfa: boolean;
}

/**
 * What the EVM lock of a received BFA mint has to match, once the wallet has
 * checked the mint. The RGB amount is a `bigint`; the EVM values are exact
 * decimal strings.
 */
export interface ReceivedMint {
  /**
   * Asset of the consignment the wallet checked for this mint. Absent when the
   * engine cannot read it from that consignment.
   */
  assetId?: string;
  /** ID of the mint operation. */
  opid: string;
  /** ID the lock has to be made for (hex), committing to the mint operation and its TX. */
  lockId: string;
  /** Amount minted, in base units (u64), that the lock has to match. */
  amount: bigint;
  /** EVM block the lock has to be included before. */
  beforeBlock: string;
  /** EIP-155 chain ID of the EVM chain of the asset's bridge contract. */
  evmChainId: string;
  /** Address of the asset's bridge contract, where the lock has to be made. */
  bridgeContract: string;
}

/** Options for `ReceivedMintApi.getReceivedMint`. */
export interface ReceivedMintOptions {
  /**
   * Refresh the wallet's pending incoming transfers first (online), so a mint
   * consignment that arrived is checked. Outgoing transfers are not refreshed,
   * so no send or burn is initiated or progressed. Default `false` (offline).
   */
  refreshIncoming?: boolean;
}

export interface BurnParams {
  assetId: string;
  /** Base units, at least 1. */
  amount: AmountInput;
  /** 32-byte commitment encoded as 64 hex characters, without 0x. */
  burnRecipient?: string;
  /** Positive integer sat/vB. */
  feeRate: number;
  minConfirmations: number;
}

export interface BurnResult {
  txid: string;
  batchTransferIdx: number;
  /** Exact native entropy when supplied by the backend. */
  entropy?: string;
}

// ── Transfer refresh ─────────────────────────────────────────────────────────

/** Transfer statuses a refresh can be limited to (rgb-lib `RefreshTransferStatus`). */
export type RefreshFilterStatus = Extract<
  TransferStatus,
  | 'WaitingCounterparty'
  | 'WaitingSafeHeight'
  | 'WaitingBroadcast'
  | 'WaitingConfirmations'
>;

/** One refresh filter (rgb-lib `RefreshFilter`). */
export interface RefreshFilter {
  status: RefreshFilterStatus;
  /** `true` for incoming transfers, `false` for outgoing ones. */
  incoming: boolean;
}

/** Options of `refresh()`. */
export interface RefreshOptions extends ReadOptions {
  /** Refresh only the transfers of this asset. Omit for all assets. */
  assetId?: string;
  /**
   * Refresh only the transfers that match at least one filter. Omit, or pass
   * an empty array, for all pending transfers.
   */
  filter?: RefreshFilter[];
}

export interface RefreshFailure {
  name: string;
  message: string;
}

export interface RefreshedTransfer {
  updatedStatus?: TransferStatus;
  failure?: RefreshFailure;
}

export interface RefreshTransfersResult {
  /** Keys are batch transfer IDs, not the individual `Transfer.idx`. */
  transfers: Record<number, RefreshedTransfer>;
}

// ── Extension models ─────────────────────────────────────────────────────────

/** `checkIndexerUrl()` result. */
export interface IndexerUrlInfo {
  /** Lowercase protocol name, e.g. `electrum` or `esplora`. */
  indexerProtocol: string;
}

/** Contract metadata; supplies are exact base units (u64). */
export interface AssetMetadata {
  assetSchema: AssetSchemaName;
  name: string;
  precision: number;
  /**
   * Absent for CFA, and for IFA/BFA issued without a ticker (where
   * `listAssets()` gives `ticker: null` for the same asset).
   */
  ticker?: string;
  details?: string;
  /** **Unix seconds**. */
  timestamp: number;
  initialSupply: bigint;
  maxSupply: bigint;
  knownCirculatingSupply: bigint;
  /** RGB_L1 only. */
  rejectListUrl?: string;
  /** RGB_L1 only: the contract an IFA/BFA asset was linked from. */
  linkedFromContract?: string;
  /** RGB_L1 only: the contract an IFA/BFA asset was linked to. */
  linkedToContract?: string;
}

export interface IssueAssetCfaParams {
  name: string;
  details?: string | null;
  precision: number;
  /** Base units per allocation; the total must be at most u64::MAX. */
  amounts: AmountInput[];
  /** Local media file (absolute path or `file://` URI) attached to the contract. */
  filePath?: string | null;
}

export interface IssueAssetUdaParams {
  ticker: string;
  name: string;
  details?: string | null;
  precision: number;
  /** Local media file (absolute path or `file://` URI) for the token. */
  mediaFilePath?: string | null;
  /** Local attachment files. */
  attachmentsFilePaths?: string[];
}

// ── Drain ────────────────────────────────────────────────────────────────────

/**
 * Parameters of `drainTo` / `drainToBegin`.
 *
 * **Destroys RGB assets.** A drain spends every UTXO of the wallet, the
 * colored ones included, so every asset allocated to them is lost for good.
 */
export interface DrainToParams {
  /** Bitcoin address that receives everything. */
  address: string;
  /** sat/vB; omit for the engine's default. */
  feeRate?: number;
  /**
   * Consent to destroy every RGB asset of the wallet. Must be `true`: the
   * engine rejects anything else with `INVALID_PARAMS` before any other step.
   */
  destroyAssets: true;
}

/** Parameters of `beginEnd.drainToEnd`. */
export interface DrainToEndParams {
  /** The PSBT `drainToBegin` returned, signed. */
  signedPsbt: string;
}
