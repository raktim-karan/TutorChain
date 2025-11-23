import React, { useEffect, useState } from 'react';
import { BrowserProvider, JsonRpcProvider, Contract } from 'ethers';
import { X, ExternalLink } from 'lucide-react';

interface VerifyModalProps {
  open: boolean;
  onClose: () => void;
  tokenId: string | number;
  txHash?: string | null;
  contractAddress: string;
}

const ABI = [
  'function getCertificate(uint256 tokenId) view returns (uint8,string,uint256)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)'
];

export const VerifyModal: React.FC<VerifyModalProps> = ({ open, onClose, tokenId, txHash, contractAddress }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [onchain, setOnchain] = useState<any>(null);
  const [metadata, setMetadata] = useState<any>(null);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    (async () => {
      setError(null);
      setLoading(true);
      setOnchain(null);
      setMetadata(null);
      try {
        // Use MetaMask provider when available, otherwise fallback to a public Sepolia RPC
        const provider = (window as any).ethereum ? new BrowserProvider((window as any).ethereum) : new JsonRpcProvider('https://arb-sepolia.publicnode.com');
        const signerOrProvider = provider.getSigner ? await provider.getSigner().catch(() => provider) : provider;
        const contract = new Contract(contractAddress, ABI, signerOrProvider as any);

        const cert = await contract.getCertificate(tokenId);
        const owner = await contract.ownerOf(tokenId).catch(() => null);
        const tokenURI: string = await contract.tokenURI(tokenId).catch(() => '');

        if (!mounted) return;
        setOnchain({ score: Number(cert[0]), courseName: String(cert[1]), dateEarned: Number(cert[2]), owner, tokenURI });

        // Fetch metadata if tokenURI present
        if (tokenURI) {
          let url = tokenURI;
          if (url.startsWith('ipfs://')) url = 'https://ipfs.io/ipfs/' + url.slice(7);
          try {
            const res = await fetch(url);
            if (res.ok) {
              const json = await res.json();
              if (mounted) setMetadata(json);
            }
          } catch (e) {
            // ignore metadata fetch errors
          }
        }

      } catch (err: any) {
        if (mounted) setError(String(err?.message || err));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => { mounted = false; };
  }, [open, tokenId, contractAddress]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-2xl bg-slate-900 rounded-xl overflow-hidden border border-slate-800">
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <h3 className="text-lg font-semibold">Verify Certificate</h3>
          <div className="flex items-center gap-2">
            {txHash ? (
              <a href={`https://sepolia.arbiscan.io/tx/${txHash}`} target="_blank" rel="noopener noreferrer" className="text-xs text-cyan-400 px-2 py-1 bg-cyan-900/10 rounded flex items-center gap-2">
                <ExternalLink className="w-3 h-3" /> View on Arbiscan
              </a>
            ) : null}
            <button onClick={onClose} className="p-1 rounded hover:bg-slate-800" title="Close modal"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="p-6">
          {loading && <div className="text-sm text-slate-400">Verifying on-chain data...</div>}
          {error && <div className="text-sm text-rose-400">Error: {error}</div>}

          {onchain && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-400">Course</div>
                <div className="font-semibold text-white mb-2">{onchain.courseName}</div>

                <div className="text-xs text-slate-400">Score</div>
                <div className="font-mono text-green-400 mb-2">{onchain.score}%</div>

                <div className="text-xs text-slate-400">Date Earned (unix)</div>
                <div className="text-sm text-slate-300 mb-2">{onchain.dateEarned}</div>

                <div className="text-xs text-slate-400">Owner</div>
                <div className="text-sm text-slate-300 break-all">{onchain.owner || 'N/A'}</div>
              </div>

              <div>
                <div className="text-xs text-slate-400">On-chain TokenURI</div>
                <div className="text-sm text-slate-300 mb-2 break-all">{onchain.tokenURI || '—'}</div>

                <div className="text-xs text-slate-400">IPFS / Metadata</div>
                {metadata ? (
                  <div className="mt-2">
                    {metadata.image ? <img src={metadata.image.startsWith('ipfs://') ? `https://ipfs.io/ipfs/${metadata.image.slice(7)}` : metadata.image} alt="cert" className="w-full rounded mb-2" /> : null}
                    <div className="text-sm text-slate-300">{metadata.name || metadata.description || 'Metadata loaded'}</div>
                  </div>
                ) : (
                  <div className="text-sm text-slate-500">No metadata available</div>
                )}
              </div>
            </div>
          )}

          {!loading && !onchain && !error && <div className="text-sm text-slate-400">No on-chain data found for Token ID {tokenId}.</div>}
        </div>

        <div className="p-4 border-t border-slate-800 text-right">
          <button onClick={onClose} className="px-4 py-2 bg-slate-800 text-sm rounded">Close</button>
        </div>
      </div>
    </div>
  );
};

export default VerifyModal;
