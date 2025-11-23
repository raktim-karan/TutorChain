export async function addArbitrumSepolia(rpcUrl?: string): Promise<boolean> {
  if (typeof (window as any).ethereum === 'undefined') {
    console.error('MetaMask not detected');
    return false;
  }

  const chainId = '0x66EED'; // 421613 hex
  const params = {
    chainId,
    chainName: 'Arbitrum Sepolia Testnet',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: [rpcUrl || 'https://arb-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY'],
    blockExplorerUrls: ['https://sepolia.arbiscan.io']
  };

  try {
    await (window as any).ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [params]
    });
    return true;
  } catch (err) {
    console.error('Failed to add Arbitrum Sepolia to MetaMask', err);
    return false;
  }
}
