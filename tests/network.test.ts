import {
  NETWORK_MAP,
  BIP32_VERSIONS,
  DEFAULT_TRANSPORT_ENDPOINTS,
  DEFAULT_INDEXER_URLS,
  resolveIndexerUrl,
  resolveTransportEndpoint,
  ConfigurationError,
  isNetwork,
  normalizeNetwork,
} from '../dist/index.mjs';

describe('NETWORK_MAP', () => {
  it('contains utexo entry', () => {
    expect(NETWORK_MAP['utexo']).toBe('utexo');
  });

  it('contains all expected networks', () => {
    expect(NETWORK_MAP['mainnet']).toBe('mainnet');
    expect(NETWORK_MAP['testnet']).toBe('testnet');
    expect(NETWORK_MAP['testnet4']).toBe('testnet4');
    expect(NETWORK_MAP['signet']).toBe('signet');
    expect(NETWORK_MAP['utexo']).toBe('utexo');
    expect(NETWORK_MAP['regtest']).toBe('regtest');
  });
});

describe('BIP32_VERSIONS', () => {
  it('utexo uses testnet BIP32 versions (same as signet)', () => {
    expect(BIP32_VERSIONS.utexo.public).toBe(BIP32_VERSIONS.signet.public);
    expect(BIP32_VERSIONS.utexo.private).toBe(BIP32_VERSIONS.signet.private);
  });

  it('utexo uses testnet-family versions (not mainnet)', () => {
    expect(BIP32_VERSIONS.utexo.public).not.toBe(BIP32_VERSIONS.mainnet.public);
    expect(BIP32_VERSIONS.utexo.private).not.toBe(
      BIP32_VERSIONS.mainnet.private
    );
  });
});

describe('isNetwork', () => {
  it('returns true for all valid networks including utexo', () => {
    expect(isNetwork('mainnet')).toBe(true);
    expect(isNetwork('testnet')).toBe(true);
    expect(isNetwork('testnet4')).toBe(true);
    expect(isNetwork('signet')).toBe(true);
    expect(isNetwork('utexo')).toBe(true);
    expect(isNetwork('regtest')).toBe(true);
  });

  it('returns false for invalid values', () => {
    expect(isNetwork('bitcoin')).toBe(false);
    expect(isNetwork('')).toBe(false);
    expect(isNetwork(42)).toBe(false);
    expect(isNetwork(null)).toBe(false);
  });
});

describe('normalizeNetwork', () => {
  it('round-trips utexo', () => {
    expect(normalizeNetwork('utexo')).toBe('utexo');
  });

  it('round-trips signet', () => {
    expect(normalizeNetwork('signet')).toBe('signet');
  });

  it('utexo and signet normalize to different values', () => {
    expect(normalizeNetwork('utexo')).not.toBe(normalizeNetwork('signet'));
  });
});

describe('DEFAULT_TRANSPORT_ENDPOINTS', () => {
  it('utexo has a transport endpoint', () => {
    expect(DEFAULT_TRANSPORT_ENDPOINTS.utexo).toBeTruthy();
    expect(typeof DEFAULT_TRANSPORT_ENDPOINTS.utexo).toBe('string');
  });

  it('signet has a transport endpoint', () => {
    expect(DEFAULT_TRANSPORT_ENDPOINTS.signet).toBeTruthy();
    expect(typeof DEFAULT_TRANSPORT_ENDPOINTS.signet).toBe('string');
  });

  it('utexo and signet transport endpoints are different', () => {
    expect(DEFAULT_TRANSPORT_ENDPOINTS.utexo).not.toBe(
      DEFAULT_TRANSPORT_ENDPOINTS.signet
    );
  });
});

describe('DEFAULT_INDEXER_URLS', () => {
  it('utexo has an indexer URL', () => {
    expect(DEFAULT_INDEXER_URLS.utexo).toBeTruthy();
    expect(typeof DEFAULT_INDEXER_URLS.utexo).toBe('string');
  });

  it('signet has an indexer URL', () => {
    expect(DEFAULT_INDEXER_URLS.signet).toBeTruthy();
    expect(typeof DEFAULT_INDEXER_URLS.signet).toBe('string');
  });

  it('signet uses electrum SSL endpoint', () => {
    expect(DEFAULT_INDEXER_URLS.signet).toMatch(/^ssl:\/\//);
  });

  it('utexo uses esplora HTTP endpoint', () => {
    expect(DEFAULT_INDEXER_URLS.utexo).toMatch(/^https:\/\//);
  });

  it('utexo and signet indexer URLs are different', () => {
    expect(DEFAULT_INDEXER_URLS.utexo).not.toBe(DEFAULT_INDEXER_URLS.signet);
  });
});

describe('signet_custom', () => {
  it('is a network of its own', () => {
    expect(isNetwork('signet_custom')).toBe(true);
    expect(normalizeNetwork('signet_custom')).toBe('signet_custom');
    expect(BIP32_VERSIONS.signet_custom).toEqual(BIP32_VERSIONS.signet);
  });

  it('accepts that spelling only', () => {
    for (const name of ['signetcustom', 'SignetCustom', 'signet-custom']) {
      expect(isNetwork(name)).toBe(false);
      expect(() => normalizeNetwork(name)).toThrow();
    }
  });

  it('has no default endpoints and needs explicit ones', () => {
    expect(DEFAULT_INDEXER_URLS).not.toHaveProperty('signet_custom');
    expect(DEFAULT_TRANSPORT_ENDPOINTS).not.toHaveProperty('signet_custom');
    expect(() => resolveIndexerUrl('signet_custom')).toThrow(
      ConfigurationError
    );
    expect(() => resolveTransportEndpoint('signet_custom', null)).toThrow(
      ConfigurationError
    );
    expect(resolveIndexerUrl('signet_custom', 'http://host')).toBe(
      'http://host'
    );
    expect(resolveTransportEndpoint('signet_custom', 'rpc://host')).toBe(
      'rpc://host'
    );
  });

  it('leaves the defaults of the other networks as they were', () => {
    for (const network of Object.keys(DEFAULT_INDEXER_URLS) as Array<
      keyof typeof DEFAULT_INDEXER_URLS
    >) {
      expect(resolveIndexerUrl(network)).toBe(DEFAULT_INDEXER_URLS[network]);
      expect(resolveTransportEndpoint(network)).toBe(
        DEFAULT_TRANSPORT_ENDPOINTS[network]
      );
    }
  });
});
