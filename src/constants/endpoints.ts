import type { Network } from '../crypto/types';
import { ConfigurationError } from '../errors';

/**
 * The networks with default endpoints. Every custom signet has its own
 * servers, so `signet_custom` has none and needs explicit ones.
 */
export type DefaultEndpointNetwork = Exclude<Network, 'signet_custom'>;

function resolveEndpoint(
  name: string,
  defaults: Readonly<Record<DefaultEndpointNetwork, string>>,
  network: Network,
  explicit?: string | null
): string {
  if (explicit !== undefined && explicit !== null) return explicit;
  if (network === 'signet_custom') {
    throw new ConfigurationError(
      `${name} is required for network "signet_custom": it has no default`,
      name
    );
  }
  return defaults[network];
}

export const DEFAULT_TRANSPORT_ENDPOINTS: Record<
  DefaultEndpointNetwork,
  string
> = {
  mainnet: 'rpcs://rgb-proxy-mainnet.utexo.com/json-rpc',
  testnet: 'rpcs://rgb-proxy-testnet3.utexo.com/json-rpc',
  testnet4: 'rpcs://proxy.iriswallet.com/0.2/json-rpc',
  signet: 'rpcs://proxy.iriswallet.com/0.2/json-rpc',
  utexo: 'rpcs://rgb-proxy-utexo.utexo.com/json-rpc',
  regtest: 'rpcs://proxy.iriswallet.com/0.2/json-rpc',
};

/**
 * Default chain-indexer URLs per network.
 *
 * Single source of truth — rgb-sdk-web previously kept a conflicting copy in
 * `binding/RlnDefaults.ts` that silently shadowed this table. Consolidated onto
 * the UTEXO-operated Esplora hosts (web's values), since
 * `electrum.iriswallet.com` is third-party infrastructure.
 *
 * ⚠️ Verify against deployed infra before publishing — a wrong entry does not
 * fail at build time, it fails at `goOnline`.
 */
export const DEFAULT_INDEXER_URLS: Record<DefaultEndpointNetwork, string> = {
  mainnet: 'https://esplora-mainnet.utexo.com',
  testnet: 'https://esplora-testnet3.utexo.com',
  testnet4: 'https://esplora-testnet4.utexo.com',
  signet: 'ssl://electrum.iriswallet.com:50033',
  utexo: 'https://esplora-api.utexo.com',
  regtest: 'http://127.0.0.1:3002',
};

/**
 * Resolve the indexer URL: the explicit value when provided, else the
 * per-network default. Lets apps point at their own infra without patching
 * the SDK. Throws `ConfigurationError` when neither exists (`signet_custom`).
 */
export function resolveIndexerUrl(
  network: Network,
  indexerUrl?: string | null
): string {
  return resolveEndpoint(
    'indexerUrl',
    DEFAULT_INDEXER_URLS,
    network,
    indexerUrl
  );
}

/** Resolve the RGB transport endpoint, with the same override semantics. */
export function resolveTransportEndpoint(
  network: Network,
  transportEndpoint?: string | null
): string {
  return resolveEndpoint(
    'transportEndpoint',
    DEFAULT_TRANSPORT_ENDPOINTS,
    network,
    transportEndpoint
  );
}
