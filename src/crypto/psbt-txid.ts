import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { ValidationError } from '../errors';

// Never names Buffer or atob: either may be undefined (browsers, React Native).
const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64 =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const MAGIC = [0x70, 0x73, 0x62, 0x74, 0xff];

function invalid(detail: string): never {
  throw new ValidationError(`Invalid PSBT: ${detail}`, 'psbt');
}

function decodeBase64(value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.length === 0 || !BASE64.test(value))
    invalid('it must be a base64 string');
  const digits = value.replace(/=+$/, '');
  const bytes = new Uint8Array(Math.floor((digits.length * 3) / 4));
  let bits = 0;
  let bitCount = 0;
  let offset = 0;
  for (const char of digits) {
    bits = ((bits << 6) | ALPHABET.indexOf(char)) & 0xffff;
    bitCount += 6;
    if (bitCount >= 8) {
      bitCount -= 8;
      bytes[offset++] = (bits >> bitCount) & 0xff;
    }
  }
  return bytes;
}

class Reader {
  private offset = 0;
  constructor(private readonly bytes: Uint8Array) {}

  get done(): boolean {
    return this.offset === this.bytes.length;
  }

  take(length: number): Uint8Array {
    const end = this.offset + length;
    if (end > this.bytes.length) invalid('it ends too early');
    const taken = this.bytes.subarray(this.offset, end);
    this.offset = end;
    return taken;
  }

  /** Bitcoin's CompactSize; sizes of 2^32 and above never fit a PSBT here. */
  size(): number {
    const first = this.take(1)[0];
    if (first < 0xfd) return first;
    if (first === 0xff) invalid('a size is too large');
    const wide = this.take(first === 0xfd ? 2 : 4);
    return wide.reduceRight((sum, byte) => sum * 256 + byte, 0);
  }
}

/** The unsigned transaction (key 0x00) of the global map. */
function readUnsignedTx(reader: Reader): Uint8Array {
  let tx: Uint8Array | undefined;
  for (;;) {
    const keyLength = reader.size();
    if (keyLength === 0) break;
    const key = reader.take(keyLength);
    const value = reader.take(reader.size());
    if (keyLength !== 1 || key[0] !== 0x00) continue;
    if (tx) invalid('a key is repeated');
    tx = value;
  }
  return tx ?? invalid('it has no unsigned transaction');
}

/** Only a whole transaction without signatures hashes to the txid. */
function checkUnsignedTx(tx: Uint8Array): void {
  const reader = new Reader(tx);
  reader.take(4);
  const inputs = reader.size();
  if (inputs === 0) invalid('the transaction has no inputs');
  for (let i = 0; i < inputs; i++) {
    reader.take(36);
    if (reader.size() !== 0) invalid('an input is already signed');
    reader.take(4);
  }
  const outputs = reader.size();
  for (let i = 0; i < outputs; i++) {
    reader.take(8);
    reader.take(reader.size());
  }
  reader.take(4);
  if (!reader.done) invalid('the transaction has trailing data');
}

/**
 * The txid of a PSBT (BIP-174 version 0, base64). With SegWit inputs, such as
 * the wallet's own, signing does not change it. Use it to keep the txid of a
 * `sendBtcBegin` or `createUtxosBegin` result, for `abortPendingVanillaTx`.
 *
 * @throws ValidationError when `psbt` is not such a PSBT.
 */
export function getPsbtTxid(psbt: string): string {
  const reader = new Reader(decodeBase64(psbt));
  if (!MAGIC.every((byte) => !reader.done && reader.take(1)[0] === byte))
    invalid('the header is wrong');
  const tx = readUnsignedTx(reader);
  checkUnsignedTx(tx);
  return bytesToHex(sha256(sha256(tx)).reverse());
}
