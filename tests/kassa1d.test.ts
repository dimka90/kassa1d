import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeParano1dAddress,
  encodeParano1dAddress,
  formatCleanNumber,
  formatNoidFromMicronoid,
  isValidParano1dAddress,
  parseNoidToMicronoid,
} from '../src/lib/parano1d-bech32.ts';
import {
  buildPortableCommerceReceipt,
  decodeNoidObj3Opening,
  verifyReceiptInput,
} from '../src/lib/receipt-verifier.ts';
import { toMinorUnits, validateOriginRefundAddress } from '../src/lib/multichain-39.ts';
import { compileAndVerifyPruvContract, PRUV_TEMPLATES } from '../src/lib/pruv-contracts.ts';
import { parano1dChainAdapter } from '../src/lib/chain-adapter.ts';
import { deriveParano1dAddressFromMasterSecret } from '../src/lib/parano1d-poseidon2b.ts';
import { isDisposableEmail } from '../src/lib/abuse-guards.ts';
import { simulateBuyNoidForUsdt } from '../src/lib/safetrade-client.ts';
import {
  createSessionCookieToken,
  sealMasterSecretForUser,
  unsealMasterSecretForUser,
  verifySessionCookieToken,
} from '../src/lib/privy-auth.ts';

test('Parano1d bech32m validates canonical mainnet addresses and rejects invalid forms', () => {
  const mainnetAddr = 'o1sk6hjgwlwpmcakadasu5g7dwqcmdzvk74h687dc26ec6zd204teswyr5zm';
  const decoded = decodeParano1dAddress(mainnetAddr);
  assert.equal(decoded.valid, true);
  if (decoded.valid) {
    assert.equal(decoded.bytes.length, 32);
    assert.equal(encodeParano1dAddress(decoded.bytes), mainnetAddr);
  }

  const corrupted = mainnetAddr.slice(0, -1) + (mainnetAddr.endsWith('m') ? 'q' : 'm');
  assert.equal(isValidParano1dAddress(corrupted), false);
  assert.equal(isValidParano1dAddress('O1' + mainnetAddr.slice(2)), false);
  assert.equal(isValidParano1dAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), false);

  const zeroAddr = encodeParano1dAddress(new Uint8Array(32));
  assert.equal(isValidParano1dAddress(zeroAddr), false);
});

test('Lossless BigInt NOID amount formatting and parsing', () => {
  assert.equal(formatNoidFromMicronoid(0n), '0');
  assert.equal(formatNoidFromMicronoid(48_000_000n), '48');
  assert.equal(formatNoidFromMicronoid(14_572_200n), '14.5722');
  assert.equal(formatCleanNumber(0), '0');
  assert.equal(formatCleanNumber(48.0), '48');
  assert.equal(parseNoidToMicronoid('1.25'), 1_250_000n);
  assert.throws(() => parseNoidToMicronoid('1.1234567'));
  assert.throws(() => parseNoidToMicronoid('-5'));
});

test('Canonical 699-byte NOIDOBJ3 offline decoder validates structure and rejects bad ABI/length', () => {
  const buf = Buffer.alloc(699);
  buf.write('NOIDOBJ3', 0, 'ascii');
  buf.writeUInt16LE(3, 8);
  buf.writeBigUInt64LE(42n, 522);
  buf.writeBigUInt64LE(99n, 530);
  for (let slot = 0; slot < 4; slot++) {
    buf.fill(slot + 1, 538 + slot * 32, 538 + (slot + 1) * 32);
  }
  buf.writeBigUInt64LE(467280n, 666);
  buf.writeBigUInt64LE(1_000_000n, 674);
  buf.writeBigUInt64LE(0n, 682);
  buf.writeBigUInt64LE(5_000_000n, 690);
  buf[698] = 0x0a;

  const res = decodeNoidObj3Opening(buf.toString('hex'));
  assert.ok(res);
  assert.equal(res.valid, true);
  assert.equal(res.kind, 'noidobj3-opening');
  assert.equal(res.details.state0, '42');
  assert.equal(res.details.state1, '99');
  assert.equal(res.details.deadlineHeight, '467280');
  assert.equal(res.details.maxFeeNoid, '1');
  assert.equal(res.details.maxPayoutNoid, '5');

  const badAbi = Buffer.from(buf);
  badAbi.writeUInt16LE(2, 8);
  assert.equal(decodeNoidObj3Opening(badAbi.toString('hex'))?.valid, false);
  assert.equal(decodeNoidObj3Opening(buf.subarray(0, 698).toString('hex'))?.valid, false);
});

test('Kassa1d portable receipt distinguishes unconfirmed integrity from confirmed settlement and catches tampering', async () => {
  const receipt = buildPortableCommerceReceipt({
    receiptId: 'rcpt_test_01',
    orderId: 'KS-1001',
    shopSlug: 'kola-studio',
    shopName: 'Kola Studio Goods',
    item: 'Studio Ceramic Pour-Over',
    amountNoid: '48 NOID',
    merchantAddress: 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj',
    txHash: 'a'.repeat(64),
    paymentRail: 'Parano1d Direct NOID',
    issuedAt: '2027-01-01T11:00:00.000Z',
  });

  // Unconfirmed dummy txHash: structural integrity passes, but valid MUST fail closed (false)
  const unconfirmedRes = await verifyReceiptInput(JSON.stringify(receipt));
  assert.equal(unconfirmedRes.valid, false);
  assert.equal(unconfirmedRes.verificationScope, 'structural-integrity-only');
  assert.equal(unconfirmedRes.details.integrityValid, true);
  assert.equal(unconfirmedRes.details.mainnetConfirmed, false);

  // Tamper 1 character -> integrityValid MUST be false
  const tampered = { ...receipt, amountNoid: '49 NOID' };
  const tamperedRes = await verifyReceiptInput(JSON.stringify(tampered));
  assert.equal(tamperedRes.valid, false);
  assert.equal(tamperedRes.details.integrityValid, false);
});

test('ChainAdapter fails closed on unsupported expectedAsset', async () => {
  const res = await parano1dChainAdapter.verifyTransaction({
    txHash: 'a'.repeat(64),
    expectedRecipient: 'o188y5s8a4xlnj9ur2vpyk6umptamcuzw9lw8vvyqpsamkag4hlntqsp58zj',
    expectedAmount: 10,
    expectedAsset: 'FAKECOIN',
  });
  assert.equal(res.verified, false);
  assert.match(res.reason || '', /Unsupported settlement asset/i);
});

test('Lossless decimal-to-minor-units preserves full 18 and 24 decimal precision', () => {
  assert.equal(toMinorUnits('1.123456789012345678', 18), '1123456789012345678');
  assert.equal(toMinorUnits('0.000000000000000001', 18), '1');
  assert.equal(toMinorUnits('2.5', 24), '2500000000000000000000000');
  assert.throws(() => toMinorUnits('1.1234567', 6));
  assert.throws(() => toMinorUnits('0', 6));
});

test('Fail-closed origin refund address validation across chain families', () => {
  assert.equal(
    validateOriginRefundAddress('base', '0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550'),
    true
  );
  assert.equal(validateOriginRefundAddress('base', 'not-an-evm-address'), false);
  assert.equal(
    validateOriginRefundAddress('btc', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'),
    true
  );
  assert.equal(
    validateOriginRefundAddress('tron', 'TKW45X9UrDTamcSxqHnFAM58k1qq1P6UJf'),
    true
  );
  assert.equal(
    validateOriginRefundAddress('tron', '0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550'),
    false
  );
  assert.equal(validateOriginRefundAddress('sol', ''), false);
});

test('All 3 Kassa1d Pruv ABI 3 contracts compile, enforce height bounds, and verify cleanly', async () => {
  assert.equal(PRUV_TEMPLATES.length, 3);
  for (const tpl of PRUV_TEMPLATES) {
    const res = await compileAndVerifyPruvContract(tpl.id);
    assert.equal(res.verified, true);
    assert.equal(res.z3Result, 'sat + unsat');
    assert.match(res.smt2Proof, /\(set-logic QF_BV\)/);
    assert.equal((res.compiledProgram as { kind?: string }).kind, 'custom_program');
  }

  // Invalid height ordering must fail closed
  await assert.rejects(() =>
    compileAndVerifyPruvContract('kassa_escrow', {
      min_confirm_height: '500000',
      expiry_height: '450000',
    })
  );
  await assert.rejects(() =>
    compileAndVerifyPruvContract('kassa_pass', {
      pass_budget: '1000000',
      per_visit_cap: '2000000',
    })
  );
});

test('Poseidon2b address derivation matches official Parano1d wallet.wasm golden vectors', () => {
  const allThree = new Uint8Array(32).fill(3);
  const seq = Uint8Array.from({ length: 32 }, (_, i) => i + 1);

  assert.equal(
    deriveParano1dAddressFromMasterSecret(allThree, 0),
    'o1fwkps24hna39v30lpg3jucwkdppn9emhhrfmr08xks9u505xk2hqj4v7p8'
  );
  assert.equal(
    deriveParano1dAddressFromMasterSecret(allThree, 1),
    'o1xvrzxudlwjp94rq5dtrga0k2aj6d4h646huu4kl4ju7yk6xu5pjs67hhc5'
  );
  assert.equal(
    deriveParano1dAddressFromMasterSecret(seq, 0),
    'o1wrznmh6td3mgg9mu0a3kkxxn2lnfu827uykrnpaa90mex8su9zcs5sjxrk'
  );
});

test('User wallet master secret sealing binds AAD strictly to the owning Privy user ID', () => {
  const secret = Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 11) & 0xff);
  const sealed = sealMasterSecretForUser(secret, 'did:privy:user-alpha');
  const recovered = unsealMasterSecretForUser(sealed, 'did:privy:user-alpha');
  assert.deepEqual(recovered, secret);
  assert.throws(() => unsealMasterSecretForUser(sealed, 'did:privy:user-other'));
});

test('Disposable email guard blocks temporary mail domains and allows regular addresses', () => {
  assert.equal(isDisposableEmail('tester@mailinator.com'), true);
  assert.equal(isDisposableEmail('anon@yopmail.com'), true);
  assert.equal(isDisposableEmail('founder@gmail.com'), false);
});

test('Signed HttpOnly session cookie verifies valid users and rejects tampering or expiry', () => {
  const now = 1_798_800_000_000;
  const tok = createSessionCookieToken('did:privy:user-session-1', now, 3600);
  const ok = verifySessionCookieToken(tok, now + 10_000);
  assert.deepEqual(ok, { userId: 'did:privy:user-session-1' });

  const tampered = tok.slice(0, -1) + (tok.endsWith('a') ? 'b' : 'a');
  assert.equal(verifySessionCookieToken(tampered, now + 10_000), null);
  assert.equal(verifySessionCookieToken(tok, now + 3_700_000), null);
});

test('SafeTrade NOID/USDT orderbook walk calculates slippage-capped buy and subtracts 1 NOID withdraw fee', () => {
  const asks: Array<[number, number]> = [
    [0.15, 10], // $1.50
    [0.16, 20], // $3.20
  ];
  const sim = simulateBuyNoidForUsdt(3.0, asks);
  // $3.00 * (1 - 0.006) = $2.982 usable -> 10 NOID @ 0.15 ($1.50) + 9.2625 NOID @ 0.16 ($1.482) = 19.26 NOID gross
  assert.equal(sim.grossNoid, 19.26);
  assert.equal(sim.netNoidAfterWithdrawFee, 18.26);
  assert.equal(sim.worstAskPrice, 0.16);
  assert.ok(sim.maxPriceCap > 0.16 && sim.maxPriceCap < 0.17);
});
