// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {GovernanceToken} from "../contracts/GovernanceToken.sol";
import {BudgetToken} from "../contracts/BudgetToken.sol";
import {Treasury} from "../contracts/Treasury.sol";
import {BudgetGovernor} from "../contracts/BudgetGovernor.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

/// @notice Standard Foundry deployment path for the five-contract Sepolia release.
///
/// Dry-run with `forge script` performs the exact 17-transaction sequence without
/// broadcast. Add `--broadcast` only after fresh owner authorization and nonce,
/// balance and fee evidence are available.
contract DeploySepolia is Script {
    uint256 internal constant EXPECTED_CHAIN_ID = 11155111;
    uint256 internal constant MIN_DELAY = 120;
    uint256 internal constant TREASURY_SEED = 10_000 ether;
    bytes32 internal constant DEFAULT_ADMIN_ROLE = 0x00;

    struct Inputs {
        address a;
        address b;
        address c;
        address d;
        address funding;
        address deployer;
        uint256 aKey;
        uint256 bKey;
        uint256 cKey;
        uint256 dKey;
        uint256 fundingKey;
        uint256 deployerKey;
    }

    struct Deployment {
        GovernanceToken gov;
        BudgetToken bud;
        Treasury treasury;
        TimelockController timelock;
        BudgetGovernor governor;
    }

    function _requireSepoliaChain() internal view {
        require(block.chainid == EXPECTED_CHAIN_ID, "SC10_CHAIN_ID");
    }

    function run() external returns (Deployment memory deployed) {
        _requireSepoliaChain();
        Inputs memory inputs = _inputs();
        deployed = _deploy(inputs);
        _bootstrap(deployed, inputs);
        _verify(deployed, inputs);
        console2.log("SC10_FOUNDRY_DEPLOYMENT_READY");
        console2.log("GOV", address(deployed.gov));
        console2.log("BUD", address(deployed.bud));
        console2.log("Treasury", address(deployed.treasury));
        console2.log("Timelock", address(deployed.timelock));
        console2.log("Governor", address(deployed.governor));
    }

    function _inputs() internal returns (Inputs memory inputs) {
        inputs.a = vm.envAddress("SC10_A");
        inputs.b = vm.envAddress("SC10_B");
        inputs.c = vm.envAddress("SC10_C");
        inputs.d = vm.envAddress("SC10_D");
        inputs.funding = vm.envAddress("SC10_FUNDING");
        inputs.deployer = vm.envAddress("SC10_DEPLOYER");
        inputs.aKey = vm.envUint("SC10_A_KEY");
        inputs.bKey = vm.envUint("SC10_B_KEY");
        inputs.cKey = vm.envUint("SC10_C_KEY");
        inputs.dKey = vm.envUint("SC10_D_KEY");
        inputs.fundingKey = vm.envUint("SC10_FUNDING_KEY");
        inputs.deployerKey = vm.envUint("SC10_DEPLOYER_KEY");
        require(vm.addr(inputs.deployerKey) == inputs.deployer, "SC10_DEPLOYER_KEY");
        require(vm.addr(inputs.fundingKey) == inputs.funding, "SC10_FUNDING_KEY");
        require(
            vm.addr(inputs.aKey) == inputs.a && vm.addr(inputs.bKey) == inputs.b && vm.addr(inputs.cKey) == inputs.c
                && vm.addr(inputs.dKey) == inputs.d,
            "SC10_ROLE_KEYS"
        );
    }

    function _deploy(Inputs memory inputs) internal returns (Deployment memory deployed) {
        vm.startBroadcast(inputs.deployerKey);
        deployed.gov = new GovernanceToken(inputs.a, inputs.b, inputs.c, inputs.d);
        deployed.bud = new BudgetToken(inputs.funding);
        deployed.treasury = new Treasury(address(deployed.bud), inputs.deployer);
        deployed.timelock = new TimelockController(MIN_DELAY, new address[](0), new address[](0), inputs.deployer);
        deployed.governor =
            new BudgetGovernor(address(deployed.gov), address(deployed.treasury), address(deployed.timelock));
        vm.stopBroadcast();
    }

    function _bootstrap(Deployment memory deployed, Inputs memory inputs) internal {
        vm.startBroadcast(inputs.deployerKey);
        deployed.treasury.grantRole(deployed.treasury.SPENDER_ROLE(), address(deployed.timelock));
        deployed.treasury.grantRole(DEFAULT_ADMIN_ROLE, address(deployed.timelock));
        deployed.timelock.grantRole(deployed.timelock.PROPOSER_ROLE(), address(deployed.governor));
        deployed.timelock.grantRole(deployed.timelock.EXECUTOR_ROLE(), address(deployed.governor));
        deployed.timelock.grantRole(deployed.timelock.CANCELLER_ROLE(), address(deployed.governor));
        deployed.treasury.renounceRole(DEFAULT_ADMIN_ROLE, inputs.deployer);
        deployed.timelock.renounceRole(DEFAULT_ADMIN_ROLE, inputs.deployer);
        vm.stopBroadcast();

        _delegate(deployed.gov, inputs.aKey, inputs.a);
        _delegate(deployed.gov, inputs.bKey, inputs.b);
        _delegate(deployed.gov, inputs.cKey, inputs.c);
        _delegate(deployed.gov, inputs.dKey, inputs.d);

        vm.startBroadcast(inputs.fundingKey);
        deployed.bud.transfer(address(deployed.treasury), TREASURY_SEED);
        vm.stopBroadcast();
    }

    function _delegate(GovernanceToken gov, uint256 key, address account) internal {
        vm.startBroadcast(key);
        gov.delegate(account);
        vm.stopBroadcast();
    }

    function _verify(Deployment memory deployed, Inputs memory inputs) internal view {
        require(deployed.treasury.hasRole(deployed.treasury.SPENDER_ROLE(), address(deployed.timelock)), "SPENDER_ROLE");
        require(deployed.treasury.hasRole(DEFAULT_ADMIN_ROLE, address(deployed.timelock)), "TREASURY_ADMIN");
        require(
            deployed.timelock.hasRole(deployed.timelock.PROPOSER_ROLE(), address(deployed.governor)), "PROPOSER_ROLE"
        );
        require(
            deployed.timelock.hasRole(deployed.timelock.EXECUTOR_ROLE(), address(deployed.governor)), "EXECUTOR_ROLE"
        );
        require(
            deployed.timelock.hasRole(deployed.timelock.CANCELLER_ROLE(), address(deployed.governor)), "CANCELLER_ROLE"
        );
        require(!deployed.treasury.hasRole(DEFAULT_ADMIN_ROLE, inputs.deployer), "DEPLOYER_TREASURY_ADMIN");
        require(!deployed.timelock.hasRole(DEFAULT_ADMIN_ROLE, inputs.deployer), "DEPLOYER_TIMELOCK_ADMIN");
        require(
            deployed.gov.delegates(inputs.a) == inputs.a && deployed.gov.delegates(inputs.b) == inputs.b
                && deployed.gov.delegates(inputs.c) == inputs.c && deployed.gov.delegates(inputs.d) == inputs.d,
            "DELEGATION"
        );
        require(deployed.bud.balanceOf(address(deployed.treasury)) == TREASURY_SEED, "TREASURY_SEED");
        require(deployed.bud.balanceOf(inputs.funding) == 10_000 ether, "FUNDING_REMAINDER");
    }
}
