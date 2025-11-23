require("@nomicfoundation/hardhat-toolbox");
// `dotenv` is optional here — wrap in try/catch so tests run without a .env installed
try { require("dotenv").config(); } catch (e) { /* ignore if dotenv not installed */ }

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    compilers: [
      {
        version: "0.8.19",
        settings: { optimizer: { enabled: true, runs: 200 } }
      }
    ]
  },
  // Hardhat will look for contracts in the `contracts/` directory inside
  // this project folder. We keep the default layout by pointing sources
  // to the `./contracts` subdirectory.
  paths: {
    sources: "./contracts"
  },
  networks: {
    hardhat: {},
    // Example Arbitrum One configuration (set RPC and PRIVATE_KEY in .env)
    // arbitrum: {
    //   url: process.env.ARBITRUM_RPC_URL || "",
    //   accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
    // }
  }
};
