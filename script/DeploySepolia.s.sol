// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {GovernanceToken} from "../contracts/GovernanceToken.sol";
import {BudgetToken} from "../contracts/BudgetToken.sol";
import {Treasury} from "../contracts/Treasury.sol";
import {BudgetGovernor} from "../contracts/BudgetGovernor.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";

/// @notice Minimal Foundry deployment of the five contracts and deployer-owned
/// role bootstrap. Run with `forge script --account <encrypted-account>`.
/// Delegations and BUD seed transfer are separate standard `cast send --account`
/// steps so no plaintext private key or custom signer framework is required.
contract DeploySepolia is Script {
    uint256 internal constant EXPECTED_CHAIN_ID = 11155111;
    uint256 internal constant MIN_DELAY = 120;
    bytes32 internal constant DEFAULT_ADMIN_ROLE = 0x00;

    struct Inputs {
        address a;
        address b;
        address c;
        address d;
        address funding;
        address deployer;
    }

    struct Deployment {
        GovernanceToken gov;
        BudgetToken bud;
        Treasury treasury;
        TimelockController timelock;
        BudgetGovernor governor;
    }

    function run() external returns (Deployment memory deployed) {
        _requireSepoliaChain();
        Inputs memory inputs = _inputs();
        vm.startBroadcast();
        require(tx.origin == inputs.deployer, "SC10_DEPLOYER_ACCOUNT");
        deployed.gov = new GovernanceToken(inputs.a, inputs.b, inputs.c, inputs.d);
        deployed.bud = new BudgetToken(inputs.funding);
        deployed.treasury = new Treasury(address(deployed.bud), inputs.deployer);
        deployed.timelock = new TimelockController(MIN_DELAY, new address[](0), new address[](0), inputs.deployer);
        deployed.governor =
            new BudgetGovernor(address(deployed.gov), address(deployed.treasury), address(deployed.timelock));
        deployed.treasury.grantRole(deployed.treasury.SPENDER_ROLE(), address(deployed.timelock));
        deployed.treasury.grantRole(DEFAULT_ADMIN_ROLE, address(deployed.timelock));
        deployed.timelock.grantRole(deployed.timelock.PROPOSER_ROLE(), address(deployed.governor));
        deployed.timelock.grantRole(deployed.timelock.EXECUTOR_ROLE(), address(deployed.governor));
        deployed.timelock.grantRole(deployed.timelock.CANCELLER_ROLE(), address(deployed.governor));
        deployed.treasury.renounceRole(DEFAULT_ADMIN_ROLE, inputs.deployer);
        deployed.timelock.renounceRole(DEFAULT_ADMIN_ROLE, inputs.deployer);
        vm.stopBroadcast();

        _verifyCore(deployed, inputs.deployer);
        console2.log("SC10_FOUNDRY_CORE_READY");
        console2.log("Follow-up: four encrypted-account GOV delegate calls and one encrypted-account BUD transfer");
        console2.log("GOV", address(deployed.gov));
        console2.log("BUD", address(deployed.bud));
        console2.log("Treasury", address(deployed.treasury));
        console2.log("Timelock", address(deployed.timelock));
        console2.log("Governor", address(deployed.governor));
    }

    function _requireSepoliaChain() internal view {
        require(block.chainid == EXPECTED_CHAIN_ID, "SC10_CHAIN_ID");
    }

    function _inputs() internal returns (Inputs memory inputs) {
        inputs.a = vm.envAddress("SC10_A");
        inputs.b = vm.envAddress("SC10_B");
        inputs.c = vm.envAddress("SC10_C");
        inputs.d = vm.envAddress("SC10_D");
        inputs.funding = vm.envAddress("SC10_FUNDING");
        inputs.deployer = vm.envAddress("SC10_DEPLOYER");
        require(
            inputs.a != address(0) && inputs.b != address(0) && inputs.c != address(0) && inputs.d != address(0),
            "SC10_ROLE_ADDRESS"
        );
        require(inputs.funding != address(0) && inputs.deployer != address(0), "SC10_ACCOUNT_ADDRESS");
    }

    function _verifyCore(Deployment memory deployed, address deployer) internal view {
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
        require(!deployed.treasury.hasRole(DEFAULT_ADMIN_ROLE, deployer), "DEPLOYER_TREASURY_ADMIN");
        require(!deployed.timelock.hasRole(DEFAULT_ADMIN_ROLE, deployer), "DEPLOYER_TIMELOCK_ADMIN");
    }
}
