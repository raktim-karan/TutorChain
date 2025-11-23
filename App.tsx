import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatInterface } from './components/ChatInterface';
import { ViewState, UserState, Course, NFTCertificate, Module } from './types';
import { Play, Award, Clock, Zap, Wallet, CheckCircle2, Share2, ExternalLink, TrendingUp, ShieldCheck, Plus, Loader2, X, Lock, BookOpen } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { BrowserProvider, Contract, id } from 'ethers';
import { addArbitrumSepolia } from './walletUtils';
import { createCourse, generateCertificateArt } from './services/geminiService';
import VerifyModal from './components/VerifyModal';

// --- Configuration ---
// AFTER you deploy your Stylus contract, paste the address here.
const STYLUS_CONTRACT_ADDRESS = "0xYourContractAddressHere"; 
// Certificate contract address for on-chain verification (set via Vite env or replace below)
const CERT_CONTRACT_ADDRESS = (import.meta as any).env?.VITE_CERT_CONTRACT_ADDRESS || "0xYourCertContractAddressHere";

const STYLUS_ABI = [
  "function record_completion(uint256 course_id_hash, uint8 score) external",
  "function get_student_score(address student, uint256 course_id_hash) external view returns (uint8)",
  "function total_certifications() external view returns (uint256)"
];

// Mock Data for Initial State
const INITIAL_COURSES: Course[] = [
  {
    id: 'c1',
    title: 'Introduction to DeFi',
    description: 'Understand the basics of Decentralized Finance, liquidity pools, and AMMs.',
    category: 'Blockchain',
    difficulty: 'Beginner',
    color: 'from-pink-500 to-rose-500',
    icon: 'landmark',
    progress: 0,
    modules: [
      { id: 'm1', title: 'What is DeFi?', description: 'Core concepts vs Traditional Finance', isLocked: false, isCompleted: false },
      { id: 'm2', title: 'Liquidity Pools', description: 'How AMMs work mathematically', isLocked: true, isCompleted: false },
      { id: 'm3', title: 'Yield Farming', description: 'Strategies for earning passive income', isLocked: true, isCompleted: false }
    ]
  },
  {
    id: 'c2',
    title: 'React & Tailwind Mastery',
    description: 'Build modern, responsive web applications with the latest frontend stack.',
    category: 'Development',
    difficulty: 'Intermediate',
    color: 'from-cyan-400 to-blue-500',
    icon: 'code',
    progress: 0,
    modules: [
      { id: 'm1', title: 'Components & Props', description: 'Building reusable UI blocks', isLocked: false, isCompleted: false },
      { id: 'm2', title: 'Hooks Deep Dive', description: 'useMemo, useCallback, and custom hooks', isLocked: true, isCompleted: false },
      { id: 'm3', title: 'Tailwind Patterns', description: 'Utility-first CSS architecture', isLocked: true, isCompleted: false }
    ]
  },
  {
    id: 'c3',
    title: 'Smart Contract Security',
    description: 'Learn to audit Solidity contracts and prevent re-entrancy attacks.',
    category: 'Security',
    difficulty: 'Advanced',
    color: 'from-emerald-400 to-green-600',
    icon: 'shield',
    progress: 0,
    modules: [
      { id: 'm1', title: 'Solidity Vulnerabilities', description: 'Re-entrancy, Overflow, and Access Control', isLocked: false, isCompleted: false },
      { id: 'm2', title: 'Auditing Tools', description: 'Using Slither and MythX', isLocked: true, isCompleted: false },
      { id: 'm3', title: 'Secure Design Patterns', description: 'Checks-Effects-Interactions', isLocked: true, isCompleted: false }
    ]
  }
];

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>(ViewState.LANDING);
  const [user, setUser] = useState<UserState>({
    isConnected: false,
    walletAddress: null,
    certificates: [],
    courses: INITIAL_COURSES,
    xp: 0
  });
  
  const [activeCourse, setActiveCourse] = useState<Course | null>(null);
  const [activeModule, setActiveModule] = useState<Module | null>(null);
  
  const [showConfetti, setShowConfetti] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  // Course Creation State
  const [isCreatingCourse, setIsCreatingCourse] = useState(false);
  const [newCourseTopic, setNewCourseTopic] = useState('');
  const [isGeneratingCourse, setIsGeneratingCourse] = useState(false);
  
  // Minting State
  const [isMintingCert, setIsMintingCert] = useState(false);
  // Verify modal state
  const [showVerify, setShowVerify] = useState(false);
  const [verifyCert, setVerifyCert] = useState<any | null>(null);

  // Load state from Local Storage when wallet connects
  useEffect(() => {
    if (user.isConnected && user.walletAddress) {
      const savedData = localStorage.getItem(`tutorchain_${user.walletAddress}`);
      if (savedData) {
        try {
          const parsed = JSON.parse(savedData);
          setUser(prev => ({
            ...prev,
            certificates: parsed.certificates || [],
            courses: parsed.courses && parsed.courses.length > 0 ? parsed.courses : INITIAL_COURSES,
            xp: parsed.xp || 0
          }));
        } catch (e) {
          console.error("Failed to load save data", e);
        }
      }
    }
  }, [user.isConnected, user.walletAddress]);

  // Save state to Local Storage whenever important data changes
  useEffect(() => {
    if (user.isConnected && user.walletAddress) {
      const dataToSave = {
        certificates: user.certificates,
        courses: user.courses,
        xp: user.xp
      };
      localStorage.setItem(`tutorchain_${user.walletAddress}`, JSON.stringify(dataToSave));
    }
  }, [user.certificates, user.courses, user.xp, user.isConnected, user.walletAddress]);

  const connectWallet = async () => {
    if (typeof window.ethereum === 'undefined') {
      alert("Please install MetaMask to use TutorChain!");
      return;
    }

    setIsConnecting(true);
    try {
      const provider = new BrowserProvider(window.ethereum);
      // Request accounts
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      // Check network (Arbitrum Sepolia is Chain ID 421613)
      const network = await provider.getNetwork();
      if (Number(network.chainId) !== 421613) {
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: '0x66EED' }], // 421613 in hex
          });
        } catch (switchError: any) {
          // This error code indicates that the chain has not been added to MetaMask.
          if (switchError && (switchError.code === 4902 || switchError.code === -32603)) {
            // Try to add the network programmatically. If your dApp has a safe RPC URL,
            // pass it via an env-based replacement or let users add manually.
            const added = await addArbitrumSepolia();
            if (added) {
              // Retry switching after adding
              try {
                await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x66EED' }] });
              } catch (err) {
                console.warn('Switch after add failed', err);
                alert('Failed to switch to Arbitrum Sepolia automatically. Please switch networks in MetaMask.');
              }
            } else {
              alert('Please add Arbitrum Sepolia Testnet to MetaMask (manual instructions in the app).');
            }
          }
        }
      }

      setUser(prev => ({
        ...prev,
        isConnected: true,
        walletAddress: address
      }));
      setView(ViewState.DASHBOARD);
    } catch (error) {
      console.error("Connection Error:", error);
      alert("Failed to connect wallet.");
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnectWallet = () => {
    setUser(prev => ({ ...prev, isConnected: false, walletAddress: null }));
    setView(ViewState.LANDING);
    setActiveCourse(null);
    setActiveModule(null);
  };

  const handleStartCourse = (course: Course) => {
    setActiveCourse(course);
    // Auto-select first unlocked module not completed, or just the first one
    const firstModule = course.modules[0];
    setActiveModule(firstModule);
    setView(ViewState.CLASSROOM);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTopic.trim()) return;

    setIsGeneratingCourse(true);
    try {
      const courseData = await createCourse(newCourseTopic);
      if (courseData) {
        // Transform raw modules into app modules (adding lock states)
        const generatedModules: Module[] = (courseData.modules as any[]).map((m: any, idx: number) => ({
          id: `m-${Date.now()}-${idx}`,
          title: m.title,
          description: m.description,
          isLocked: idx !== 0, // Lock everything except the first one
          isCompleted: false
        }));

        const newCourse: Course = {
          id: `c-${Date.now()}`,
          title: courseData.title || newCourseTopic,
          description: courseData.description || "Custom AI generated course",
          category: courseData.category || "General",
          difficulty: (courseData.difficulty as any) || "Beginner",
          color: courseData.color || "from-slate-500 to-slate-700",
          icon: 'book',
          progress: 0,
          modules: generatedModules
        };

        setUser(prev => ({
          ...prev,
          courses: [newCourse, ...prev.courses]
        }));
        setNewCourseTopic('');
        setIsCreatingCourse(false);
      }
    } catch (error) {
      console.error("Failed to create course", error);
      alert("Could not generate course. Try again.");
    } finally {
      setIsGeneratingCourse(false);
    }
  };

  const handleModuleComplete = async (score: number) => {
    if (!activeCourse || !activeModule) return;
    
    // 1. Find current module index
    const currentIdx = activeCourse.modules.findIndex(m => m.id === activeModule.id);
    const nextIdx = currentIdx + 1;
    const hasNextModule = nextIdx < activeCourse.modules.length;

    // 2. Generate AI Certificate Image
    setIsMintingCert(true);
    let certImageUrl = `https://picsum.photos/seed/${activeModule.id}/400/300`; // Fallback
    
    try {
       const generatedArt = await generateCertificateArt(activeCourse.title, activeModule.title);
       if (generatedArt) {
         certImageUrl = generatedArt;
       }
    } catch (e) {
       console.error("Art generation failed, using fallback");
    }

    // 3. STYLUS INTERACTION: Record on Blockchain
    let txHash = '0xPending...';
    if (user.isConnected && STYLUS_CONTRACT_ADDRESS !== "0xYourContractAddressHere") {
      try {
        const provider = new BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const contract = new Contract(STYLUS_CONTRACT_ADDRESS, STYLUS_ABI, signer);
        
        // Create a unique hash for the course + module
        const courseIdHash = id(`${activeCourse.id}-${activeModule.id}`);
        
        console.log("Sending transaction to Stylus...", courseIdHash, score);
        const tx = await contract.record_completion(courseIdHash, score);
        txHash = tx.hash;
        await tx.wait();
        console.log("Transaction confirmed!", txHash);
      } catch (err) {
        console.error("Stylus Transaction Failed:", err);
        // We don't block the UI flow on testnet failure, but we log it.
        alert("Note: Blockchain transaction failed (Check console). Proceeding locally.");
      }
    }

    // 3. Mint certificate via backend (pins to IPFS + mints on TutorCertificate)
    let mintedTokenId: string | null = null;
    let mintedTxHash: string | null = null;
    try {
      if (user.walletAddress) {
        const resp = await fetch('http://localhost:3001/api/mint-with-metadata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: user.walletAddress,
            courseName: `${activeCourse.title}: ${activeModule.title}`,
            score,
            imageUrl: certImageUrl
          })
        });
        const data = await resp.json();
        if (resp.ok) {
          mintedTokenId = data.tokenId || null;
          mintedTxHash = data.txHash || null;
        } else {
          console.warn('Minting failed:', data);
        }
      }
    } catch (e) {
      console.error('Backend mint failed', e);
    }

    const newCert: NFTCertificate = {
        id: Date.now().toString(),
        courseName: `${activeCourse.title}: ${activeModule.title}`,
        dateEarned: new Date().toLocaleDateString(),
        score: score,
        txHash: mintedTxHash || txHash,
        imageUrl: certImageUrl,
        tokenId: mintedTokenId || Math.floor(Math.random() * 10000).toString()
    };
    
    setIsMintingCert(false);

    // 4. Update User State (Unlock next module)
    setUser(prev => {
        const updatedCourses = prev.courses.map(c => {
            if (c.id === activeCourse.id) {
                const updatedModules = [...c.modules];
                // Mark current complete
                updatedModules[currentIdx] = { ...updatedModules[currentIdx], isCompleted: true };
                // Unlock next
                if (hasNextModule) {
                    updatedModules[nextIdx] = { ...updatedModules[nextIdx], isLocked: false };
                }
                // Calc progress
                const completedCount = updatedModules.filter(m => m.isCompleted).length;
                const progress = Math.round((completedCount / updatedModules.length) * 100);
                
                return { ...c, modules: updatedModules, progress };
            }
            return c;
        });

        return {
            ...prev,
            certificates: [newCert, ...prev.certificates],
            xp: prev.xp + 50,
            courses: updatedCourses
        };
    });
    
    // Update local activeCourse state to reflect changes immediately in UI
    setActiveCourse(prev => {
         if(!prev) return null;
         const updatedModules = [...prev.modules];
         updatedModules[currentIdx] = { ...updatedModules[currentIdx], isCompleted: true };
         if (hasNextModule) {
             updatedModules[nextIdx] = { ...updatedModules[nextIdx], isLocked: false };
         }
         return { ...prev, modules: updatedModules };
    });

    // 5. UI Feedback
    setShowConfetti(true);
    setTimeout(() => {
      setShowConfetti(false);
      if (hasNextModule) {
         // Optional: auto-switch to next
      } else {
         setView(ViewState.PROFILE);
         setActiveCourse(null);
         setActiveModule(null);
      }
    }, 3000);
  };

  // -- Views --

  const LandingView = () => (
    <div className="min-h-screen bg-[#0b1120] text-white flex flex-col items-center justify-center relative overflow-hidden">
      <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20"></div>
      <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-cyan-500/10 via-transparent to-transparent pointer-events-none"></div>
      
      <div className="z-10 text-center max-w-3xl px-6">
        <div className="mb-6 inline-block p-3 rounded-2xl bg-slate-800/50 border border-slate-700 backdrop-blur-sm">
          <ShieldCheck className="w-12 h-12 text-cyan-400 mx-auto" />
        </div>
        <h1 className="text-6xl font-bold tracking-tight mb-6 bg-gradient-to-r from-white via-cyan-200 to-cyan-400 bg-clip-text text-transparent">
          Learn with AI. <br/> Verify on Chain.
        </h1>
        <p className="text-xl text-slate-400 mb-10 leading-relaxed">
          TutorChain combines an adaptive Gemini AI tutor with Blockchain certification. 
          Master any subject and own your credentials forever.
        </p>
        
        <button 
          onClick={connectWallet}
          disabled={isConnecting}
          className="group relative px-8 py-4 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-70 text-slate-900 font-bold rounded-full transition-all hover:scale-105 hover:shadow-[0_0_40px_-10px_rgba(34,211,238,0.5)]"
        >
          <span className="flex items-center gap-3">
            <Wallet className="w-5 h-5" />
            {isConnecting ? "Connecting..." : "Connect Wallet to Start"}
          </span>
        </button>

        <div className="mt-16 grid grid-cols-3 gap-8 text-left">
          {[
            { title: 'AI Personalization', desc: 'Adaptive quizzes tailored to your pace.' },
            { title: 'Stylus Smart Contracts', desc: 'Powered by Rust on Arbitrum Sepolia.' },
            { title: 'Web3 Native', desc: 'Login with MetaMask. Own your data.' }
          ].map((feat, i) => (
             <div key={i} className="p-4 rounded-xl bg-slate-900/50 border border-slate-800">
               <h3 className="font-semibold text-cyan-100 mb-1">{feat.title}</h3>
               <p className="text-sm text-slate-500">{feat.desc}</p>
             </div>
          ))}
        </div>
      </div>
    </div>
  );

  const DashboardView = () => (
    <div className="p-8 max-w-7xl mx-auto animate-in fade-in duration-500">
      <header className="mb-8 flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2">Welcome back, Student</h2>
          <p className="text-slate-400 font-mono text-sm">
            {user.walletAddress ? `${user.walletAddress.substring(0, 6)}...${user.walletAddress.substring(user.walletAddress.length - 4)}` : 'Guest'}
          </p>
        </div>
        <div className="flex gap-4">
            <div className="bg-slate-800 px-4 py-2 rounded-lg border border-slate-700 flex items-center gap-2">
                <Zap className="w-4 h-4 text-yellow-400" />
                <span className="text-white font-mono">{user.xp} XP</span>
            </div>
            <div className="bg-slate-800 px-4 py-2 rounded-lg border border-slate-700 flex items-center gap-2">
                <Award className="w-4 h-4 text-purple-400" />
                <span className="text-white font-mono">{user.certificates.length} Certs</span>
            </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Activity Chart */}
        <div className="lg:col-span-2 bg-slate-800/50 border border-slate-800 p-6 rounded-2xl">
          <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-cyan-400" />
            Learning Activity
          </h3>
          <div className="h-64 w-full">
             <ResponsiveContainer width="100%" height="100%">
               <BarChart data={[
                 {name: 'Mon', xp: 40}, {name: 'Tue', xp: 70}, {name: 'Wed', xp: 20},
                 {name: 'Thu', xp: 90}, {name: 'Fri', xp: 50}, {name: 'Sat', xp: 80}, {name: 'Sun', xp: 30}
               ]}>
                 <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                 <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                 <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                 <Tooltip 
                    contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }}
                    cursor={{fill: '#334155', opacity: 0.4}} 
                 />
                 <Bar dataKey="xp" fill="#22d3ee" radius={[4, 4, 0, 0]} />
               </BarChart>
             </ResponsiveContainer>
          </div>
        </div>

        {/* Continue Learning */}
        <div className="bg-gradient-to-b from-slate-800 to-slate-900 border border-slate-800 p-6 rounded-2xl">
            <h3 className="text-lg font-semibold text-white mb-4">Continue Learning</h3>
            <div className="space-y-4">
                {user.courses.filter(c => c.progress > 0 && c.progress < 100).map(course => (
                    <div key={course.id} className="p-4 bg-slate-800 rounded-xl border border-slate-700 hover:border-cyan-500/50 transition-colors group cursor-pointer" onClick={() => handleStartCourse(course)}>
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-sm font-medium text-cyan-300">{course.category}</span>
                            <Play className="w-4 h-4 text-slate-500 group-hover:text-cyan-400" />
                        </div>
                        <h4 className="font-bold text-white mb-3">{course.title}</h4>
                        <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
                          <progress value={course.progress} max={100} className="w-full h-1.5 appearance-none" />
                        </div>
                    </div>
                ))}
                {user.courses.every(c => c.progress === 0 || c.progress === 100) && (
                    <div className="text-center py-8 text-slate-500">
                        <p>No active courses.</p>
                        <button onClick={() => setView(ViewState.COURSE_CATALOG)} className="text-cyan-400 text-sm mt-2 hover:underline">Browse Catalog</button>
                    </div>
                )}
            </div>
        </div>
      </div>
    </div>
  );

  const CatalogView = () => (
    <div className="p-8 max-w-7xl mx-auto animate-in slide-in-from-right-4 duration-500 relative">
      <h2 className="text-3xl font-bold text-white mb-2">Course Catalog</h2>
      <p className="text-slate-400 mb-8">Select a track or let AI generate a new one for you.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Create Course Card */}
        <div 
          onClick={() => setIsCreatingCourse(true)}
          className="group bg-slate-900/50 border-2 border-dashed border-slate-700 hover:border-cyan-500 hover:bg-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all"
        >
          <div className="w-16 h-16 rounded-full bg-slate-800 group-hover:bg-cyan-500/20 flex items-center justify-center mb-4 transition-colors">
            <Plus className="w-8 h-8 text-slate-500 group-hover:text-cyan-400" />
          </div>
          <h3 className="text-lg font-bold text-slate-300 group-hover:text-white">Create Custom Course</h3>
          <p className="text-sm text-slate-500 text-center mt-2">Enter any topic and our AI will generate a curriculum.</p>
        </div>

        {user.courses.map((course) => (
          <div key={course.id} className="group bg-slate-800 rounded-2xl overflow-hidden border border-slate-700 hover:border-cyan-500/50 transition-all hover:-translate-y-1">
            <div className={`h-2 bg-gradient-to-r ${course.color}`}></div>
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <span className={`px-3 py-1 rounded-full text-xs font-medium bg-slate-700 text-slate-300`}>
                  {course.difficulty}
                </span>
                {course.progress === 100 && <CheckCircle2 className="w-5 h-5 text-green-400" />}
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{course.title}</h3>
              <p className="text-slate-400 text-sm mb-6 leading-relaxed line-clamp-2">
                {course.description}
              </p>
              <button 
                onClick={() => handleStartCourse(course)}
                className="w-full py-3 bg-slate-700 hover:bg-cyan-600 hover:text-white text-slate-200 rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                {course.progress === 0 ? 'Start Course' : course.progress === 100 ? 'Review' : 'Continue'}
                <Play className="w-4 h-4 fill-current" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create Course Modal */}
      {isCreatingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
           <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 w-full max-w-md relative animate-in zoom-in-95 duration-200">
              <button 
                title="Close dialog"
                onClick={() => setIsCreatingCourse(false)}
                className="absolute top-4 right-4 text-slate-500 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
              
              <h3 className="text-xl font-bold text-white mb-4">Create New Course</h3>
              <p className="text-slate-400 text-sm mb-6">What do you want to learn today? Be specific!</p>
              
              <form onSubmit={handleCreateCourse}>
                <input 
                  type="text"
                  autoFocus
                  value={newCourseTopic}
                  onChange={(e) => setNewCourseTopic(e.target.value)}
                  placeholder="e.g., 'Advanced Pottery' or 'Quantum Computing'"
                  className="w-full bg-slate-900 border border-slate-600 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 mb-6"
                />
                <button 
                  type="submit"
                  disabled={isGeneratingCourse || !newCourseTopic.trim()}
                  className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isGeneratingCourse ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Generating Curriculum...
                    </>
                  ) : (
                    "Generate Course"
                  )}
                </button>
              </form>
           </div>
        </div>
      )}
    </div>
  );

  const ProfileView = () => (
    <div className="p-8 max-w-7xl mx-auto animate-in fade-in zoom-in-95 duration-500">
      <h2 className="text-3xl font-bold text-white mb-8">Your Credentials</h2>
      
      {user.certificates.length === 0 ? (
        <div className="text-center py-20 border-2 border-dashed border-slate-800 rounded-3xl">
          <Award className="w-16 h-16 text-slate-700 mx-auto mb-4" />
          <h3 className="text-xl text-slate-400 mb-2">No Certificates Yet</h3>
          <p className="text-slate-600 mb-6">Complete a module to mint your first NFT.</p>
          <button onClick={() => setView(ViewState.COURSE_CATALOG)} className="px-6 py-2 bg-cyan-600 text-white rounded-lg">Start Learning</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {user.certificates.map((cert) => (
            <div key={cert.id} className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden relative group">
              {/* Holographic Effect Overlay */}
              <div className="absolute inset-0 bg-gradient-to-tr from-cyan-500/10 to-purple-500/10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"></div>
              
              <div className="aspect-[4/3] relative overflow-hidden">
                 <img src={cert.imageUrl} alt="Certificate" className="w-full h-full object-cover filter grayscale group-hover:grayscale-0 transition-all duration-500" />
                 <div className="absolute bottom-0 left-0 w-full p-4 bg-gradient-to-t from-slate-900 to-transparent">
                    <span className="text-xs font-mono text-cyan-400 bg-cyan-900/80 px-2 py-1 rounded">Token ID #{cert.tokenId}</span>
                 </div>
              </div>

              <div className="p-6 relative z-20 bg-slate-900">
                <h3 className="text-lg font-bold text-white mb-1">{cert.courseName}</h3>
                <div className="flex justify-between items-center text-sm text-slate-500 mb-4">
                  <span>{cert.dateEarned}</span>
                  <span className="text-green-400 font-mono">Score: {cert.score}%</span>
                </div>
                
                 <div className="pt-4 border-t border-slate-800 flex gap-2">
                   <button title="Share certificate" className="flex-1 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg flex items-center justify-center gap-2 transition-colors">
                     <Share2 className="w-3 h-3" /> Share
                   </button>
                   {
                    // Fallback to the explorer homepage if we don't have a txHash
                   }
                   <button title="Verify certificate" onClick={() => { setShowVerify(true); setVerifyCert(cert); }} className="flex-1 py-2 text-xs font-medium text-cyan-400 bg-cyan-900/20 hover:bg-cyan-900/40 rounded-lg flex items-center justify-center gap-2 transition-colors border border-cyan-900/50">
                     <ExternalLink className="w-3 h-3" /> Verify
                   </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const ClassroomView = () => (
    <div className="h-screen flex overflow-hidden animate-in fade-in duration-300">
       {/* Syllabus Sidebar */}
       <div className="w-80 bg-slate-900 border-r border-slate-800 flex flex-col">
          <div className="p-6 border-b border-slate-800">
             <button onClick={() => setView(ViewState.COURSE_CATALOG)} className="text-slate-400 hover:text-white text-sm mb-4 flex items-center gap-1">
                ← Back to Catalog
             </button>
             <h2 className="text-xl font-bold text-white leading-tight">{activeCourse?.title}</h2>
             <div className="mt-2 w-full bg-slate-800 h-1 rounded-full overflow-hidden">
               <progress value={activeCourse?.progress || 0} max={100} className="w-full h-1 appearance-none" />
             </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
             {activeCourse?.modules.map((mod, idx) => (
                <button 
                  key={mod.id}
                  onClick={() => !mod.isLocked && setActiveModule(mod)}
                  disabled={mod.isLocked}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${
                    activeModule?.id === mod.id 
                       ? 'bg-cyan-900/20 border-cyan-500/50' 
                       : mod.isLocked 
                          ? 'bg-slate-900 border-slate-800 opacity-50 cursor-not-allowed'
                          : 'bg-slate-800 border-slate-700 hover:border-slate-600'
                  }`}
                >
                   <div className={`mt-1 w-6 h-6 rounded-full flex items-center justify-center text-xs border ${
                       mod.isCompleted 
                         ? 'bg-green-500/20 border-green-500 text-green-400'
                         : mod.isLocked
                             ? 'border-slate-600 text-slate-600'
                             : 'border-cyan-500 text-cyan-400'
                   }`}>
                       {mod.isCompleted ? <CheckCircle2 className="w-3 h-3" /> : mod.isLocked ? <Lock className="w-3 h-3" /> : idx + 1}
                   </div>
                   <div>
                      <div className={`text-sm font-semibold ${activeModule?.id === mod.id ? 'text-cyan-400' : 'text-slate-200'}`}>
                          {mod.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 line-clamp-2">{mod.description}</div>
                   </div>
                </button>
             ))}
          </div>
       </div>

       {/* Main Chat Area */}
       <div className="flex-1 flex flex-col bg-[#0f172a] relative">
          {activeCourse && activeModule ? (
             <div className="absolute inset-0 p-6">
               <ChatInterface 
                  course={activeCourse} 
                  activeModule={activeModule}
                  onCompleteModule={handleModuleComplete} 
               />
             </div>
          ) : (
             <div className="flex items-center justify-center h-full text-slate-500">
                Select a module to begin.
             </div>
          )}
       </div>
    </div>
  );

  if (!user.isConnected) {
    return <LandingView />;
  }

  return (
    <div className="flex min-h-screen bg-[#0f172a] text-slate-100 font-sans selection:bg-cyan-500/30">
      <Sidebar 
        currentView={view} 
        changeView={(v) => {
          setView(v);
          if(v !== ViewState.CLASSROOM) {
            setActiveCourse(null);
            setActiveModule(null);
          }
        }} 
        disconnect={disconnectWallet} 
      />

      <main className="flex-1 ml-64 h-screen relative">
         {/* Confetti Overlay */}
         {showConfetti && (
             <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                 <div className="text-center animate-bounce">
                    <h1 className="text-6xl mb-4">🎓</h1>
                    <h2 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 to-orange-500">
                        Module Completed!
                    </h2>
                 </div>
             </div>
         )}

         {/* Minting Overlay */}
         {isMintingCert && (
             <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                 <div className="text-center bg-slate-900 p-8 rounded-3xl border border-cyan-500/30 shadow-2xl shadow-cyan-500/20">
                    <Loader2 className="w-12 h-12 text-cyan-400 animate-spin mx-auto mb-6" />
                    <h2 className="text-2xl font-bold text-white mb-2">Minting AI Certificate...</h2>
                    <p className="text-slate-400">Recording on Arbitrum Stylus</p>
                 </div>
             </div>
         )}

        {view === ViewState.DASHBOARD && <DashboardView />}
        {view === ViewState.COURSE_CATALOG && <CatalogView />}
        {view === ViewState.PROFILE && <ProfileView />}
        {view === ViewState.CLASSROOM && <ClassroomView />}
        <VerifyModal 
          open={showVerify} 
          onClose={() => setShowVerify(false)} 
          tokenId={verifyCert?.tokenId}
          txHash={verifyCert?.txHash}
          contractAddress={CERT_CONTRACT_ADDRESS}
        />
      </main>
    </div>
  );
};

export default App;