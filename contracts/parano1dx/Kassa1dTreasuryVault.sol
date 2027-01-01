// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * Exact struct definitions matching the live deployed Parano1dX VVerifier on Base Sepolia:
 * 0xF99629B775f873830906EB6D747D50A5979059f6
 * Source: ignotusnemo/parano1dx/experiments/native-vault/evm/VVerifier.sol
 */
struct VBase {
    uint256[268] evaluations;
    bytes[7] roots;
    uint256 finalPolynomial;
    uint256[12] outputs;
    uint256[3] outerInverses;
    uint256 queryPowWitness;
}

struct VQuery {
    bytes[8] leaves;
    bytes[8] paths;
    uint256[2] inverses;
}

interface IVVerifier {
    struct Challenges {
        uint256 alpha;
        uint256 zeta;
        uint256 pcsAlpha;
        uint256[4] betas;
        uint256[64] indices;
    }

    struct QueryCache {
        Challenges challenges;
        uint256[268] powers;
        uint256[12] atZ;
    }

    function commitment(VBase calldata b) external pure returns (bytes32);

    function prepareCache(
        VBase calldata b,
        bytes32 request,
        bytes32 context
    ) external pure returns (QueryCache memory);

    function checkQueries(
        VBase calldata b,
        uint256 start,
        VQuery[] calldata queries,
        QueryCache memory cache
    ) external pure returns (bool);
}

interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/**
 * Kassa1dTreasuryVault
 *
 * Extends ignotusnemo/parano1dx Parano1dVault.sol so a Parano1d merchant or
 * 39-chain solver treasury can hold Base ETH and ERC-20 tokens (Base USDC)
 * with zero ECDSA admin keys, guarded exclusively by the live immutable
 * Parano1dX VVerifier (64 post-quantum FRI queries across stepwise txs).
 *
 * Security invariants:
 * - Exact ABI compatibility with deployed Base Sepolia VVerifier.
 * - Progress advances strictly by `queries.length` after `verifier.checkQueries` succeeds
 *   (no caller-supplied queryCount parameter).
 * - Domain-separated request envelopes for native ETH vs ERC-20 transfers.
 * - Monotonic nonce consumed before external transfer (checks-effects-interactions).
 */
contract Kassa1dTreasuryVault {
    bytes32 public immutable authority;
    bytes32 public immutable parameters;
    IVVerifier public immutable verifier;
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

    constructor(bytes32 commitment, bytes32 parameterId, IVVerifier checker) payable {
        require(commitment != bytes32(0), "zero authority");
        require(address(checker) != address(0), "zero verifier");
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

    function _stepFriJob(
        bytes memory message,
        VBase calldata base,
        VQuery[] calldata queries,
        bytes calldata cacheBytes
    ) internal returns (bool completed) {
        bytes32 request = sha256(message);
        bytes32 context = keccak256(message);
        require(verifier.commitment(base) == authority, "authority");

        bytes memory jobMessage = abi.encode(request, context, base);
        bytes32 job = sha256(jobMessage);
        bytes32 jobOther = keccak256(jobMessage);

        uint256 at = progress[job][jobOther];
        if (at == 0) {
            require(queries.length == 0 && cacheBytes.length == 0, "initialize first");
            bytes memory prepared = abi.encode(verifier.prepareCache(base, request, context));
            cacheHashes[job][jobOther] = keccak256(prepared);
            cacheShaHashes[job][jobOther] = sha256(prepared);
            progress[job][jobOther] = 1;
            return false;
        }

        require(queries.length > 0 && at - 1 + queries.length <= 64, "progress");
        require(
            keccak256(cacheBytes) == cacheHashes[job][jobOther] &&
                sha256(cacheBytes) == cacheShaHashes[job][jobOther],
            "authenticated cache"
        );

        IVVerifier.QueryCache memory cache = abi.decode(cacheBytes, (IVVerifier.QueryCache));
        require(verifier.checkQueries(base, at - 1, queries, cache), "queries");

        at += queries.length;
        if (at < 65) {
            progress[job][jobOther] = at;
            return false;
        }

        delete progress[job][jobOther];
        delete cacheHashes[job][jobOther];
        delete cacheShaHashes[job][jobOther];
        return true;
    }

    function _safeTransfer(address token, address recipient, uint256 amount) internal {
        (bool ok, bytes memory ret) = token.call(
            abi.encodeWithSelector(IERC20Minimal.transfer.selector, recipient, amount)
        );
        require(ok && (ret.length == 0 || abi.decode(ret, (bool))), "erc20 transfer failed");
    }

    function authorize(
        address payable recipient,
        uint256 amount,
        uint256 expiry,
        VBase calldata base,
        VQuery[] calldata queries,
        bytes calldata cacheBytes
    ) external {
        require(
            block.number <= expiry &&
                amount > 0 &&
                amount <= address(this).balance &&
                recipient != address(0) &&
                recipient != address(this),
            "request"
        );
        bytes memory message = ethRequestMessage(recipient, amount, expiry);
        if (!_stepFriJob(message, base, queries, cacheBytes)) return;

        uint256 usedNonce = nonce;
        ++nonce;
        (bool paid, ) = recipient.call{value: amount}("");
        require(paid, "payment");
        emit EthAuthorized(recipient, amount, usedNonce);
    }

    function authorizeToken(
        address token,
        address recipient,
        uint256 amount,
        uint256 expiry,
        VBase calldata base,
        VQuery[] calldata queries,
        bytes calldata cacheBytes
    ) external {
        require(
            token != address(0) &&
                recipient != address(0) &&
                recipient != address(this) &&
                block.number <= expiry &&
                amount > 0 &&
                amount <= IERC20Minimal(token).balanceOf(address(this)),
            "request"
        );
        bytes memory message = tokenRequestMessage(token, recipient, amount, expiry);
        if (!_stepFriJob(message, base, queries, cacheBytes)) return;

        uint256 usedNonce = nonce;
        ++nonce;
        _safeTransfer(token, recipient, amount);
        emit TokenAuthorized(token, recipient, amount, usedNonce);
    }
}
