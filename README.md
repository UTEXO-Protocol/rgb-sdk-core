# @utexo/rgb-sdk-core

[![npm](https://img.shields.io/npm/v/@utexo/rgb-sdk-core)](https://www.npmjs.com/package/@utexo/rgb-sdk-core)
[![license](https://img.shields.io/npm/l/@utexo/rgb-sdk-core)](LICENSE)

The shared core of the UTEXO RGB SDK: the wallet engine contract, types, errors and key helpers. Pure TypeScript with no React Native, Node or browser dependencies.

> [!TIP]
> Building a wallet app? Start with [`@utexo/rgb-sdk`](https://www.npmjs.com/package/@utexo/rgb-sdk) and one of the [engines](#engines). They depend on this package and re-export what apps need. Install it directly to write an engine, share types, or use the key helpers.

## Engines

| Engine                                                                              | Platform                    | Protocol                |
| ----------------------------------------------------------------------------------- | --------------------------- | ----------------------- |
| [`@utexo/rgb-sdk-rn`](https://github.com/UTEXO-Protocol/rgb-sdk-rn) (`RgbLibRn`)    | React Native (iOS, Android) | RGB on-chain (`RGB_L1`) |
| [`@utexo/rgb-sdk-web`](https://github.com/UTEXO-Protocol/rgb-sdk-web) (`RgbLibWeb`) | Browser                     | RGB on-chain (`RGB_L1`) |

Both implement the engine contract from this package; [`@utexo/rgb-sdk`](https://github.com/UTEXO-Protocol/rgb-sdk) wraps either one in `UTEXOWallet`.

## Installation

```bash
npm install @utexo/rgb-sdk-core
```

## What's inside

| Area            | Exports                                                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Engine contract | `SharedWalletApi`, extension interfaces (`RestartableWalletApi`, `FileBackupApi`, `BackupExportApi`, `BackupRestoreApi`, `VssBackupApi`, `VssRestoreApi`, `VssBackupInfoApi`, `VssFenceApi`, `BurnApi`, `ConsignmentApi`, `ReceivedMintApi`, …), `IPendingVanillaTxs`, `assertEngineContract` |
| Errors          | `isEngineError`, `EngineContractError`, `SDKError` and subclasses (`ValidationError`, `CryptoError`, `NetworkError`, …)                   |
| Keys            | `generateKeys`, `deriveKeysFromMnemonic`, `signMessage`, `verifyMessage`, PSBT helpers (`getPsbtTxid`, …) and VSS helpers                                            |
| Types           | wallet, asset, transfer and invoice models; network constants and default endpoints                                                       |
| Conformance     | `@utexo/rgb-sdk-core/conformance`: test suite for engine implementations                                                                  |

## Keys

```ts
import { generateKeys, deriveKeysFromMnemonic } from '@utexo/rgb-sdk-core';

const keys = await generateKeys('utexo'); // { mnemonic, xpub, accountXpubVanilla, … }
const same = await deriveKeysFromMnemonic('utexo', keys.mnemonic);
```

Networks: `mainnet`, `testnet`, `testnet4`, `signet`, `signet_custom`, `regtest` and `utexo`. `signet_custom` (a signet with its own challenge) uses the keys of `signet` and has no default endpoints: `resolveIndexerUrl()` and `resolveTransportEndpoint()` throw `ConfigurationError` without an explicit one.

`generateKeys()` needs a secure `crypto.getRandomValues`. `signMessage()`, `verifyMessage()`, `detectPsbtType()` and `validateBase64()` also need a global `Buffer`. React Native apps install them with `react-native-get-random-values` and `buffer` (see the `@utexo/rgb-sdk-rn` README).

## Amounts

RGB amounts are u64 base units. Every RGB amount the SDK returns is a `bigint` (balances, supplies, transfer and assignment amounts); every RGB amount it takes is an `AmountInput`: a safe-integer `number`, a `bigint` or a decimal string. BTC amounts in sats stay `number`.

```ts
import { normalizeAmount, normalizeIssuanceAmounts } from '@utexo/rgb-sdk-core';

normalizeAmount('18446744073709551615'); // 18446744073709551615n (u64::MAX)
normalizeAmount(1.5);                   // throws InvalidAmountError, code INVALID_AMOUNT
normalizeIssuanceAmounts([2n ** 63n, 2n ** 63n]); // throws: the total is above u64::MAX

const { settled } = await wallet.getAssetBalance(assetId); // bigint
JSON.stringify({ settled: String(settled) });                // JSON has no bigint
```

Engines call `normalizeAmount` on every input amount, so a value that is not an integer in 0..u64::MAX is rejected with `INVALID_AMOUNT` before any wallet call.

## Errors

Every engine rejects with an `EngineError`: a stable `code`, the public `operation` and the `protocol`. Check it by shape, which also works across duplicated copies of the SDK:

```ts
import { isEngineError } from '@utexo/rgb-sdk-core';

try {
  await wallet.getBtcBalance();
} catch (error) {
  if (isEngineError(error, 'WALLET_NOT_INITIALIZED')) {
    await wallet.init();
  } else {
    throw error;
  }
}
```

Shared codes: `INVALID_PARAMS`, `INVALID_AMOUNT`, `UNSUPPORTED_CAPABILITY`, `WALLET_NOT_INITIALIZED`, `WALLET_OFFLINE`, `WALLET_INVALID_STATE`, `WALLET_DISPOSED` and `ENGINE_CONTRACT_MISMATCH`. Engines add their own; each engine's README lists them.

## Writing an engine

An engine is a class that implements `SharedWalletApi`, declares `contractVersion: '2'` and `protocol`, and optionally implements extension interfaces. `UTEXOWallet` from `@utexo/rgb-sdk` accepts any such engine.

Check it with the conformance suite in your tests:

```ts
import { runEngineConformanceChecks } from '@utexo/rgb-sdk-core/conformance';

runEngineConformanceChecks({
  name: 'my-engine',
  engineClass: MyEngine,
  createEngineSync: () => new MyEngine(params, keys),
  // Optional: a ready engine (a fake runtime is fine) for the call checks.
  createEngine: async () => readyEngineOverFakes(),
  extensions: ['restartable', 'fileBackup'],
});
```

With `createEngine`, the suite also calls the engine: `drainTo` and `beginEnd.drainToBegin` must reject without `destroyAssets: true`, an empty `onchainSendBatch` and an unknown `refresh` filter status must reject with `INVALID_PARAMS`, and RGB amounts must come back as `bigint`, sats as `number`.

`WalletMaintenanceApi.drainTo({ address, feeRate?, destroyAssets: true })` spends every UTXO of the wallet, the colored ones too, so **every RGB asset of the wallet is destroyed**. Without `destroyAssets: true` it rejects with `INVALID_PARAMS`. To move BTC only, use `sendBtc`.

`onchainSendBatch({ recipients, donation?, feeRate?, minConfirmations?, expirationTimestamp?, skipSync? })` pays several RGB invoices, of one or more assets, in one transaction. `beginEnd.onchainSendBatchBegin` returns its PSBT; `onchainSendEnd` finishes it.

`ReceivedMintApi` (`receivedMint`) is for a wallet that receives BFA mints: `getReceivedMint(recipientId, { refreshIncoming })` returns the checked mint terms the EVM lock has to match (`opid`, `lockId`, `amount`, `beforeBlock`, `evmChainId`, `bridgeContract`; integers as decimal strings), plus `assetId` when the engine can read it from the checked consignment, or `undefined` while no checked mint is ready. `refreshIncoming: true` first refreshes the wallet's pending incoming transfers only.

`IPendingVanillaTxs` is for an engine whose `beginEnd` can cancel a prepared BTC transaction: `listPendingVanillaTxs()` and `abortPendingVanillaTx(txid)`, with the `txid` from `getPsbtTxid(psbt)`. It is optional and not an `extensions` entry.

It uses the Jest or Vitest globals; with another runner, pass `describe`, `it` and `expect`.

The contract is versioned: a change that breaks engines or apps gets a new `contractVersion`, and `UTEXOWallet` refuses an engine whose version it does not support.

## License

[MIT](LICENSE)
