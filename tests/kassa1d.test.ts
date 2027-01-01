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
import { validateOriginRefundAddress } from '../src/lib/multichain-39.ts';
import { compileAndVerifyPruvContract, PRUV_TEMPLATES } from '../src/lib/pruv-contracts.ts';

test('Parano1d bech32m validates canonical mainnet addresses and rejects invalid forms', () => {
  const mainnetAddr = 'o1sk6hjgwlwpmcakadasu5g7dwqcmdzvk74h687dc26ec6zd204teswyr5zm';
  const decoded = decodeParano1dAddress(mainnetAddr);
  assert.equal(decoded.valid, true);
  if (decoded.valid) {
    assert.equal(decoded.bytes.length, 32);
    assert.equal(encodeParano1dAddress(decoded.bytes), mainnetAddr);
  }

  // Corrupt last checksum character
  const corrupted = mainnetAddr.slice(0, -1) + (mainnetAddr.endsWith('m') ? 'q' : 'm');
  assert.equal(isValidParano1dAddress(corrupted), false);

  // Reject mixed case
  assert.equal(isValidParano1dAddress('O1' + mainnetAddr.slice(2)), false);

  // Reject wrong HRP
  assert.equal(isValidParano1dAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), false);

  // Reject all-zero 32-byte commitment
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
  buf[698] = 0x0a; // claim_can_close | recovery_can_close

  const res = decodeNoidObj3Opening(buf.toString('hex'));
  assert.ok(res);
  assert.equal(res.valid, true);
  assert.equal(res.kind, 'noidobj3-opening');
  assert.equal(res.details.state0, '42');
  assert.equal(res.details.state1, '99');
  assert.equal(res.details.deadlineHeight, '467280');
  assert.equal(res.details.maxFeeNoid, '1');
  assert.equal(res.details.maxPayoutNoid, '5');

  // Bad ABI version rejected
  const badAbi = Buffer.from(buf);
  badAbi.writeUInt16LE(2, 8);
  const badAbiRes = decodeNoidObj3Opening(badAbi.toString('hex'));
  assert.equal(badAbiRes?.valid, false);

  // Truncated length rejected
  const truncated = decodeNoidObj3Opening(buf.subarray(0, 698).toString('hex'));
  assert.equal(truncated?.valid, false);
});

test('Kassa1d portable commerce receipt detects 1-character tampering offline', async () => {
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

  const validRes = await verifyReceiptInput(JSON.stringify(receipt));
  assert.equal(validRes.valid, true);
  assert.equal(validRes.kind, 'kassa1d-portable-receipt');

  // Tamper amount from 48 NOID -> 49 NOID
  const tampered = { ...receipt, amountNoid: '49 NOID' };
  const tamperedRes = await verifyReceiptInput(JSON.stringify(tampered));
  assert.equal(tamperedRes.valid, false);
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
  assert.equal(validateOriginRefundAddress('tron', '0x4a267fC4Fbf627Ae4C8A9139708d60981c53c550'), false);
  assert.equal(validateOriginRefundAddress('sol', ''), false);
});

test('All 3 Kassa1d Pruv ABI 3 contracts compile and verify cleanly', async () => {
  assert.equal(PRUV_TEMPLATES.length, 3);
  for (const tpl of PRUV_TEMPLATES) {
    const res = await compileAndVerifyPruvContract(tpl.id);
    assert.equal(res.verified, true);
    assert.equal(res.z3Result, 'sat + unsat');
    assert.match(res.smt2Proof, /\(set-logic QF_BV\)/);
    assert.equal((res.compiledProgram as { kind?: string }).kind, 'custom_program');
  }
});
