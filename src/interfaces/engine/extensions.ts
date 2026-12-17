/**
 * Engine extensions — operations outside the base contract.
 *
 * An engine implements an extension interface directly on its class, so its
 * type says exactly what it can do; there are no stubs. An extension it does
 * not implement is simply absent. Whether an implemented operation can run
 * *right now* (signer, runtime build, connection) is checked at call time.
 *
 * Lightning stays in the legacy groups (`ILightningNode`, `ILightningPayments`,
 * `IAsyncPayments`) until the RLN stage.
 */

import type {
  AssetMetadata,
  BfaCapabilities,
  BurnParams,
  BurnResult,
  DrainToParams,
  IndexerUrlInfo,
  IssueAssetCfaParams,
  IssueAssetUdaParams,
  ReadOptions,
  ReceivedMint,
  ReceivedMintOptions,
  WalletTransfer,
} from '../../types/engine-model';
import type {
  AssetCFA,
  AssetUDA,
  Transaction,
  VssBackupInfo,
  WalletBackupResponse,
} from '../../types/wallet-model';

/** Stop and reopen the same engine instance. */
export interface RestartableWalletApi<TUnlockParams> {
  /** Closes runtime resources; the instance can be reopened. */
  shutdown(): Promise<void>;
  /**
   * Reopens after `shutdown()`, or on a fresh instance. Rejects with
   * `WALLET_INVALID_STATE` while a session is open. With `params`, also
   * unlocks.
   */
  reinit(params?: TUnlockParams): Promise<void>;
}

/**
 * Local, password-protected backup written to a file path (engines with a
 * file system). Restoring the file is engine-specific: it runs before the
 * engine opens a wallet, so it is not a method here.
 */
export interface FileBackupApi {
  exportBackupToFile(params: {
    /** Absolute path the archive is written to. */
    filePath: string;
    password: string;
  }): Promise<WalletBackupResponse>;
}

/**
 * Password-protected backup as bytes, for engines without a file system (a
 * browser). The app stores the bytes where it wants. A backup restores only
 * on the engine that made it.
 */
export interface BackupExportApi {
  /** Encrypted backup of the whole wallet state. */
  exportBackup(params: { password: string }): Promise<Uint8Array>;
}

/** Restore of an `exportBackup()` result into the engine instance. */
export interface BackupRestoreApi {
  /**
   * Replaces the local wallet state with the backup. Allowed only after
   * `init()` and before the wallet connects; rejects with
   * `WALLET_INVALID_STATE` afterwards, and on a wallet with local data unless
   * `overwrite` is true.
   */
  restoreBackup(params: {
    bytes: Uint8Array;
    password: string;
    overwrite?: boolean;
  }): Promise<void>;
}

export interface WalletMaintenanceApi {
  /**
   * Spends **every** UTXO of the wallet to `address`, as rgb-lib `drainTo`
   * does, and returns the txid.
   *
   * **Destroys every RGB asset of the wallet**: the colored UTXOs are spent
   * too, and the assets allocated to them cannot be recovered. It is meant for
   * emptying a wallet for good. To move BTC only, use `sendBtc`.
   *
   * Rejects with `INVALID_PARAMS` unless `destroyAssets` is `true`, before any
   * other check or network call.
   */
  drainTo(params: DrainToParams): Promise<string>;
  /** Removes failed transfers from the local database. */
  deleteTransfers(params?: {
    batchTransferIdx?: number;
    noAssetOnly?: boolean;
  }): Promise<boolean>;
}

/** Burn of RGB assets. Availability per build and wallet is in `getBfaCapabilities()`. */
export interface BurnApi {
  getBfaCapabilities(): Promise<BfaCapabilities>;
  burn(params: BurnParams): Promise<BurnResult>;
}

/** Consignment content. Portable: no filesystem involved. */
export interface ConsignmentApi {
  getBfaCapabilities(): Promise<BfaCapabilities>;
  getConsignment(assetId: string, txid: string): Promise<string>;
}

/** Consignment as a local file. Native engines only. */
export interface ConsignmentFileApi {
  getConsignmentPath(assetId: string, txid: string): Promise<string>;
}

/** Replicate wallet state to a VSS server now. */
export interface VssBackupApi {
  /** Returns the new backup version. */
  backupToVss(): Promise<number>;
}

/** Restore of the wallet state from its VSS backup. */
export interface VssRestoreApi {
  /**
   * Replaces the local wallet state with the server copy. Allowed only after
   * `init()` and before the wallet connects; rejects with
   * `WALLET_INVALID_STATE` afterwards, and on a wallet with local data unless
   * `overwrite` is true.
   */
  restoreFromVss(options?: { overwrite?: boolean }): Promise<void>;
}

/** What the VSS server holds for this wallet. */
export interface VssBackupInfoApi {
  getVssBackupInfo(): Promise<VssBackupInfo>;
}

/** Clear the VSS write fence. Separate from backup: not every VSS engine has it. */
export interface VssFenceApi {
  clearVssFence(params: { password: string }): Promise<void>;
}

/**
 * Message signing. Which key and domain it signs with is defined in the RLN
 * stage; until then no rgb-lib engine implements it.
 */
export interface MessageSigningApi {
  signMessage(message: string): Promise<string>;
  verifyMessage(message: string, signature: string): Promise<boolean>;
}

/** Probe an indexer URL before using it. */
export interface IndexerCheckApi {
  /** Detects the indexer protocol behind `url`. */
  checkIndexerUrl(url: string): Promise<IndexerUrlInfo>;
}

/**
 * The checked BFA mint received on a recipient ID. It reads what the wallet
 * recorded when it checked the mint; offline unless `refreshIncoming` is set.
 */
export interface ReceivedMintApi {
  /**
   * The lock details of the mint paying `recipientId`, or `undefined` when no
   * mint checked by the wallet pays it (not received or checked yet, refused
   * or failed: check the transfer status to tell them apart). `recipientId`
   * must be exactly as the wallet returned it. Checking a mint needs the EVM
   * RPC endpoint of its chain in the online options.
   */
  getReceivedMint(
    recipientId: string,
    options?: ReceivedMintOptions
  ): Promise<ReceivedMint | undefined>;
}

/** Contract metadata of one asset. */
export interface AssetMetadataApi {
  getAssetMetadata(assetId: string): Promise<AssetMetadata>;
}

/** CFA and UDA issuance with media and attachments read from local files. */
export interface FileIssuanceApi {
  issueAssetCfa(params: IssueAssetCfaParams): Promise<AssetCFA>;
  issueAssetUda(params: IssueAssetUdaParams): Promise<AssetUDA>;
}

/** History filtered by one Bitcoin transaction. */
export interface TxidLookupApi {
  /** RGB transfers whose witness transaction is `txid`. */
  listTransfersByTxid(txid: string): Promise<WalletTransfer[]>;
  /** Wallet transactions with this `txid` (zero or one). */
  listTransactionsByTxid(
    txid: string,
    options?: ReadOptions
  ): Promise<Transaction[]>;
}

/** A fresh vanilla (BTC) receive address. */
export interface AddressRotationApi {
  /**
   * Returns a new vanilla receive address. A wallet opened with vanilla
   * address reuse on (rgb-lib `addressReuseVanilla`, the engines'
   * `reuseAddresses: true`) has no new address to give: the method rejects
   * with `UNSUPPORTED_CAPABILITY`, it never returns the reused address.
   */
  rotateVanillaAddress(): Promise<string>;
}
