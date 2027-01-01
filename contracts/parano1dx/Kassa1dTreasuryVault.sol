// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * Minimal ERC-20 interface for Base USDC / ERC-20 treasury payouts.
 */
interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/**
 * Interface matching Parano1dX's live deployed immutable VVerifier on Base Sepolia:
 * 0xF99629B775f873830906EB6D747D50A5979059f6
 */
interface IVVerifierMinimal {
    struct VBase {
        bytes32 commitment;
        bytes32 root;
        bytes raw;
    }

    struct VQuery {
        uint256 index;
        bytes proof;
    }

    function commitment(bytes calldata baseBytes) external pure returns (bytes32);
    function prepareCache(
        bytes calldata baseBytes,
        bytes32 request,
        bytes32 context
    ) external view returns (bytes memory);
    function checkQueries(
        bytes calldata baseBytes,
        uint256 offset,
        bytes calldata queriesBytes,
        bytes calldata cacheBytes
    ) external view returns (bool);
}

/**
 * Kassa1dTreasuryVault
 *
 * Extends ignotusnemo/parano1dx Parano1dVault.sol so a Parano1d merchant or
 * 39-chain solver treasury can receive Base ETH or Base USDC (ERC-20) and
 * authorize withdrawals using the same 64-query post-quantum FRI verification
 * against the immutable Parano1dX VVerifier.
 *
 * Domain separation:
 * - Native ETH withdrawal:   "Parano1dX/v1/withdraw/EVM"
 * - ERC-20 token withdrawal: "Kassa1d/Parano1dX/v1/withdrawERC20/EVM"
 *
 * Zero ECDSA admin keys. Every withdrawal is authorized exclusively by the
 * 32-byte Parano1d authority commitment and consumes a monotonic nonce once.
 */
contract Kassa1dTreasuryVault {
    bytes32 public immutable authority;
    bytes32 public immutable parameters;
    address public immutable verifier;
    uint256 public nonce;

    mapping(bytes32 => mapping(bytes32 => uint256)) public progress;
    mapping(bytes32 => mapping(bytes32 => bytes32)) public cacheHashes;
    mapping(bytes32 => mapping(bytes32 => bytes32)) public cacheShaHashes;

    event EthAuthorized(address indexed recipient, uint256 amount, uint256 indexed usedNonce);
    event TokenAuthorized(
        address indexed token,
        address indexed recipient,
        uint256 amount,
        uint256 indexed usedNonce
    );

    constructor(bytes32 commitment, bytes32 parameterId, address checker) payable {
        require(commitment != bytes32(0), "zero authority");
        require(checker != address(0), "zero verifier");
        authority = commitment;
        parameters = parameterId;
        verifier = checker;
    }

    receive() external payable {}

    function ethRequestMessage(
        address recipient,
        uint256 amount,
        uint256 expiry
    ) public view returns (bytes memory) {
        return abi.encodePacked(
            "Parano1dX/v1/withdraw/EVM",
            block.chainid,
            address(this),
            parameters,
            nonce,
            recipient,
            amount,
            expiry
        );
    }

    function tokenRequestMessage(
        address token,
        address recipient,
        uint256 amount,
        uint256 expiry
    ) public view returns (bytes memory) {
        return abi.encodePacked(
            "Kassa1d/Parano1dX/v1/withdrawERC20/EVM",
            block.chainid,
            address(this),
            parameters,
            nonce,
            token,
            recipient,
            amount,
            expiry
        );
    }

    function tokenRequestId(
        address token,
        address recipient,
        uint256 amount,
        uint256 expiry
    ) external view returns (bytes32) {
        return sha256(tokenRequestMessage(token, recipient, amount, expiry));
    }

    function tokenRequestContext(
        address token,
        address recipient,
        uint256 amount,
        uint256 expiry
    ) external view returns (bytes32) {
        return keccak256(tokenRequestMessage(token, recipient, amount, expiry));
    }

    function _safeTransfer(address token, address recipient, uint256 amount) internal {
        (bool ok, bytes memory ret) = token.call(
            abi.encodeWithSelector(IERC20Minimal.transfer.selector, recipient, amount)
        );
        require(ok && (ret.length == 0 || abi.decode(ret, (bool))), "erc20 transfer failed");
    }

    /**
     * Stepwise 64-query post-quantum FRI authorization for ERC-20 payouts (e.g. Base USDC).
     * Mirrors Parano1dVault.authorize's 1 init tx + N query batch txs (~7 txs total).
     */
    function authorizeToken(
        address token,
        address recipient,
        uint256 amount,
        uint256 expiry,
        bytes calldata baseBytes,
        bytes calldata queriesBytes,
        uint256 queryCount,
        bytes calldata cacheBytes
    ) external {
        require(token != address(0) && recipient != address(0) && recipient != address(this), "bad target");
        require(block.number <= expiry && amount > 0, "expired or zero");
        require(amount <= IERC20Minimal(token).balanceOf(address(this)), "insufficient token balance");

        bytes memory message = tokenRequestMessage(token, recipient, amount, expiry);
        bytes32 request = sha256(message);
        bytes32 context = keccak256(message);

        IVVerifierMinimal checker = IVVerifierMinimal(verifier);
        require(checker.commitment(baseBytes) == authority, "authority mismatch");

        bytes memory jobMessage = abi.encode(request, context, baseBytes);
        bytes32 job = sha256(jobMessage);
        bytes32 jobOther = keccak256(jobMessage);

        uint256 at = progress[job][jobOther];
        if (at == 0) {
            require(queryCount == 0 && queriesBytes.length == 0 && cacheBytes.length == 0, "initialize first");
            bytes memory prepared = checker.prepareCache(baseBytes, request, context);
            cacheHashes[job][jobOther] = keccak256(prepared);
            cacheShaHashes[job][jobOther] = sha256(prepared);
            progress[job][jobOther] = 1;
            return;
        }

        require(queryCount > 0 && at - 1 + queryCount <= 64, "query bounds");
        require(
            keccak256(cacheBytes) == cacheHashes[job][jobOther] &&
                sha256(cacheBytes) == cacheShaHashes[job][jobOther],
            "authenticated cache mismatch"
        );
        require(checker.checkQueries(baseBytes, at - 1, queriesBytes, cacheBytes), "invalid fri queries");

        at += queryCount;
        if (at < 65) {
            progress[job][jobOther] = at;
            return;
        }

        delete progress[job][jobOther];
        delete cacheHashes[job][jobOther];
        delete cacheShaHashes[job][jobOther];
        uint256 usedNonce = nonce;
        ++nonce;

        _safeTransfer(token, recipient, amount);
        emit TokenAuthorized(token, recipient, amount, usedNonce);
    }
}
