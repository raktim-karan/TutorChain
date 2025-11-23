import { Message, Quiz, Course, Flashcard } from "../types";

const TUTOR_MODEL = "gemini-2.5-flash";

export const chatWithTutor = async (
  history: Message[],
  currentMessage: string,
  courseContext: string,
  image?: string | null // New optional parameter for base64 image
): Promise<{ text: string; sources?: { title: string; uri: string }[] }> => {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        history,
        currentMessage,
        courseContext,
        image // Pass the image to the backend
      })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return {
      text: data.response,
      sources: data.sources
    };

  } catch (error) {
    console.error("Backend Chat Error:", error);
    return { text: "I'm having trouble connecting to the TutorChain server. Please ensure the backend is running." };
  }
};

export const generateQuiz = async (topic: string): Promise<Quiz | null> => {
  try {
    const response = await fetch('/api/quiz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return data.quiz;

  } catch (error) {
    console.error("Backend Quiz Error:", error);
    return null;
  }
};

export const createCourse = async (userTopic: string): Promise<Partial<Course> | null> => {
  try {
    const response = await fetch('/api/create-course', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userTopic })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return data.course;

  } catch (error) {
    console.error("Backend Create Course Error:", error);
    return null;
  }
};

export const generateFlashcards = async (topic: string): Promise<Flashcard[] | null> => {
  try {
    const response = await fetch('/api/flashcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return data.flashcards;

  } catch (error) {
    console.error("Backend Flashcard Error:", error);
    return null;
  }
};

export const synthesizeSpeech = async (text: string): Promise<string | null> => {
  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return data.audioData; // Base64 string

  } catch (error) {
    console.error("Backend TTS Error:", error);
    return null;
  }
};

export const generateCertificateArt = async (courseTitle: string, moduleTitle: string): Promise<string | null> => {
  try {
    const response = await fetch('/api/certificate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseTitle, moduleTitle })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return `data:image/png;base64,${data.imageData}`;

  } catch (error) {
    console.error("Backend Certificate Error:", error);
    return null;
  }
};