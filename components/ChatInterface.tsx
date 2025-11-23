import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User as UserIcon, Sparkles, CheckCircle, XCircle, Loader2, Image as ImageIcon, X, Mic, MicOff, Volume2, StopCircle, Link as LinkIcon, Layers, ArrowRight, ArrowLeft, RotateCcw, Copy, Check, Code as CodeIcon, Eye } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Message, Course, Quiz, Module, Flashcard } from '../types';
import { chatWithTutor, generateQuiz, generateFlashcards, synthesizeSpeech } from '../services/geminiService';

interface ChatInterfaceProps {
  course: Course;
  activeModule?: Module; // New Prop
  onCompleteModule: (score: number) => void;
}

// Separate component for handling Code Blocks with Preview & Copy state
const CodeBlock = ({ language, value }: { language: string, value: string }) => {
  const [mode, setMode] = useState<'code' | 'preview'>('code');
  const [copied, setCopied] = useState(false);

  // Auto-switch to preview for visual languages
  const isPreviewable = language === 'html' || language === 'svg';

  useEffect(() => {
    if (isPreviewable) {
      setMode('preview');
    }
  }, [isPreviewable]);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-xl overflow-hidden border border-slate-700 bg-[#1e293b] my-4 shadow-lg">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-800/50 border-b border-slate-700">
        <div className="flex items-center gap-2">
          {isPreviewable ? (
            <div className="flex bg-slate-900 rounded-lg p-1 border border-slate-700">
              <button
                onClick={() => setMode('preview')}
                className={`flex items-center gap-1 text-[10px] font-bold px-3 py-1 rounded-md transition-all ${
                  mode === 'preview' 
                    ? 'bg-cyan-500/20 text-cyan-400 shadow-sm' 
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <Eye className="w-3 h-3" /> Preview
              </button>
              <button
                onClick={() => setMode('code')}
                className={`flex items-center gap-1 text-[10px] font-bold px-3 py-1 rounded-md transition-all ${
                  mode === 'code' 
                    ? 'bg-cyan-500/20 text-cyan-400 shadow-sm' 
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <CodeIcon className="w-3 h-3" /> Code
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-400 font-mono uppercase bg-slate-800 px-2 py-1 rounded border border-slate-700">
              {language}
            </span>
          )}
        </div>
        <button 
          onClick={handleCopy} 
          className="text-xs flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded border border-slate-700/50"
        >
          {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div className="relative group">
        {mode === 'preview' ? (
          <div className="bg-white p-4 overflow-hidden resize-y min-h-[300px]">
             <iframe
               srcDoc={value}
               title="Preview"
               className="w-full h-full min-h-[300px] border-0"
               sandbox="allow-scripts"
             />
          </div>
        ) : (
          <SyntaxHighlighter
            style={vscDarkPlus}
            language={language}
            PreTag="div"
            className="!bg-[#0f172a] !p-4 !m-0 text-sm overflow-x-auto custom-scrollbar"
            showLineNumbers={true}
            lineNumberStyle={{ minWidth: '2.5em', paddingRight: '1em', color: '#475569', textAlign: 'right' }}
          >
            {value}
          </SyntaxHighlighter>
        )}
      </div>
    </div>
  );
};

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ course, activeModule, onCompleteModule }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null); // Store base64 string
  const [isLoading, setIsLoading] = useState(false);
  
  // Voice States
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const [currentSource, setCurrentSource] = useState<AudioBufferSourceNode | null>(null);
  const speechRecognitionRef = useRef<any>(null);

  // Quiz State
  const [quizState, setQuizState] = useState<{
    active: boolean;
    data: Quiz | null;
    currentQuestion: number;
    answers: number[];
    score: number | null;
  }>({
    active: false,
    data: null,
    currentQuestion: 0,
    answers: [],
    score: null
  });

  // Flashcard State
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Persistence Logic ---

  // 1. Load Messages
  useEffect(() => {
    if (!activeModule) return;

    const persistenceKey = `tutorchain_chat_${course.id}_${activeModule.id}`;
    const savedMessages = localStorage.getItem(persistenceKey);

    if (savedMessages) {
      try {
        setMessages(JSON.parse(savedMessages));
      } catch (e) {
        console.error("Failed to parse chat history", e);
        initDefaultMessage();
      }
    } else {
      initDefaultMessage();
    }
  }, [activeModule?.id, course.id]);

  // 2. Save Messages
  useEffect(() => {
    if (!activeModule || messages.length === 0) return;
    
    const persistenceKey = `tutorchain_chat_${course.id}_${activeModule.id}`;
    localStorage.setItem(persistenceKey, JSON.stringify(messages));
  }, [messages, activeModule?.id, course.id]);

  const initDefaultMessage = () => {
    setMessages([{
      id: Date.now().toString(),
      role: 'model',
      content: `Welcome to **${activeModule?.title || course.title}**.\n\n${activeModule?.description ? `_${activeModule.description}_\n\n` : ''}I'm here to help you master this topic. Where should we start?`,
      timestamp: Date.now()
    }]);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, quizState]);

  // --- Voice Logic ---

  const toggleListening = () => {
    if (isListening) {
      speechRecognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Your browser does not support voice input. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput(prev => prev + (prev ? ' ' : '') + transcript);
    };

    speechRecognitionRef.current = recognition;
    recognition.start();
  };

  // --- Audio Decoding Helper (PCM 16-bit -> Float32) ---
  const decodeAudioData = async (
    base64Data: string,
    ctx: AudioContext,
    sampleRate: number = 24000,
    numChannels: number = 1
  ): Promise<AudioBuffer> => {
    const binaryString = window.atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    const dataInt16 = new Int16Array(bytes.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  };

  const speakMessage = async (text: string) => {
    if (isSpeaking) {
      if (currentSource) {
        currentSource.stop();
        setCurrentSource(null);
      }
      setIsSpeaking(false);
      return;
    }

    setIsSpeaking(true);

    // Strip markdown characters for cleaner speech
    const cleanText = text.replace(/[*#`]/g, '');
    
    try {
      const base64Audio = await synthesizeSpeech(cleanText);
      if (!base64Audio) {
        setIsSpeaking(false);
        return;
      }

      const ctx = audioContext || new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      if (!audioContext) setAudioContext(ctx);

      const audioBuffer = await decodeAudioData(base64Audio, ctx);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      
      source.onended = () => setIsSpeaking(false);
      source.start();
      setCurrentSource(source);

    } catch (e) {
      console.error("Speech playback error:", e);
      setIsSpeaking(false);
    }
  };

  // --- Image Logic ---

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setSelectedImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // --- Flashcard Logic ---

  const handleOpenFlashcards = async () => {
    setShowFlashcards(true);
    if (flashcards.length === 0) {
      setIsGeneratingCards(true);
      const topic = activeModule ? `${course.title}: ${activeModule.title}` : course.title;
      const newCards = await generateFlashcards(topic);
      if (newCards) {
        setFlashcards(newCards);
      }
      setIsGeneratingCards(false);
    }
  };

  const nextCard = () => {
    setIsCardFlipped(false);
    setTimeout(() => {
      setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
    }, 200);
  };

  const prevCard = () => {
    setIsCardFlipped(false);
    setTimeout(() => {
      setCurrentCardIndex((prev) => (prev - 1 + flashcards.length) % flashcards.length);
    }, 200);
  };

  // --- Chat Logic ---

  const handleSend = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;

    // Include placeholder text if sending image only
    const messageContent = input.trim() || (selectedImage ? "[Sent an Image]" : "");

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: messageContent,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    // Keep a local reference to the image being sent, then clear state
    const imageToSend = selectedImage;
    setSelectedImage(null);

    // Context Construction
    const context = activeModule 
      ? `${course.title} - Module: ${activeModule.title} (${activeModule.description})`
      : course.title;

    try {
      // Pass the image to the service
      const { text, sources } = await chatWithTutor(messages, input, context, imageToSend);
      
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        content: text,
        timestamp: Date.now(),
        sources: sources
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const startQuiz = async () => {
    setIsLoading(true);
    // Add a system message to UI
    setMessages(prev => [...prev, {
      id: Date.now().toString(),
      role: 'system',
      content: `Generating assessment for ${activeModule?.title || "this course"}...`,
      timestamp: Date.now()
    }]);

    const topic = activeModule 
      ? `${course.title}: ${activeModule.title} (${activeModule.description})`
      : course.title;

    const quizData = await generateQuiz(topic);
    
    if (quizData) {
      setQuizState({
        active: true,
        data: quizData,
        currentQuestion: 0,
        answers: new Array(quizData.questions.length).fill(-1),
        score: null
      });
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        content: "I've prepared a quiz for you. Good luck!",
        timestamp: Date.now()
      }]);
    } else {
       setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        content: "Sorry, I couldn't generate a quiz right now. Please try again.",
        timestamp: Date.now()
      }]);
    }
    setIsLoading(false);
  };

  const handleQuizAnswer = (optionIndex: number) => {
    if (!quizState.data) return;

    const newAnswers = [...quizState.answers];
    newAnswers[quizState.currentQuestion] = optionIndex;

    setQuizState(prev => ({
      ...prev,
      answers: newAnswers
    }));
  };

  const nextQuestion = () => {
    if (!quizState.data) return;
    if (quizState.currentQuestion < quizState.data.questions.length - 1) {
      setQuizState(prev => ({ ...prev, currentQuestion: prev.currentQuestion + 1 }));
    } else {
      // Submit Quiz
      calculateScore();
    }
  };

  const calculateScore = () => {
    if (!quizState.data) return;
    let correct = 0;
    quizState.data.questions.forEach((q, idx) => {
      if (quizState.answers[idx] === q.correctIndex) correct++;
    });
    const score = Math.round((correct / quizState.data.questions.length) * 100);
    
    setQuizState(prev => ({ ...prev, score }));
    
    if (score >= 70) {
      setTimeout(() => onCompleteModule(score), 1500);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900/50 rounded-2xl border border-slate-800 overflow-hidden relative">
      
      {/* Chat Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-900/80 backdrop-blur flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-100">TutorChain AI</h3>
            <p className="text-xs text-slate-400">
               {activeModule ? `Module: ${activeModule.title}` : `Course: ${course.title}`}
            </p>
          </div>
        </div>
        
        <div className="flex gap-2">
           <button 
            onClick={handleOpenFlashcards}
            disabled={isLoading || quizState.active}
            className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-400 rounded-full text-xs font-medium transition-all disabled:opacity-50"
            title="Study Mode"
           >
            <Layers className="w-4 h-4" />
            Flashcards
           </button>

          {!quizState.active && (
            <button 
              onClick={startQuiz}
              disabled={isLoading}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-full text-sm font-medium transition-all disabled:opacity-50 shadow-lg shadow-purple-900/50"
            >
              <Sparkles className="w-4 h-4" />
              Take Assessment
            </button>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''} ${msg.role === 'system' ? 'justify-center' : ''}`}
          >
            {msg.role === 'system' ? (
              <span className="text-xs text-slate-500 italic bg-slate-800/50 px-3 py-1 rounded-full border border-slate-700">{msg.content}</span>
            ) : (
              <>
                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
                  msg.role === 'user' ? 'bg-slate-700' : 'bg-cyan-900/50'
                }`}>
                  {msg.role === 'user' ? <UserIcon className="w-5 h-5 text-slate-300" /> : <Bot className="w-5 h-5 text-cyan-400" />}
                </div>
                <div className="max-w-[85%] flex flex-col gap-2">
                  <div className={`group relative px-5 py-3 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user' 
                      ? 'bg-slate-700 text-slate-100 rounded-tr-none' 
                      : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-none shadow-sm'
                  }`}>
                    {/* Render Markdown Content */}
                    <div className="prose prose-invert prose-p:my-1 prose-pre:my-2 max-w-none">
                      <ReactMarkdown
                        components={{
                          code({node, className, children, ...props}: any) {
                            const match = /language-(\w+)/.exec(className || '');
                            const codeContent = String(children).replace(/\n$/, '');
                            return match ? (
                              <CodeBlock 
                                language={match[1]} 
                                value={codeContent} 
                              />
                            ) : (
                              <code {...props} className="bg-slate-900/50 text-cyan-300 px-1 py-0.5 rounded text-xs font-mono border border-slate-700/50">
                                {children}
                              </code>
                            )
                          }
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>

                    {/* Text-to-Speech Button for Model messages */}
                    {msg.role === 'model' && (
                      <button 
                        onClick={() => speakMessage(msg.content)}
                        className={`absolute -right-8 top-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-slate-700 rounded-full ${isSpeaking ? 'text-cyan-400 opacity-100 animate-pulse' : 'text-slate-400 hover:text-cyan-400'}`}
                        title="Read Aloud (Neural Voice)"
                      >
                        {isSpeaking ? <StopCircle className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                  
                  {/* Sources / Citations Display */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="ml-2 flex flex-wrap gap-2">
                      {msg.sources.map((source, idx) => (
                        <a 
                          key={idx}
                          href={source.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-[10px] px-2 py-1 bg-slate-800/80 border border-slate-700 hover:border-cyan-500/50 text-slate-400 hover:text-cyan-400 rounded-md transition-colors"
                        >
                          <LinkIcon className="w-3 h-3" />
                          <span className="truncate max-w-[150px]">{source.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ))}

        {/* Quiz UI Overlay / Embedded */}
        {quizState.active && quizState.data && (
          <div className="my-6 mx-auto max-w-2xl bg-slate-800 border border-slate-700 rounded-xl overflow-hidden shadow-2xl shadow-black/50 animate-in zoom-in-95 duration-300">
            {quizState.score === null ? (
              <div className="p-6">
                <div className="flex justify-between items-center mb-6">
                  <h4 className="text-lg font-semibold text-cyan-400">Knowledge Check</h4>
                  <span className="text-xs font-mono text-slate-400">
                    Q{quizState.currentQuestion + 1}/{quizState.data.questions.length}
                  </span>
                </div>
                
                <p className="text-lg text-white mb-6">
                  {quizState.data.questions[quizState.currentQuestion].question}
                </p>

                <div className="space-y-3">
                  {quizState.data.questions[quizState.currentQuestion].options.map((opt, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleQuizAnswer(idx)}
                      className={`w-full text-left p-4 rounded-lg border transition-all ${
                        quizState.answers[quizState.currentQuestion] === idx
                          ? 'border-cyan-500 bg-cyan-500/20 text-cyan-100'
                          : 'border-slate-700 bg-slate-800/50 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    onClick={nextQuestion}
                    disabled={quizState.answers[quizState.currentQuestion] === -1}
                    className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors shadow-lg shadow-cyan-900/50"
                  >
                    {quizState.currentQuestion === quizState.data.questions.length - 1 ? 'Submit' : 'Next'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center">
                {quizState.score >= 70 ? (
                  <div className="flex flex-col items-center animate-in fade-in zoom-in duration-300">
                    <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mb-4 border border-green-500/50">
                      <CheckCircle className="w-8 h-8 text-green-400" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">Module Passed!</h3>
                    <p className="text-slate-400 mb-6">You scored {quizState.score}%. Minting your NFT certificate...</p>
                    <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4 border border-red-500/50">
                      <XCircle className="w-8 h-8 text-red-400" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">Try Again</h3>
                    <p className="text-slate-400 mb-6">You scored {quizState.score}%. You need 70% to mint the certificate.</p>
                    <button
                      onClick={() => setQuizState({ ...quizState, active: false, score: null })}
                      className="px-6 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
                    >
                      Return to Chat
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isLoading && !quizState.active && (
           <div className="flex gap-4">
             <div className="w-8 h-8 rounded-full bg-cyan-900/50 flex-shrink-0 flex items-center justify-center">
                <Bot className="w-5 h-5 text-cyan-400" />
             </div>
             <div className="bg-slate-800 px-5 py-3 rounded-2xl rounded-tl-none flex items-center gap-2 border border-slate-700">
               <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" />
               <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-75" />
               <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-150" />
             </div>
           </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-slate-900 border-t border-slate-800">
        <div className="relative max-w-4xl mx-auto">
          
          {/* Image Preview */}
          {selectedImage && (
            <div className="absolute bottom-full left-0 mb-2 p-2 bg-slate-800 border border-slate-700 rounded-xl flex items-start gap-2 shadow-xl animate-in slide-in-from-bottom-2">
              <img src={selectedImage} alt="Upload preview" className="h-20 w-auto rounded-lg" />
              <button 
                onClick={removeImage}
                className="p-1 bg-slate-700 hover:bg-red-500/20 hover:text-red-400 rounded-full transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex gap-2">
            {/* Image Upload Button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-4 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-cyan-400 border border-slate-700 rounded-xl transition-colors"
              title="Upload Image"
              disabled={quizState.active || isLoading}
            >
              <ImageIcon className="w-5 h-5" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept="image/*"
              onChange={handleImageSelect}
            />

            <div className="relative flex-1">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={
                   isListening ? "Listening..." :
                   selectedImage ? "Ask about this image..." : 
                   "Ask TutorChain anything..."
                }
                disabled={quizState.active || isLoading}
                className={`w-full bg-slate-800 text-white placeholder-slate-500 rounded-xl pl-4 pr-12 py-4 focus:outline-none focus:ring-2 ${isListening ? 'focus:ring-red-500/50 ring-red-500/30' : 'focus:ring-cyan-500/50'} border border-slate-700 disabled:opacity-50 transition-all`}
              />
              
              {/* Send / Mic Button Group */}
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
                {input.trim() || selectedImage ? (
                   <button
                     onClick={handleSend}
                     disabled={isLoading}
                     className="p-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors animate-in fade-in zoom-in"
                   >
                     <Send className="w-4 h-4" />
                   </button>
                ) : (
                   <button
                     onClick={toggleListening}
                     className={`p-2 rounded-lg transition-colors ${
                       isListening 
                       ? 'bg-red-500/20 text-red-500 animate-pulse' 
                       : 'hover:bg-slate-700 text-slate-400 hover:text-slate-200'
                     }`}
                   >
                     {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                   </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Flashcard Overlay */}
      {showFlashcards && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl relative">
            <button 
              onClick={() => setShowFlashcards(false)} 
              className="absolute -top-12 right-0 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-8 h-8" />
            </button>

            {isGeneratingCards ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
                <Loader2 className="w-12 h-12 text-cyan-400 animate-spin mx-auto mb-4" />
                <h3 className="text-xl text-white font-semibold">Generating Study Set...</h3>
                <p className="text-slate-500">Analyzing chat context and course material</p>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                {/* Card Container */}
                <div 
                  className="w-full aspect-[16/9] cursor-pointer perspective-1000"
                  onClick={() => setIsCardFlipped(!isCardFlipped)}
                >
                  <div className={`relative w-full h-full duration-500 preserve-3d transition-all ${isCardFlipped ? 'rotate-y-180' : ''}`}>
                    {/* Front */}
                    <div className="absolute inset-0 backface-hidden bg-slate-800 border-2 border-slate-700 rounded-3xl p-8 flex flex-col items-center justify-center text-center shadow-2xl">
                      <span className="text-xs font-mono text-cyan-400 mb-4 bg-cyan-900/30 px-2 py-1 rounded">FRONT</span>
                      <h3 className="text-2xl md:text-3xl font-bold text-white leading-relaxed">
                        {flashcards[currentCardIndex]?.front}
                      </h3>
                      <p className="absolute bottom-6 text-xs text-slate-500">Click to flip</p>
                    </div>
                    
                    {/* Back */}
                    <div className="absolute inset-0 backface-hidden rotate-y-180 bg-gradient-to-br from-cyan-900 to-slate-900 border-2 border-cyan-500/50 rounded-3xl p-8 flex flex-col items-center justify-center text-center shadow-2xl">
                      <span className="text-xs font-mono text-cyan-300 mb-4 bg-black/30 px-2 py-1 rounded">BACK</span>
                      <p className="text-lg md:text-xl text-slate-100 leading-relaxed">
                        {flashcards[currentCardIndex]?.back}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-6 mt-8">
                  <button 
                    onClick={(e) => { e.stopPropagation(); prevCard(); }}
                    className="p-3 rounded-full bg-slate-800 hover:bg-slate-700 text-white transition-colors border border-slate-700"
                  >
                    <ArrowLeft className="w-6 h-6" />
                  </button>
                  <span className="text-slate-400 font-mono">
                    {currentCardIndex + 1} / {flashcards.length}
                  </span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); nextCard(); }}
                    className="p-3 rounded-full bg-slate-800 hover:bg-slate-700 text-white transition-colors border border-slate-700"
                  >
                    <ArrowRight className="w-6 h-6" />
                  </button>
                </div>
                
                <button 
                   onClick={() => {
                     setIsGeneratingCards(true);
                     const topic = activeModule ? `${course.title}: ${activeModule.title}` : course.title;
                     generateFlashcards(topic).then(cards => {
                       if (cards) {
                         setFlashcards(cards);
                         setCurrentCardIndex(0);
                         setIsCardFlipped(false);
                       }
                       setIsGeneratingCards(false);
                     });
                   }}
                   className="mt-8 flex items-center gap-2 text-sm text-slate-500 hover:text-cyan-400 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" /> Regenerate Deck
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};