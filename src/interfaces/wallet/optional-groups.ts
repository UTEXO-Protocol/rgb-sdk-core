/**
 * Optional capability groups — exposed as **carriers**, never as stubs.
 *
 * Each group is reached through an optional property on the wallet
 * (`wallet.psbt`, `wallet.beginEnd`). Presence *is* the type:
 * where a platform cannot perform the group, the property is `undefined` and
 * there is nothing to call. This is what replaces `throw new Error('not
 * implemented')`.
 *
 * Type guards were rejected: `w is T & IGroup` is an **unchecked assertion**,
 * so a capability flag that disagreed with reality would be believed by the
 * compiler.
 *
 * Why these groups are web-only and permanent: web runs two engines — an
 * rgb-lib wallet in wasm *plus* the RLN node — while rn has only the node. The
 * rgb-lib wallet is what hands out PSBTs and begin/end flows; rn's node has no
 * such surface. So `IBeginEndFlows` and `IPsbtSigning` are architectural.
 */

import type { EstimateFeeResult } from '../../crypto/types';
import type {
  CreateUtxosBeginRequestModel,
  CreateUtxosEndRequestModel,
  InflateAssetIfaRequestModel,
  OnchainSendBatchRequestModel,
  OnchainSendBeginResult,
  InflateEndRequestModel,
  OperationResult,
  OnchainSendRequestModel,
  OnchainSendResponse,
  PendingVanillaTx,
  SendAssetEndRequestModel,
  SendBtcBeginRequestModel,
  SendBtcEndRequestModel,
} from '../../types/wallet-model';
import type { DrainToEndParams, DrainToParams } from '../../types/engine-model';

/**
 * PSBT signing — **web only, permanent**. rn has no JS-side PSBT signer; its
 * node signs channel/LDK operations internally, not arbitrary PSBTs handed in
 * from JS.
 */
export interface IPsbtSigning {
  signPsbt(psbt: string, mnemonic?: string): Promise<string>;
  estimateFee(psbtBase64: string): Promise<EstimateFeeResult>;
}

/**
 * Externally-signed begin/end flows — **web only, permanent**.
 *
 * These exist because web has an rgb-lib wallet that can hand out an unsigned
 * PSBT. rn's node performs each of these atomically and signs internally; the
 * atomic forms (`createUtxos`, `sendBtc`, `onchainSend`, `inflate`) are in the
 * core contract and work everywhere.
 *
 * A begin that is never ended keeps what it reserved:
 * - an RGB begin (`onchainSendBegin`, `onchainSendBatchBegin`,
 *   `inflateBegin`) keeps its inputs and transfers until
 *   `failTransfers({ batchTransferIdx })`; `failTransfers` without an index
 *   fails only expired transfers. The send begins return the index.
 *   `inflateBegin` returns only the PSBT: find its index with
 *   `getPsbtTxid(psbt)`, then the `listTransfers` entry with that `txid`;
 * - a BTC begin (`sendBtcBegin`, `createUtxosBegin`, `drainToBegin`) has no
 *   batch transfer: release it with `abortPendingVanillaTx(getPsbtTxid(psbt))`
 *   where the engine implements {@link IPendingVanillaTxs}.
 *
 * Every begin here reserves for real: none of them is a dry run. The end of
 * an RGB begin whose transfer was failed with `failTransfers`, or is no
 * longer `Initiated` for another reason, rejects and broadcasts nothing
 * (rgb-lib 0.3.0-beta.9 `CannotEndTransfer`, for send and inflate alike). A
 * PSBT whose transfer the wallet does not know, e.g. after
 * `deleteTransfers`, is refused with rgb-lib `UnknownTransfer`. Engines may
 * report both with their own code.
 */
export interface IBeginEndFlows {
  createUtxosBegin(params: CreateUtxosBeginRequestModel): Promise<string>;
  createUtxosEnd(params: CreateUtxosEndRequestModel): Promise<number>;

  /** Begins a send; returns the unsigned PSBT and its batch transfer index. */
  onchainSendBegin(
    params: OnchainSendRequestModel
  ): Promise<OnchainSendBeginResult>;
  /**
   * Begins a batch send (`onchainSendBatch`); returns the unsigned PSBT and
   * its batch transfer index. Finish it with `onchainSendEnd`: rgb-lib has one
   * `sendEnd` for both.
   */
  onchainSendBatchBegin(
    params: OnchainSendBatchRequestModel
  ): Promise<OnchainSendBeginResult>;
  /** Ends `onchainSendBegin` and `onchainSendBatchBegin`. */
  onchainSendEnd(
    params: SendAssetEndRequestModel
  ): Promise<OnchainSendResponse>;

  sendBtcBegin(params: SendBtcBeginRequestModel): Promise<string>;
  sendBtcEnd(params: SendBtcEndRequestModel): Promise<string>;

  inflateBegin(params: InflateAssetIfaRequestModel): Promise<string>;
  inflateEnd(params: InflateEndRequestModel): Promise<OperationResult>;

  /**
   * Begins a drain (`drainTo`) and returns the unsigned PSBT that spends
   * **every** UTXO of the wallet, the colored ones included. It reserves them
   * all. A drain has no batch transfer (rgb-lib `drainToBegin` returns only
   * the PSBT), so it returns a string: an abandoned drain is released with
   * `abortPendingVanillaTx`, not `failTransfers`.
   *
   * **Destroys every RGB asset of the wallet** once the signed PSBT is
   * broadcast by `drainToEnd`. Rejects with `INVALID_PARAMS` unless
   * `destroyAssets` is `true`, before any other check or network call.
   */
  drainToBegin(params: DrainToParams): Promise<string>;
  /** Broadcasts the signed drain PSBT; returns the txid. */
  drainToEnd(params: DrainToEndParams): Promise<string>;
}

/**
 * Cancels what `sendBtcBegin`, `createUtxosBegin` and `drainToBegin`
 * prepared: each reserves its BTC inputs until its end or
 * `abortPendingVanillaTx`. `failTransfers`
 * does not release them. For RGB operations use `failTransfers`.
 *
 * Separate from {@link IBeginEndFlows}, so an engine that cannot do this still
 * conforms. An engine that can adds these methods to its `beginEnd`. Neither
 * needs a connection or a signer.
 */
export interface IPendingVanillaTxs {
  /** The begun BTC operations that have not ended and were not aborted. */
  listPendingVanillaTxs(): Promise<PendingVanillaTx[]>;
  /**
   * Forgets a begun BTC operation and releases its inputs. Take `txid` from
   * the PSBT the begin returned, with `getPsbtTxid`. Rejects when no such
   * operation is pending: unknown, ended or already aborted.
   *
   * It does not invalidate a signed PSBT, which anyone who has it can still
   * broadcast. Abort only when the PSBT was never signed, or every signed copy
   * is gone. Do not abort after an end with an unclear result: the transaction
   * may be on the network. Call the end again with the same signed PSBT, or
   * check the transaction's status.
   */
  abortPendingVanillaTx(txid: string): Promise<void>;
}

/**
 * Derived, never stored.
 *
 * Computed from carrier presence so the flags cannot drift from reality:
 *
 *   get capabilities() {
 *     return {
 *       psbtSigning:   this.psbt     !== undefined,
 *       beginEndFlows: this.beginEnd !== undefined,
 *     } as const;
 *   }
 */
export interface WalletCapabilities {
  readonly psbtSigning: boolean;
  readonly beginEndFlows: boolean;
}
