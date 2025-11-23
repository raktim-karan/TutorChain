# TutorChain Solidity Contracts

This folder contains a minimal ERC-721 smart contract for TutorChain certificate NFTs and instructions to compile and test locally.

Files:
- `TutorCertificate.sol` — ERC-721 token with on-chain certificate fields (score, courseName, dateEarned) and issuer control.
- `package.json` — devDependencies and scripts for Hardhat.
- `hardhat.config.js` — Hardhat configuration (Solidity 0.8.19).

Requirements
- Node.js (v18+ recommended)
- npm or yarn
- Rust toolchain is NOT required for these Solidity contracts

Quickstart (PowerShell)
```powershell
cd 'c:\Users\Raktim Karan\tutorchainCopy\contracts\solidity'
npm install
npm run compile
npm test
```

Deploying to Arbitrum (outline)

1. Create an RPC endpoint (Alchemy/Infura/Your node) for Arbitrum One or Arbitrum Sepolia testnet.
2. Create a `.env` file in the project root with the following (do NOT commit private keys):

```
ARBITRUM_RPC_URL=https://your-arbitrum-rpc
PRIVATE_KEY=0xyour_private_key_here
```

3. (Optional) Uncomment or add an Arbitrum network in `hardhat.config.js`, for example:

```js
arbitrum: {
	url: process.env.ARBITRUM_RPC_URL || '',
	accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
}
```

4. This repository includes a simple deploy helper at `scripts/deploy.js`. To deploy locally (Hardhat network) run:

```powershell
cd 'c:\Users\Raktim Karan\tutorchainCopy\contracts\solidity'
npm install
npx hardhat run scripts/deploy.js
```

To deploy to Arbitrum (after setting `ARBITRUM_RPC_URL` and `PRIVATE_KEY` in your `.env`), run:

```powershell
npx hardhat run --network arbitrum scripts/deploy.js
```

5. After successful deployment, copy the deployed contract address and add it to the frontend environment variable `VITE_CERT_CONTRACT_ADDRESS` in the project root `.env` file. Example (`.env` in the project root):

```dotenv
VITE_CERT_CONTRACT_ADDRESS=0xDeployedAddressHere
```

This will allow the frontend (Vite) to pick up the contract address at build/runtime.

IPFS / Metadata
- For on-chain verifiability, put certificate metadata JSON and generated images on IPFS (e.g. using `nft.storage` or Pinata) and pass the returned `ipfs://` URL as `tokenURI` when minting.

Next steps I can help with
- Add automated tests (`test/`) that mint and validate certificate metadata.
- Add a deployment script and Hardhat tasks to mint test certificates.
- Integrate with the Node.js backend to call minting when students complete modules.
