# Changelog

## Unreleased

### Changed

- An engine may send another amount than a fungible invoice requests, as
  rgb-lib does: the engine conformance suite (`runEngineConformanceChecks`,
  with `createEngine`) no longer requires `onchainSendBatch` to reject such an
  amount with `INVALID_PARAMS`. The `amount` docs of `SendAssetBeginRequestModel`,
  `OnchainSendRequestModel` and `OnchainSendBatchRecipient` say so: omit it to
  send the invoice's amount; the receiver may refuse another one.

## 1.0.0-beta.14

Types follow rgb-lib 0.3.0-beta.9: optional IFA and BFA tickers, `null`
where rgb-lib has no ticker, the operation results' `entropy`, and rgb-lib's
assignment, media and receive shapes. The engine contract stays version `2`.

### Migration

- **A listed IFA or BFA ticker can be `null`**, as in rgb-lib: the SDK
  returns it as it is. Check `AssetIfa.ticker` and `AssetBfa.ticker` for
  `null` before you call string methods on them.
- **`AssetMetadata.ticker` is `null` when there is no ticker**, as in rgb-lib
  (CFA, and IFA/BFA without one); it was left out. Check it for `null`, not
  for `undefined` or with `'ticker' in metadata`.
- **`issueAssetIfa` takes no ticker if you want none.** Omit `ticker` or pass
  `null`. A given ticker has 1 to 16 Unicode code points
  (`[...ticker].length`, not `ticker.length`), in any case; otherwise it
  rejects with `INVALID_PARAMS`.

### Changed (breaking)

- `AssetIfa.ticker` and `AssetBfa.ticker`: `string` → `string | null`.
- `IssueAssetIfaRequestModel.ticker`: `string` → optional `string | null`.
- `AssetMetadata.ticker`: optional `string` → `string | null`, always present.
- Types follow rgb-lib's shapes:
  - `AssignmentType` (and `WalletAssignment.type`): `'ReplaceRight'`, which
    rgb-lib does not have, is removed; `'LinkRight'` and `'MintRight'` are
    added.
  - `Media`: `filePath` and `mime` are always present, and `digest` is new.
    `AssetBfa.media` is a `Media`.
  - `InvoiceReceiveData` (from `blindReceive` and `witnessReceive`):
    `expirationTimestamp` is a `number`, never `null`; `publicKey` is new,
    and `address` is new for a witness receive (absent for a blind one).
  - `AssetBfa.knownCirculatingSupply` is always present (`0n` until the
    wallet reads it).
- Operation results carry rgb-lib's `entropy` (u64, `bigint`):
  `SendResult` (and `OnchainSendResponse`), `OperationResult`, `InflateResult`
  and `BurnResult` (was an optional `string`). `InflateResult.batchTransferIdx`
  is always present.
- `onchainSendEnd` and `inflateEnd` return the new `OperationEndResult`:
  `txid`, `batchTransferIdx` and an optional `entropy`, absent when an end is
  repeated after a lost response (the result then comes from the wallet's
  transfers, which do not keep it).
- `WitnessData.blinding` and a batch recipient's `witnessData.blinding` take
  an `AmountInput` (`number | bigint | string`), so a u64 blinding above 2^53
  stays exact.
- The engine conformance suite (`runEngineConformanceChecks`, with
  `createEngine`) checks the tickers `listAssets()` returns: a non-empty
  string for NIA and UDA, a non-empty string or `null` for IFA and BFA. An
  engine that maps a `null` ticker to `undefined` or `''`, or a fake runtime
  that lists NIA/UDA/IFA/BFA assets without a ticker, now fails it. The check
  means something only if the fake lists an IFA and a BFA with
  `ticker: null`.

### Added

- `AssetSchema.Bfa`; `WalletInvoiceData.assetSchema` is an `AssetSchema`.
- `OperationEndResult`, the result of `onchainSendEnd` and `inflateEnd`.

### Unchanged

- NIA and UDA tickers.
- No new shared error codes: an invalid ticker is `INVALID_PARAMS`.

### Documentation

- `IBeginEndFlows`: every begin reserves for real (none is a dry run); the
  end of an RGB begin whose transfer was failed with `failTransfers` rejects
  and broadcasts nothing. `inflateBegin` is listed among the RGB begins, with
  how to find its batch transfer index.

## 1.0.0-beta.13 (2026-12-17)

Engine contract **version 2** (`SharedWalletContractVersion = '2'`), aligned
with rgb-lib 0.3.0-beta.8. A v1 engine is not a v2 engine:
`assertEngineContract` and `UTEXOWallet` refuse one they do not accept.
Engines and the facade need a release that implements v2; publish core first,
then the engines, then the facade.

### Migration

- **Amounts are `bigint`.** Every RGB amount you read is a `bigint`:
  - compare with `0n`, not `0` (`balance.settled > 0n`); `===` between a
    `bigint` and a `number` is always `false`;
  - do not mix with `number` in arithmetic (`1n + 1` throws); convert sats or
    counts explicitly with `BigInt(n)`;
  - show it with `fromUnitsBigInt(amount, precision)`, not `Number(amount)`,
    which loses precision above 2^53;
  - convert with `String(amount)` before `JSON.stringify`, which throws on
    `bigint`.
  Inputs need no change: `number`, `bigint` and decimal strings are accepted.
  Code that read `amountBaseUnits` reads `amount` instead.
- **`drainTo` is not a BTC sweep.** It spends every UTXO, the colored ones
  too, and destroys every RGB asset of the wallet. Do not add
  `destroyAssets: true` just to make a v1 call compile: to move BTC only, use
  `sendBtc`. The v1 documentation said `drainTo` sent the vanilla balance
  only; that was wrong for `@utexo/rgb-sdk-rn` up to 1.0.0-beta.45, whose
  `drainTo` already called rgb-lib's drain and spent colored UTXOs.
- **Begins return an object.** `beginEnd.onchainSendBegin` returns
  `{ psbt, batchTransferIdx }` instead of the PSBT string.
- **Address reuse settings.** Omit `reuseAddresses` / `reuseColoredAddresses`
  to open a wallet or restore a backup with the value it was created with; a
  value that differs is `WALLET_SETTING_MISMATCH`.

### Changed (breaking)

- **RGB amounts are `bigint` out, `AmountInput` in.** Every RGB amount the
  core types return is a `bigint` in base units: `Balance`, `AssetBalance`,
  `issuedSupply`, `initialSupply`, `maxSupply`, `knownCirculatingSupply`
  (`AssetNIA`, `AssetIfa`, `AssetCFA`, `AssetBfa`, `AssetMetadata`),
  `TransferAmount.amount`, `WalletAssignment.amount`, `Assignment.amount`,
  `ReceivedMint.amount`. Every RGB amount they take is
  `AmountInput = number | bigint | string`: `amounts`, `inflationAmounts`,
  receive and send `amount`, `BurnParams.amount`, `Recipient.amount`,
  `BatchRecipient.assignment.Fungible`. BTC amounts in sats stay `number`.
- `TransferAmount.amountBaseUnits` and `WalletAssignment.amountBaseUnits` are
  removed: `amount` is now exact. `AssetMetadata` supplies and `BurnParams`
  amounts are no longer decimal strings.
- `BtcBalance.vanilla` and `colored` are the new `SatBalance` (sats as
  `number`); `Balance` is the RGB balance (`bigint`).
- **`WalletMaintenanceApi.drainTo` follows rgb-lib**: it spends every UTXO,
  the colored ones included, and so **destroys every RGB asset** of the
  wallet. It takes `DrainToParams` `{ address, feeRate?, destroyAssets: true }`
  (the literal type `true`) and rejects with `INVALID_PARAMS` without
  `destroyAssets: true`.
- `IBeginEndFlows`:
  - `onchainSendBegin` and the new `onchainSendBatchBegin` return
    `OnchainSendBeginResult` `{ psbt, batchTransferIdx }` (rgb-lib
    `SendBeginResult`), so an abandoned begin can be released with
    `failTransfers({ batchTransferIdx })`;
  - new `drainToBegin(DrainToParams)` → unsigned PSBT (a drain has no batch
    transfer; release an abandoned one with `abortPendingVanillaTx`) and
    `drainToEnd({ signedPsbt })` → txid.
  A `beginEnd` carrier must implement the new methods.
- `SharedWalletApi` (base) has `onchainSendBatch`.
- `SharedEngineErrorCode` has two new codes, which an exhaustive `switch`
  must handle:
  - `INVALID_AMOUNT`: an amount that is not a valid integer for its field
    (RGB amounts outside 0..u64::MAX, an issuance total above u64::MAX, sats
    and other u64 inputs out of range);
  - `WALLET_SETTING_MISMATCH`: a wallet or backup created with another value
    of a fixed setting (rgb-lib `WalletSettingMismatch`).
- `validateBurnParams` accepts an `AmountInput` amount; a bad amount throws
  `InvalidAmountError` (code `INVALID_AMOUNT`, still a `ValidationError`).
- Conformance: `ENGINE_CONTRACT_VERSION_UNDER_TEST` is `'2'`;
  `SHARED_WALLET_METHODS` and the `beginEnd` entry of `CARRIER_GROUPS` list
  the new methods.

### Added

- `AmountInput`, `normalizeAmount(value, field?)` → `bigint`,
  `normalizeIssuanceAmounts(amounts, field?)` (also checks the total against
  u64::MAX), `InvalidAmountError`, `U64_MAX`. `ValidationError` takes an
  optional `code`.
- **Batch send**: `onchainSendBatch(OnchainSendBatchRequestModel)` with
  `recipients: OnchainSendBatchRecipient[]` (`invoice`, `assetId?`,
  `amount?`, `witnessData?`), `donation?`, `feeRate?`, `minConfirmations?`,
  `expirationTimestamp?`; returns `OnchainSendResponse`.
  `beginEnd.onchainSendBatchBegin` + `onchainSendEnd` for external signing.
- `refresh(options?: RefreshOptions)`: `assetId?` and
  `filter?: RefreshFilter[]`, `{ status, incoming }` with every rgb-lib
  refresh status: `WaitingCounterparty`, `WaitingSafeHeight`,
  `WaitingBroadcast`, `WaitingConfirmations` (`RefreshFilterStatus`).
- `InvoiceRequest.expirationTimestamp?` (absolute Unix seconds, wins over
  `durationSeconds`) and `transportEndpoints?` (at most one).
- rgb-lib limits as validators that throw the new `InvalidParamsError` (code
  `INVALID_PARAMS`): `validateTransportEndpoints`,
  `validateReceiveExpiration` (`now ≤ t ≤ now + 10 years`),
  `validateSendExpiration` (`now + 5 min ≤ t ≤ now + 10 years`, and unless a
  donation `t ≤ earliest invoice expiry − 10 min`), `MAX_TRANSPORT_ENDPOINTS`,
  `MAX_EXPIRATION_SECONDS`, type `SendExpirationContext`.
- `IssueAssetIfaRequestModel.linkRight?`, `linkedFromContract?`,
  `skipContractChecks?`.
- `WalletSettingMismatchError` (`setting`, `expected`, `provided`) and
  `findWalletSettingMismatch(error)`, which also looks in the `cause` chain.
- `AddressReuseOptions` (`reuseAddresses?`, `reuseColoredAddresses?`): what
  the engines' address reuse options mean. Omitted, the engine adopts the
  value stored in the wallet or backup (a new wallet gets `false`); given, it
  is checked strictly.
- `AddressRotationApi.rotateVanillaAddress` documents that a wallet with
  vanilla address reuse on rejects with `UNSUPPORTED_CAPABILITY`.
- Conformance: `runEngineConformanceChecks({ createEngine })` calls a ready
  engine: drain refusal without `destroyAssets: true`, `INVALID_PARAMS` for an
  empty batch send, a batch amount that differs from the invoice's and an
  unknown refresh filter status, `refresh` with all four statuses and with
  `assetId`, RGB amounts as `bigint` and sats as `number`. New
  `REFRESH_FILTER_STATUSES`.
- `npm run test:types`: compile-time contract checks against `dist/`.

## 1.0.0-beta.12

### Added

- `IPendingVanillaTxs`, for an engine's `beginEnd`: `listPendingVanillaTxs()`
  and `abortPendingVanillaTx(txid)` cancel what `sendBtcBegin` or
  `createUtxosBegin` prepared and release its BTC inputs, which
  `failTransfers` does not do. Aborting does not invalidate a signed PSBT. It
  is separate from `IBeginEndFlows`, so other engines still conform. New type
  `PendingVanillaTx`.
- `getPsbtTxid(psbt)`: the txid of a PSBT, for `abortPendingVanillaTx`.
- **Network `signet_custom`**: a signet with its own challenge (rgb-lib's
  `SignetCustom`). Keys and derivation are the same as on `signet`. The other
  networks, `utexo` included, do not change.
- Type `DefaultEndpointNetwork`: the networks that have default endpoints.

### Changed (breaking, types)

- `Network` and `BitcoinNetwork` include `signet_custom`: an exhaustive
  `switch` or `Record<Network, …>` needs an entry for it.
- `DEFAULT_INDEXER_URLS` and `DEFAULT_TRANSPORT_ENDPOINTS` are keyed by
  `DefaultEndpointNetwork`. `signet_custom` has no default endpoints:
  `resolveIndexerUrl` and `resolveTransportEndpoint` throw
  `ConfigurationError` for it when no endpoint is given.

## 1.0.0-beta.11

### Added

- `ReceivedMintApi` (`receivedMint`): `getReceivedMint(recipientId, options?)`
  returns the `ReceivedMint` (what the EVM lock of a received BFA mint has to
  match: `opid`, `lockId`, `amount`, `beforeBlock`, `evmChainId`,
  `bridgeContract`; u64 values as decimal strings; plus `assetId` when the
  engine can read it from the checked consignment) or `undefined`. Offline by
  default; `ReceivedMintOptions.refreshIncoming` first refreshes pending
  incoming transfers only.

### Changed (breaking)

- `AssetBfa.initialSupply` is optional: rgb-lib bfa.8 no longer reports it,
  so `@utexo/rgb-sdk-rn` omits it. Use `knownCirculatingSupply`. Code that
  reads `initialSupply` as a `number` must handle `undefined`.

## 1.0.0-beta.10

### Added

- **Backup extensions**, one naming rule (every name says `Backup` or `Vss`):
  - `BackupExportApi` (`backupExport`): `exportBackup({ password })` returns
    the encrypted backup as bytes, for engines without a file system.
  - `BackupRestoreApi` (`backupRestore`): `restoreBackup({ bytes, password,
    overwrite? })` restores it between `init()` and the first connection.
  - `VssRestoreApi` (`vssRestore`): `restoreFromVss({ overwrite? })`, the
    same window.
  - `VssBackupInfoApi` (`vssBackupInfo`): `getVssBackupInfo()`;
    `VssBackupInfo.lastBackupError` (optional) is new.
  A backup restores only on the engine that made it.
- `WalletTransfer.changeUtxos`: every change output of a transfer (empty when
  it has none). rgb-lib bfa.6 reports several. Optional, so engines that do
  not report change still conform.
- `AssetBfa.knownCirculatingSupply` (optional).

### Changed (breaking, unreleased contract)

- `FileBackupApi.createBackup({ backupPath, password })` is now
  `exportBackupToFile({ filePath, password })`.
- `VssBackupApi.backupNow()` is now `backupToVss()`.
- `VssFenceApi.vssClearFence(password)` is now `clearVssFence({ password })`.
- Conformance names: `backupExport`, `backupRestore`, `vssRestore`,
  `vssBackupInfo` are new. The legacy `IUTEXOProtocol` keeps its names.

### Deprecated

- `WalletTransfer.changeUtxo`: use `changeUtxos`. Engines set it to the first
  change output.

### Removed

- `IRgbLibBinding`: the rgb-lib native binding shape belongs to the engine
  (`@utexo/rgb-sdk-rn`), not to the shared contract, and nothing imported it.

## 1.0.0-beta.9

### Added

- **`WaitingBroadcast`** in the shared `TransferStatus` union. Consumers with
  exhaustive status handling should include this state.
- **`normalizeTransferStatus(raw)`** — converts known transfer status strings to
  canonical PascalCase, including `WAITING_BROADCAST` and `waitingBroadcast`.
  Throws `ValidationError` for unknown or invalid values instead of substituting
  a valid status. This is a pure, platform-independent utility.
- Optional **`DecodedLnInvoice.descriptionHash`** for the SHA-256 description
  hash carried by a BOLT11 invoice.

### Compatibility

- The shared **`refreshWallet(): Promise<void>`** contract is unchanged for web
  and React Native. The detailed `refreshTransfers()` method and its result
  types are RN SDK extensions and are not part of core.

## 1.0.0-beta.8

### Added

- **`getInfo()` redesign** — now returns `apiVersion`, `network`, `host`/`port`,
  `supportedAssets` (asset id, schema, ticker, name, `precision`), and channel/
  payment size limits. Amounts are `bigint`: utexo-lsp sends u64 as decimal
  strings, and `Number` silently corrupts values above 2^53. New type
  `LspSupportedAsset`.
- **`toUnitsBigInt` / `fromUnitsBigInt`** — bigint-safe counterparts to
  `toUnitsNumber` / `fromUnitsNumber` for converting decimal amounts to/from
  integer units at a given `precision`, for asset amounts beyond
  `Number.MAX_SAFE_INTEGER`.
- **`requestExternalInvoice()`** — quote a hosted BOLT11 for a payer that is not
  this wallet. The LSP signs it against a hash the receiver pre-registered, so
  nothing names the payer and the RGB contract id and amount ride inside the
  BOLT11: an APay-unaware RGB Lightning node can settle it with a plain
  `POST /sendpayment`. The asset comes from LNURL discovery rather than
  configuration — pass a **ticker** or a contract id as `asset`, or nothing and
  let `prefer` (`'convertible'` by default) choose. More than one match throws
  `LspAmbiguousPayableAssetError` instead of being guessed, since the quote pins
  one asset for the life of the invoice. New types
  `RequestExternalInvoiceOptions`, `ExternalInvoice`.
- **`listPayableAssets()`** — the same menu on its own: an address's payout asset
  and the assets the LSP converts to it 1:1, with tickers and precisions, so a UI
  can offer a picker with no configuration. Reads LNURL discovery rather than
  `/get_info`, whose `supportedAssets` is the LSP-wide served set and excludes
  the convertible assets it accepts but never provisions. New type
  `PayableAssets`.
- **`quoteAddress()`** — everything `payAddress` does except paying. `payAddress`
  now delegates to it; its behaviour is unchanged. New type `AddressQuote`,
  which also surfaces the LSP's APay `proof` (and with it the payment hash).
- **`payExternalInvoice()` / `quoteExternalPayment()` / `externalPaymentStatus()`
  — `POST /lightning_send`.** Pay a third party's ordinary BOLT11 out of an asset
  this wallet does not hold. The LSP returns a HODL invoice carrying *that
  invoice's own payment hash*, which is the atomicity: it can claim what this
  wallet pays only with a preimage the third party releases on being paid. The
  SDK decodes the returned BOLT11 on this wallet's own node and throws
  `LspQuoteMismatchError` unless the hash, the assets and the amounts match what
  the LSP reported — before anything is paid. Omitting `payWith` picks the
  channel that can cover the amount, preferring the delivery asset itself.
  `maxFeeMsat` defaults to 0. New types `PayExternalInvoiceOptions`,
  `ExternalPaymentQuote`, `LspLightningSend*`.
- `ILspWallet.decodeLnInvoice()` — required by the verification above, so a
  wallet backing `UtexoLsp` must now expose it. Both platform wallets already do.
- New errors `LspNoPayableAssetError`, `LspUnknownPayableAssetError`,
  `LspAmbiguousPayableAssetError`, `LspInsufficientAssetLiquidityError`,
  `LspQuoteMismatchError`.

### Changed

- **`receiveAsset()` no longer sends `rgb_invoice.asset_id` by default.** The
  receiver names only what it is paid in over Lightning; the LSP resolves the
  on-chain asset from its own `CONVERTIBLE_PAIRS`, so a sender can pay in the
  canonical asset it already holds without its contract id being configured
  client-side. The resolved value comes back as `onchainAssetId`, with
  `converted` saying whether the two legs differ. Pass
  `onchainAsset: 'payout'` for the previous one-asset-end-to-end behaviour.
  With no pair declared for the asset, both modes are identical.

  **Requires utexo-lsp with convertible `/lightning_receive`** — older builds
  reject a request without `rgb_invoice.asset_id`. Pin `onchainAsset: 'payout'`
  when talking to one.

- `LspRgbParams.assetId` is now optional, and the client omits the key entirely
  rather than sending an explicit null.

### Fixed

- **`awaitReceiveSettlement` and `waitForOutboundLiquidity` now honour
  `WaitOptions.onEachPoll`.** It is documented as running at the start of every
  poll iteration, but only `waitForChannel` ever called it. A regtest caller
  passing `onEachPoll: () => mine(1)` — or one that refreshes a counterparty so a
  transfer can be acknowledged and broadcast — got a loop that only observed, and
  therefore a timeout that no amount of waiting would have resolved.

- A malformed u64 string in a `get_info` response now raises a descriptive
  `LspError` instead of a bare `SyntaxError`.

### Breaking

- `LspGetInfoResponse` no longer has `alias`, `numChannels`, `numUsableChannels`
  — replaced by the fields above.

## 1.0.0-beta.7

### Added

- **LNURL-pay amount validation** — `assertValidAmtMsat`,
  `assertAmtMsatInSendableRange`, `LspAmountOutOfRangeError`, discovery type
  `LspLnurlpDiscovery`, and `DEFAULT_LSP_MIN_AMT_MSAT` (documents utexo-lsp's
  3_000_000 floor). `payAddress` / `resolveAddress` check discovery
  `minSendable`/`maxSendable` before `/pay/callback`, so amounts like `1000`
  fail with a clear range error instead of an opaque LSP 400.

## 1.0.0-beta.6

### Added

- **UMA addresses accepted everywhere a Lightning Address is** — `payAddress`
  takes both `bob@x.com` and UMA's `$bob@x.com`; per UMAD-01 the two are the
  same address once the `$` is stripped. New helpers
  `normalizeLightningAddress`, `isUmaAddress`, `parseLightningAddress` (plus
  `UMA_PREFIX`, `UMA_MAX_USERNAME_LENGTH`, type `ParsedLightningAddress`).
  UMA's stricter username rules apply only to `$` addresses, so plain addresses
  behave exactly as before. This is address-format compatibility, **not** UMA
  protocol support.
- **Host helpers** (`src/utils/hosts.ts`) — `LOOPBACK_HOSTS`, `hostnameOf`,
  `isLoopbackHost`, `isSameLspHost`, `lnurlDiscoveryUrl`. Mirrors the loopback
  set in `wdk-rgb-lightning` and covers `::1` and the Android emulator's
  `10.0.2.2`, which the previous ad-hoc check missed.

### Fixed

- **`payAddress` could pay the wrong recipient** — LNURL discovery ran against
  the configured LSP for *every* address, so a foreign address whose username
  collided with one of our own users returned that user's invoice. Discovery is
  now routed by the address's own domain: the LSP client for our addresses,
  plain LNURL (with no LSP credentials attached) for everyone else. Also removes
  ~6s of doomed retries before the foreign path is taken.
- `resolveAddress` documented as LSP-only; it never could resolve addresses
  hosted elsewhere, despite the previous docstring claiming otherwise.

## 1.0.0-beta.5

### Breaking

The shared surface consolidates on a single wallet contract so the client
packages (`@utexo/rgb-sdk`, `@utexo/rgb-sdk-rn`, `@utexo/rgb-sdk-web`) all
implement the same interface.

- **`IUTEXOWallet` is the single wallet contract** — the old
  `IWalletManager` / `IUTEXOProtocol` interface family is removed.
  `IUTEXOWallet` composes the domain groups `IBitcoinWallet`, `ILightningNode`,
  `ILightningPayments`, `IAsyncPayments`, `IOnchainTransfers`, and `IRgbAssets`,
  with platform-specific surface exposed through the optional carriers
  `IPsbtSigning` / `IBeginEndFlows`. Migration: implement/consume `IUTEXOWallet`
  in place of `IWalletManager` and `IUTEXOProtocol`.
- **`BaseWalletManager` removed** — the shared abstract base class (and its
  test suite) is gone. Client wallets are now standalone and implement
  `IUTEXOWallet` directly rather than extending a base.
- **`ILightningAddress` renamed to `IAsyncPayments`** — the async-payment (APay)
  contract now lives under its own name; update imports accordingly.
- **`utexo/config` presets and `utexo/utils/network` removed** — network
  presets (`utexo-presets.ts`, `config/options.ts`) and the old per-network
  helpers moved out of `src/utexo/`. Use the normalized RLN network helpers in
  `src/rln/network.ts` instead.

### Added

- **LSP moved to core** — `UtexoLsp` / `UtexoLSPClient` and the LSP types
  (`LspPeer`, `LspChannel`, `LspAssetConfig`, `ILspWallet`) are now exported
  from `@utexo/rgb-sdk-core` (`src/lsp/`); client packages re-export them.
- **Conformance harness** — `@utexo/rgb-sdk-core/conformance` exposes
  field-level checks (`src/conformance/field-checks.ts`) so client packages can
  assert their wallet implements the full `IUTEXOWallet` surface.
- **Normalized RLN network helpers** — `src/rln/network.ts` provides canonical
  network parsing/normalization, re-exported from the `rln` barrel.
- Vendored RLN model and interfaces (`src/rln/model.ts`, `src/rln/*`) shared
  across the RLN-backed client packages.

### Changed

- Wallet params cleaned up (`src/interfaces/wallet/params.ts`,
  `src/types/wallet-model.ts`) — unused fields dropped.
- Source comments and JSDoc trimmed to state contracts and invariants only.

### Removed

- `IWalletManager`, `IUTEXOProtocol` (old), `BaseWalletManager`,
  `utexo/utexo-protocol.ts`, `utexo/config/`, and `utexo/utils/network.ts`,
  along with the `base-wallet-manager.test.ts` suite.

## 0.1.0

Initial release of `@utexo/rgb-sdk-core` — the platform-agnostic foundation
shared by the RGB SDK client libraries.

### Added

- **Protocol contract** — `IUTEXOProtocol` and its domain groups, plus the
  optional carriers `IPsbtSigning` / `IBeginEndFlows`
- **Bindings & signing** — `IRgbLibBinding`, `ISigner`, and the RLN
  model/interfaces
- **Crypto utilities** — key derivation, PSBT helpers, message signing, VSS
  (`defaultVssConfig` helper for the default VSS server)
- **Types & validation** — wallet models, network constants (including the
  `utexo` network), input validation, and `reuseAddresses` support
- **Error handling** — standardized error class hierarchy
- Bare-runtime compatibility — default export and `fetch`-based transport
  (no `axios` dependency)
- ESM + CJS build via `tsup` (`dist/index.mjs` / `dist/index.cjs` /
  `dist/index.d.ts`)
