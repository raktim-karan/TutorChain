const hre = require('hardhat');

async function main() {
  console.log('Running deploy script...');
  const network = hre.network.name;
  console.log('Network:', network);

  // Attempt to use the newer helper if available (Hardhat + ethers v6), otherwise fallback
  let contract;
  try {
    if (hre.ethers.deployContract) {
      contract = await hre.ethers.deployContract('TutorCertificate', ['Tutor Certificate', 'TCRT']);
      await contract.waitForDeployment();
      console.log('Deployed TutorCertificate to:', contract.target);
    } else {
      const Factory = await hre.ethers.getContractFactory('TutorCertificate');
      contract = await Factory.deploy('Tutor Certificate', 'TCRT');
      // In ethers v5 compatibility, wait for tx to be mined
      if (contract.deployTransaction) {
        await contract.deployTransaction.wait();
      }
      console.log('Deployed TutorCertificate to:', contract.address || contract.target);
    }

    console.log('\n➡️  Copy the deployed address above into your frontend `.env` as `VITE_CERT_CONTRACT_ADDRESS`');
  } catch (err) {
    console.error('Deployment failed:', err);
    process.exitCode = 1;
  }
}

main();
