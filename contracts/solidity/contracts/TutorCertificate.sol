// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

/// @title TutorChain Certificate NFT
/// @notice ERC721 token to mint verifiable certificates for completed modules/courses
/// @dev Stores basic on-chain metadata (score, courseName, dateEarned) and tokenURI points to IPFS metadata
contract TutorCertificate is ERC721, Ownable {
    using Counters for Counters.Counter;
    Counters.Counter private _tokenIds;

    struct Certificate {
        uint8 score; // 0-100
        string courseName;
        uint256 dateEarned; // unix timestamp
    }

    // tokenId => Certificate
    mapping(uint256 => Certificate) private _certificates;

    // Optional: a minter role (single address controlled by owner)
    address public issuer;

    event CertificateMinted(address indexed to, uint256 indexed tokenId, string courseName, uint8 score);
    event IssuerUpdated(address indexed oldIssuer, address indexed newIssuer);

    constructor(string memory name_, string memory symbol_) ERC721(name_, symbol_) {
        issuer = owner();
    }

    modifier onlyIssuer() {
        require(msg.sender == issuer || msg.sender == owner(), "Not authorized to mint");
        _;
    }

    /// @notice Update the authorized issuer address (only owner)
    function setIssuer(address newIssuer) external onlyOwner {
        address old = issuer;
        issuer = newIssuer;
        emit IssuerUpdated(old, newIssuer);
    }

    /// @notice Mint a certificate NFT to `to` with `tokenURI` metadata and store score/course
    /// @dev Only `issuer` or owner can call
    function mintCertificate(
        address to,
        string calldata tokenURI,
        uint8 score,
        string calldata courseName
    ) external onlyIssuer returns (uint256) {
        _tokenIds.increment();
        uint256 newId = _tokenIds.current();
        _safeMint(to, newId);
        _setTokenURI(newId, tokenURI);

        _certificates[newId] = Certificate({
            score: score,
            courseName: courseName,
            dateEarned: block.timestamp
        });

        emit CertificateMinted(to, newId, courseName, score);
        return newId;
    }

    // ======== Metadata helpers ========
    // We use a small internal tokenURI storage to keep the contract self-contained.
    mapping(uint256 => string) private _tokenURIs;

    function _setTokenURI(uint256 tokenId, string memory _tokenURI) internal virtual {
        require(_exists(tokenId), "URI set of nonexistent token");
        _tokenURIs[tokenId] = _tokenURI;
    }

    function tokenURI(uint256 tokenId) public view virtual override returns (string memory) {
        require(_exists(tokenId), "ERC721Metadata: URI query for nonexistent token");
        string memory _uri = _tokenURIs[tokenId];
        return _uri;
    }

    // ======== Certificate getters ========
    function getCertificate(uint256 tokenId) external view returns (uint8 score, string memory courseName, uint256 dateEarned) {
        require(_exists(tokenId), "Certificate query for nonexistent token");
        Certificate memory c = _certificates[tokenId];
        return (c.score, c.courseName, c.dateEarned);
    }

    function totalCertifications() external view returns (uint256) {
        return _tokenIds.current();
    }

    // ======== Burn (optional) ========
    function burn(uint256 tokenId) external {
        // Only token owner or approved can burn
        require(_isApprovedOrOwner(msg.sender, tokenId), "Not owner nor approved");
        _burn(tokenId);
        delete _certificates[tokenId];
        delete _tokenURIs[tokenId];
    }
}
