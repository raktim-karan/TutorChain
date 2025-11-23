const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

async function main() {
  const rpc = 'http://127.0.0.1:8545';
  // Use Hardhat default account #0 private key (local testing only)
  const privateKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

  const artifactPath = path.resolve(__dirname, '..', 'artifacts', 'contracts', 'TutorCertificate.sol', 'TutorCertificate.json');
  if (!fs.existsSync(artifactPath)) {
    console.error('Artifact not found at', artifactPath);
    process.exit(1);
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  const abi = artifact.abi;
  const bytecode = artifact.bytecode;

  const provider = new ethers.JsonRpcProvider(rpc);
  const wallet = new ethers.Wallet(privateKey, provider);

  console.log('Deploying using account', wallet.address);
  const factory = new ethers.ContractFactory(abi, bytecode, wallet);
  const contract = await factory.deploy('Tutor Certificate', 'TCRT');
  await contract.waitForDeployment();
  console.log('Deployed TutorCertificate at:', contract.target || contract.address);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
