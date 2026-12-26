// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {DeploySepolia} from "../../script/DeploySepolia.s.sol";

contract DeploySepoliaHarness is DeploySepolia {
    function requireChain() external view {
        _requireSepoliaChain();
    }
}

contract DeploySepoliaScriptTest is Test {
    DeploySepoliaHarness internal harness;

    function setUp() public {
        harness = new DeploySepoliaHarness();
    }

    function testAcceptsOnlySepoliaChain() public {
        vm.chainId(11155111);
        harness.requireChain();
    }

    function testRejectsWrongChainEvenWhenOverrideWouldBeSet() public {
        vm.chainId(31337);
        vm.expectRevert(bytes("SC10_CHAIN_ID"));
        harness.requireChain();
    }
}
