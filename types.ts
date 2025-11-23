export enum ViewState {
  LANDING = 'LANDING',
  DASHBOARD = 'DASHBOARD',
  COURSE_CATALOG = 'COURSE_CATALOG',
  CLASSROOM = 'CLASSROOM',
  PROFILE = 'PROFILE'
}

export interface Message {
  id: string;
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: number;
  isQuiz?: boolean;
  quizData?: Quiz;
  sources?: { title: string; uri: string }[];
}

export interface Module {
  id: string;
  title: string;
  description: string;
  isLocked: boolean;
  isCompleted: boolean;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  color: string;
  icon: string;
  progress: number; // 0-100
  modules: Module[]; // New field
}

export interface NFTCertificate {
  id: string;
  courseName: string;
  dateEarned: string;
  score: number;
  txHash: string;
  imageUrl: string;
  tokenId: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface Quiz {
  topic: string;
  questions: QuizQuestion[];
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface UserState {
  isConnected: boolean;
  walletAddress: string | null;
  certificates: NFTCertificate[];
  courses: Course[];
  xp: number;
}

declare global {
  interface Window {
    ethereum: any;
  }
}