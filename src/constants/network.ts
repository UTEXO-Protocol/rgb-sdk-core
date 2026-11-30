import type { BitcoinNetwork } from '../types/wallet-model';

/** Coin type constants */
export const COIN_RGB_MAINNET = 827166;
export const COIN_RGB_TESTNET = 827167;
export const COIN_BITCOIN_MAINNET = 0;
export const COIN_BITCOIN_TESTNET = 1;

/** Network string/number to Network type mapping */
export const NETWORK_MAP = {
  '0': 'mainnet' as const,
  '1': 'testnet' as const,
  '2': 'testnet' as const,
  '3': 'regtest' as const,
  'signet': 'signet' as const,
  'signet_custom': 'signet_custom' as const,
  'utexo': 'utexo' as const,
  'mainnet': 'mainnet' as const,
  'testnet': 'testnet' as const,
  'testnet4': 'testnet4' as const,
  'regtest': 'regtest' as const,
} as const;

/**
 * BIP32 network version constants.
 * Note: testnet4 uses the same versions as testnet.
 */
export const BIP32_VERSIONS = {
  mainnet: {
    public: 0x0488b21e,
    private: 0x0488ade4,
  },
  testnet: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  testnet4: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  signet: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  signet_custom: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  utexo: {
    public: 0x043587cf,
    private: 0x04358394,
  },
  regtest: {
    public: 0x043587cf,
    private: 0x04358394,
  },
} as const satisfies Record<
  BitcoinNetwork,
  { public: number; private: number }
>;

// UTEXO network config re-exports will be added in Phase 7
// (utexo/utils/network.ts → core)
