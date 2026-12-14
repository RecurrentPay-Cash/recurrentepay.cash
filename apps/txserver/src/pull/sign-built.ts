/**
 * Sign a shared-builder tx's placeholder inputs with an app-owned key
 * (add-app-side-tx task 4.1).
 *
 * The **server** builds autonomous actions (the pull) with the shared builder,
 * which leaves each caller input as a 107-byte placeholder. The txserver holds
 * only its OWN service key (never a party key): this helper fills the service
 * input's real P2PKH unlocking script (SIGHASH_ALL | FORKID) before broadcast.
 *
 * The app does not use this — the wallet signs via WizardConnect. It exists so
 * the txserver can broadcast the txs the shared builder produces.
 */
import {
  binToHex,
  encodeAuthenticationInstructions,
  encodeTransaction,
  decodeTransaction,
  generateSigningSerializationBch,
  hash256,
  hexToBin,
  secp256k1,
} from '@bitauth/libauth';
import type { SpendInput, UnsignedActionTx } from 'shared';

/**
 * Sign every caller input of a built tx with the given key(s).
 *
 * @param built the shared builder's result (`unsignedHex` + `signableInputs`).
 * @param keyByLockingBytecode the key controlling each input, keyed by its P2PKH
 *   locking bytecode (lowercase hex).
 * @returns the fully-signed tx hex.
 */
export function signBuilt(
  built: Pick<UnsignedActionTx, 'unsignedHex' | 'signableInputs'>,
  keyByLockingBytecode: Record<string, Uint8Array>,
): string {
  const decoded = decodeTransaction(hexToBin(built.unsignedHex));
  if (typeof decoded === 'string') throw new Error(decoded);

  const sourceOutputs = decoded.inputs.map(() => ({
    lockingBytecode: new Uint8Array(0),
    valueSatoshis: 0n,
  }));
  for (const input of built.signableInputs) {
    sourceOutputs[input.index] = {
      lockingBytecode: hexToBin(input.lockingBytecode),
      valueSatoshis: BigInt(input.satoshis),
      ...(input.token === undefined
        ? {}
        : { token: { category: hexToBin(input.token.category), amount: BigInt(input.token.amount) } }),
    };
  }

  // Sign every input against the SAME tx (the preimage commits to all inputs'
  // unlocking bytecode, so each signature must be computed before any is written).
  const signatures = built.signableInputs.map((input) => {
    const key = keyByLockingBytecode[input.lockingBytecode.toLowerCase()];
    if (key === undefined) {
      throw new Error(`signBuilt: no key for ${input.lockingBytecode}`);
    }
    const preimage = generateSigningSerializationBch(
      { transaction: decoded, sourceOutputs, inputIndex: input.index },
      {
        coveredBytecode: hexToBin(input.lockingBytecode),
        signingSerializationType: Uint8Array.of(0x41),
      },
    );
    const sig = secp256k1.signMessageHashSchnorr(key, hash256(preimage)) as Uint8Array;
    const pubkey = secp256k1.derivePublicKeyCompressed(key) as Uint8Array;
    return { index: input.index, txSignature: Uint8Array.from([...sig, 0x41]), pubkey };
  });

  // P2PKH unlocking bytecode: push the signature then the pubkey (minimal pushes).
  const push = (data: Uint8Array) => ({
    opcode: data.length < 76 ? data.length : 0x4c,
    data,
  });
  for (const { index, txSignature, pubkey } of signatures) {
    decoded.inputs[index]!.unlockingBytecode = encodeAuthenticationInstructions([
      push(txSignature),
      push(pubkey),
    ]);
  }
  return binToHex(encodeTransaction(decoded));
}

/**
 * Sign the platform's single presence/fee input of an autonomous action.
 *
 * A server-built pull has exactly one signable input (the service UTXO); the
 * server holds its key, so the whole tx is signed here.
 */
export function signServiceInput(
  built: Pick<UnsignedActionTx, 'unsignedHex' | 'signableInputs'>,
  serviceInput: SpendInput,
  serviceKey: Uint8Array,
): string {
  return signBuilt(built, { [serviceInput.lockingBytecode.toLowerCase()]: serviceKey });
}
