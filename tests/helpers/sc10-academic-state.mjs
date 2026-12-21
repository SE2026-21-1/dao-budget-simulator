import assert from 'node:assert/strict';
import { ContractFactory, Interface, TypedDataEncoder, ZeroAddress, ZeroHash, getAddress, getBytes,
  getCreateAddress, hexlify, id, keccak256, toBeHex, zeroPadValue } from 'ethers';
import { SOURCE, quantity } from '../../scripts/sc10_case_profile.mjs';

const creates = ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'];
const grants = [
  ['Treasury', 'SPENDER_ROLE', 'Timelock'], ['Treasury', 'DEFAULT_ADMIN_ROLE', 'Timelock'],
  ['Timelock', 'PROPOSER_ROLE', 'Governor'], ['Timelock', 'EXECUTOR_ROLE', 'Governor'],
  ['Timelock', 'CANCELLER_ROLE', 'Governor'],
];
const roleId = name => name === 'DEFAULT_ADMIN_ROLE' ? ZeroHash : id(name);
const names = { GOV: 'Governance Token', BUD: 'Budget Token', Governor: 'BudgetGovernor' };
const unit = 10n ** 18n;
const seed = 10_000n * unit;

// In the pinned e17 compiler output, numeric AST ids order the local links first,
// then the seven OpenZeppelin EIP712 fields in declaration order. Check each use
// before normalizing: a changed cached separator isn't visible through a getter.
function immutableWords(c, chainId) {
  const address = value => zeroPadValue(value, 32).toLowerCase();
  const short = value => `0x${Buffer.from(value).toString('hex').padEnd(62, '0')}${toBeHex(value.length).slice(2)}`;
  function domain(key) {
    const name = names[key], version = '1', verifyingContract = c[key];
    return [TypedDataEncoder.hashDomain({ name, version, chainId, verifyingContract }), toBeHex(chainId, 32),
      address(verifyingContract), id(name), id(version), short(name), short(version)];
  }
  return { GOV: domain('GOV'), BUD: [], Treasury: [address(c.BUD)], Timelock: [],
    Governor: [address(c.Treasury), address(c.GOV), ...domain('Governor')] };
}

function verifyRuntime(code, artifact, words, label) {
  assert.match(code, /^0x(?:[0-9a-f]{2})+$/i, label);
  const bytes = getBytes(code);
  const references = Object.values(artifact.immutableReferences ?? {});
  assert.equal(references.length, words.length, `${label} immutable layout`);
  for (const [index, ranges] of references.entries()) {
    for (const { start, length } of ranges) {
      assert.ok(Number.isSafeInteger(start) && start >= 0 && length === 32 && start + length <= bytes.length,
        `${label} immutable range`);
      assert.equal(hexlify(bytes.subarray(start, start + length)), words[index], `${label} immutable value`);
      bytes.fill(0, start, start + length);
    }
  }
  // Foundry's unlinked runtime contains zeros at each immutable reference.
  assert.ok(hexlify(bytes) === artifact.object, label);
  return keccak256(code);
}

/** Test-only, one validated synthetic profile and its loadPinnedCaseSource() result. */
export async function createState(profile, source) {
  const { manifestTemplate: manifest, bootstrap } = profile;
  const { accounts: a } = manifest;
  const { CONFIG: config, artifacts } = source;
  assert.equal(profile.deploymentSource, SOURCE);
  assert.equal(source.provenance.sourceCommit, SOURCE);
  assert.deepEqual(manifest.provenance, source.provenance);
  assert.deepEqual(manifest.config, config);
  assert.equal(profile.chainId, source.SEPOLIA.chainId);
  assert.equal(BigInt(config.treasurySeed), seed);
  assert.equal(bootstrap.length, 17);
  assert.deepEqual(profile.creates.map(item => item.role), creates);
  const c = Object.fromEntries(profile.creates.map(item => [item.role, item.address]));
  const abi = Object.fromEntries(creates.map(key => [key, new Interface(artifacts[key].abi)]));
  const words = immutableWords(c, profile.chainId);
  const voters = [a.A, a.B, a.C, a.D].map((address, i) => [address, [400n, 300n, 200n, 100n][i] * unit]);

  // Derive the complete initcode independently of the signed transaction plan.
  await Promise.all(creates.map(async (key, i) => {
    const op = bootstrap[i], nonce = 6 + i;
    assert.equal(op.from, a.deployer);
    assert.equal(op.to, null);
    assert.equal(op.createdRole, key);
    assert.equal(op.nonce, String(nonce));
    assert.equal(profile.creates[i].nonce, op.nonce);
    assert.equal(c[key], getCreateAddress({ from: a.deployer, nonce }));
    assert.equal(manifest.contracts[key].address, c[key]);
    const factory = new ContractFactory(abi[key], artifacts[key].bytecode.object);
    const tx = await factory.getDeployTransaction(...source.constructorArgs(key, manifest));
    assert.ok(op.data === tx.data.toLowerCase(), `${key} initcode`);
  }));
  const calls = [
    ...grants.map(([key, name, recipient]) => [key, 'grantRole', [roleId(name), c[recipient]], a.deployer]),
    ...['Treasury', 'Timelock'].map(key => [key, 'renounceRole', [ZeroHash, a.deployer], a.deployer]),
    ...voters.map(([address]) => ['GOV', 'delegate', [address], address]),
    ['BUD', 'transfer', [c.Treasury, seed], a.funding],
  ];
  for (const [i, [key, method, args, from]] of calls.entries()) {
    const op = bootstrap[i + 5];
    assert.equal(op.from, from);
    assert.equal(op.to, c[key]);
    assert.equal(op.data, abi[key].encodeFunctionData(method, args), `B${i + 6} ${key}.${method} calldata`);
  }
  for (const op of bootstrap) assert.equal(op.valueWei, '0');

  function event(key, name, ...args) {
    return { address: c[key], ...abi[key].encodeEventLog(name, args) };
  }
  const expected = [
    voters.map(([address, amount]) => event('GOV', 'Transfer', ZeroAddress, address, amount)),
    [event('BUD', 'Transfer', ZeroAddress, a.funding, config.budSupply)],
    [event('Treasury', 'RoleGranted', ZeroHash, a.deployer, a.deployer)],
    [event('Timelock', 'RoleGranted', ZeroHash, c.Timelock, a.deployer),
      event('Timelock', 'RoleGranted', ZeroHash, a.deployer, a.deployer),
      event('Timelock', 'MinDelayChange', 0, config.minDelay)],
    [event('Governor', 'VotingDelaySet', 0, config.votingDelay),
      event('Governor', 'VotingPeriodSet', 0, config.votingPeriod),
      event('Governor', 'ProposalThresholdSet', 0, config.proposalThreshold),
      event('Governor', 'QuorumNumeratorUpdated', 0, config.quorumNumerator),
      event('Governor', 'TimelockChange', ZeroAddress, c.Timelock)],
    ...grants.map(([key, name, recipient]) => [event(key, 'RoleGranted', roleId(name), c[recipient], a.deployer)]),
    ...['Treasury', 'Timelock'].map(key => [event(key, 'RoleRevoked', ZeroHash, a.deployer, a.deployer)]),
    ...voters.map(([address, amount]) => [event('GOV', 'DelegateChanged', address, ZeroAddress, address),
      event('GOV', 'DelegateVotesChanged', address, 0, amount)]),
    [event('BUD', 'Transfer', a.funding, c.Treasury, seed)],
  ];

  // Plan a fresh read set at exactly one tag. Only the verified bytecode hashes
  // cross observations; the caller meters and bounds independent RPC reads.
  async function observe(rpc, b, tag, hashes, post) {
    assert.ok(Number.isInteger(b) && b >= 1 && b <= 17);
    if (post || tag !== 'pending') quantity(tag);
    const prefix = post ? b : b - 1;
    const created = creates[b - 1];
    const checks = [];
    let runtimeHash;
    function identity(key) {
      checks.push(async () => {
        const code = await rpc('eth_getCode', [c[key], tag]);
        const label = `B${b} ${key} runtime`;
        if (key === created) runtimeHash = verifyRuntime(code, artifacts[key].deployedBytecode, words[key], label);
        else assert.equal(keccak256(code), hashes[key], label);
      });
    }
    function read(key, method, args) {
      return rpc('eth_call', [{ to: c[key], data: abi[key].encodeFunctionData(method, args) }, tag]);
    }
    function expect(key, method, value, ...args) {
      checks.push(async () => {
        // Byte equality also rejects noncanonical booleans, padding and trailing data.
        const actual = await read(key, method, args);
        assert.equal(actual, abi[key].encodeFunctionResult(method, [value]), `B${b} ${key}.${method} ${args.join(' ')}`);
      });
    }
    function clock(key) {
      expect(key, 'CLOCK_MODE', config.clockMode);
      checks.push(async () => {
        const [block, value] = await Promise.all([rpc('eth_getBlockByNumber', [tag, false]), read(key, 'clock', [])]);
        if (tag !== 'pending') assert.equal(block.number, tag);
        assert.equal(value, abi[key].encodeFunctionResult('clock', [quantity(block.timestamp)]), `B${b} ${key}.clock`);
      });
    }
    function voter([address, amount], delegated) {
      expect('GOV', 'balanceOf', amount, address);
      expect('GOV', 'delegates', delegated ? address : ZeroAddress, address);
      expect('GOV', 'getVotes', delegated ? amount : 0n, address);
    }
    function budget() {
      const paid = prefix === 17 ? seed : 0n;
      expect('BUD', 'totalSupply', config.budSupply);
      expect('BUD', 'balanceOf', BigInt(config.budSupply) - paid, a.funding);
      expect('BUD', 'balanceOf', paid, c.Treasury);
    }
    function permissions(key) {
      const treasury = key === 'Treasury';
      expect(key, 'getRoleAdmin', ZeroHash, ZeroHash);
      expect(key, 'hasRole', prefix < (treasury ? 11 : 12), ZeroHash, a.deployer);
      if (treasury) expect(key, 'budgetToken', c.BUD);
      else {
        expect(key, 'getMinDelay', config.minDelay);
        expect(key, 'hasRole', true, ZeroHash, c.Timelock);
        expect(key, 'hasRole', false, id('EXECUTOR_ROLE'), ZeroAddress);
      }
      if (key === created) expect(key, 'DEFAULT_ADMIN_ROLE', ZeroHash);
      for (const [i, [target, name, recipient]] of grants.entries()) {
        if (target !== key) continue;
        const role = roleId(name);
        if (role !== ZeroHash) {
          if (key === created) expect(key, name, role);
          expect(key, 'getRoleAdmin', ZeroHash, role);
          expect(key, 'hasRole', false, role, a.deployer);
        }
        expect(key, 'hasRole', prefix >= 6 + i, role, c[recipient]);
      }
    }

    if (created) {
      if (!post) {
        checks.push(async () => assert.equal(await rpc('eth_getCode', [c[created], tag]), '0x', `B${b} ${created} CREATE code`));
        checks.push(async () => assert.equal(await rpc('eth_getTransactionCount', [c[created], tag]), '0x0', `B${b} ${created} CREATE nonce`));
        checks.push(async () => assert.equal(await rpc('eth_getBalance', [c[created], tag]), '0x0', `B${b} ${created} CREATE balance`));
      } else {
        identity(created);
        if (names[created]) expect(created, 'name', names[created]);
        if (b <= 2) {
          expect(created, 'symbol', created);
          expect(created, 'decimals', 18);
        }
        if (b === 1) {
          clock('GOV');
          expect('GOV', 'totalSupply', config.govSupply);
          for (const entry of voters) voter(entry, false);
        } else if (b === 2) budget();
        else if (b <= 4) permissions(created);
        else {
          clock('Governor');
          expect('Governor', 'token', c.GOV);
          expect('Governor', 'treasury', c.Treasury);
          expect('Governor', 'timelock', c.Timelock);
          for (const method of ['proposalThreshold', 'votingDelay', 'votingPeriod', 'quorumDenominator'])
            expect('Governor', method, config[method]);
          expect('Governor', 'quorumNumerator()', config.quorumNumerator);
        }
      }
      if (b === 3) {
        identity('BUD');
        budget();
      } else if (b === 5) {
        for (const key of ['GOV', 'Treasury', 'Timelock']) identity(key);
        if (!post) clock('GOV');
        expect('GOV', 'totalSupply', config.govSupply);
        expect('Treasury', 'budgetToken', c.BUD);
        expect('Timelock', 'getMinDelay', config.minDelay);
      }
    } else if (b <= 10) {
      const [target, , recipient] = grants[b - 6];
      identity(target);
      identity(recipient);
      permissions(target);
      if (recipient === 'Governor') expect('Governor', 'timelock', c.Timelock);
    } else if (b <= 12 || b === 17) {
      // Recheck handover on both sides of each irreversible operation, even
      // after a milestone replay. The caller also scans for unplanned logs.
      for (const key of ['Treasury', 'Timelock', 'Governor']) identity(key);
      permissions('Treasury');
      permissions('Timelock');
      expect('Governor', 'timelock', c.Timelock);
      expect('Governor', 'treasury', c.Treasury);
      if (b === 17) {
        identity('BUD');
        budget();
      }
    } else {
      identity('GOV');
      voter(voters[b - 13], post);
    }
    await Promise.all(checks.map(check => check()));
    return runtimeHash;
  }

  async function before(rpc, b, tag, hashes) {
    await observe(rpc, b, tag, hashes, false);
  }
  async function after(rpc, b, receipt, tag, hashes) {
    assert.equal(receipt.blockNumber, tag);
    if (b <= 5) assert.equal(getAddress(receipt.contractAddress), c[creates[b - 1]], `B${b} contractAddress`);
    else assert.equal(receipt.contractAddress, null);
    const logs = receipt.logs.map(({ address, topics, data, removed }) => {
      assert.equal(removed, false, `B${b} removed log`);
      return { address: getAddress(address), topics, data };
    });
    assert.deepEqual(logs, expected[b - 1], `B${b} events`);
    return observe(rpc, b, tag, hashes, true);
  }
  return { before, after };
}
