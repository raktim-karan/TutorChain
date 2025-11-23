import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from "@google/genai";
import { ethers } from 'ethers';
import fetch from 'node-fetch';
import { NFTStorage, File as NFTFile } from 'nft.storage';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import fs from 'fs';

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// We check two locations: the project root (../.env) and the server folder (.env)
const rootEnvPath = resolve(__dirname, '../.env');
const serverEnvPath = resolve(__dirname, '.env');

let loadedPath = "";

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
  loadedPath = rootEnvPath;
} else if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
  loadedPath = serverEnvPath;
}

const app = express();
const port = 3001;

app.use(cors());
// Fix for TypeScript error regarding express.json() types. 
// Increased limit to 50mb to support image uploads.
app.use(express.json({ limit: '50mb' }) as any);

console.log("---------------------------------------------------");
console.log("TutorChain Backend Initialization");
if (loadedPath) {
  console.log(`✅ Loaded .env file from: ${loadedPath}`);
} else {
  console.log("❌ Could not find a .env file!");
  console.log("   PLEASE CHECK: Did you name it '.env' or '.evn'?");
  console.log(`   Checked: ${rootEnvPath}`);
  console.log(`   Checked: ${serverEnvPath}`);
}

// Initialize Gemini
let apiKey = process.env.API_KEY;
if (!apiKey) {
  console.error("❌ FATAL ERROR: API_KEY is missing in process.env");
  console.error("   Please ensure your .env file contains: API_KEY=AIzaSy...");
} else {
  // Remove any accidental whitespace
  apiKey = apiKey.trim();
  console.log("✅ API Key detected.");
}
console.log("---------------------------------------------------");

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const TUTOR_MODEL = "gemini-2.5-flash";
const TTS_MODEL = "gemini-2.5-flash-preview-tts";
const IMAGE_MODEL = "gemini-2.5-flash-image";

const SYSTEM_INSTRUCTION = `
You are TutorChain, an advanced AI tutor specialized in Web3, Blockchain, Mathematics, and Computer Science.
Your goal is to help students understand complex topics through Socratic questioning and clear analogies.
Be encouraging, concise, and friendly.
If the user provides an image, analyze it specifically in the context of their learning journey (e.g., finding bugs in code screenshots, solving math equations).
If the user asks to "start a quiz" or "test me", simply acknowledge it. The system will handle the structured data generation separately.
`;

// --- Routes ---

// 1. Chat Endpoint
app.post('/api/chat', async (req, res) => {
  if (!ai) {
    res.status(500).json({ error: "Server missing API Key" });
    return;
  }

  try {
    const { history, currentMessage, courseContext, image } = req.body;

    // Reconstruct the prompt from history
    const contents = history
      .filter((msg: any) => msg.role !== 'system' && !msg.isQuiz)
      .map((msg: any) => ({
        role: msg.role,
        parts: [{ text: msg.content }],
      }));

    // Construct the user's current turn
    const userParts: any[] = [];
    
    // If there is an image, add it to the parts
    if (image) {
      // image format expected: "data:image/png;base64,..."
      // We need to strip the prefix to get just the base64 data
      const base64Data = image.split(',')[1]; 
      const mimeType = image.substring(image.indexOf(':') + 1, image.indexOf(';'));

      userParts.push({
        inlineData: {
          mimeType: mimeType,
          data: base64Data
        }
      });
    }

    // Add the text context
    userParts.push({ 
      text: `Context: We are studying ${courseContext}. ${currentMessage}` 
    });

    contents.push({
      role: 'user',
      parts: userParts,
    });

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
        tools: [{ googleSearch: {} }], // Enable Google Search Grounding
      },
    });

    // Extract Grounding Metadata (Sources)
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = chunks
      .map((c: any) => c.web ? { title: c.web.title, uri: c.web.uri } : null)
      .filter((s: any) => s);

    res.json({ 
      response: response.text,
      sources: sources 
    });

  } catch (error) {
    console.error("Server Chat Error:", error);
    res.status(500).json({ error: "Failed to generate response" });
  }
});

// 2. Quiz Endpoint
app.post('/api/quiz', async (req, res) => {
  if (!ai) {
    res.status(500).json({ error: "Server missing API Key" });
    return;
  }
  
  try {
    const { topic } = req.body;

    const schema = {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              correctIndex: { type: Type.INTEGER, description: "Index of the correct option (0-3)" }
            },
            required: ["question", "options", "correctIndex"]
          }
        }
      },
      required: ["topic", "questions"]
    };

    const prompt = `Generate a challenging 3-question multiple choice quiz about ${topic}. Ensure the questions test conceptual understanding.`;

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.5,
      },
    });

    let quizData = null;
    if (response.text) {
      quizData = JSON.parse(response.text);
    }

    res.json({ quiz: quizData });

  } catch (error) {
    console.error("Server Quiz Error:", error);
    res.status(500).json({ error: "Failed to generate quiz" });
  }
});

// 3. Create Course Endpoint
app.post('/api/create-course', async (req, res) => {
  if (!ai) {
    res.status(500).json({ error: "Server missing API Key" });
    return;
  }
  
  try {
    const { userTopic } = req.body;

    const schema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "A catchy title for the course" },
        description: { type: Type.STRING, description: "A 2-sentence description of what the student will learn" },
        category: { type: Type.STRING, description: "A one-word category e.g. Science, Arts, Coding" },
        difficulty: { type: Type.STRING, enum: ["Beginner", "Intermediate", "Advanced"] },
        color: { type: Type.STRING, description: "A Tailwind CSS gradient string, e.g. 'from-purple-500 to-blue-500'" },
        icon: { type: Type.STRING, description: "A lucide-react icon name" },
        modules: {
          type: Type.ARRAY,
          description: "A list of 4-6 learning modules/chapters for this course.",
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING }
            }
          }
        }
      },
      required: ["title", "description", "category", "difficulty", "color", "modules"]
    };

    const prompt = `Create a structured educational course for a user interested in: "${userTopic}". 
    Include 4 to 6 distinct learning modules that progress from basics to advanced concepts.`;

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.7,
      },
    });

    let courseData = null;
    if (response.text) {
      courseData = JSON.parse(response.text);
    }

    res.json({ course: courseData });

  } catch (error) {
    console.error("Server Create Course Error:", error);
    res.status(500).json({ error: "Failed to generate course" });
  }
});

// 4. Flashcards Endpoint
app.post('/api/flashcards', async (req, res) => {
  if (!ai) {
    res.status(500).json({ error: "Server missing API Key" });
    return;
  }

  try {
    const { topic } = req.body;

    const schema = {
      type: Type.OBJECT,
      properties: {
        flashcards: {
          type: Type.ARRAY,
          description: "A list of 5 key concepts for flashcards.",
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING, description: "The concept, term, or question." },
              back: { type: Type.STRING, description: "The definition, explanation, or answer." }
            },
            required: ["front", "back"]
          }
        }
      },
      required: ["flashcards"]
    };

    const prompt = `Create a set of 5 high-quality study flashcards for the topic: "${topic}". 
    Make the 'front' concise and the 'back' informative but easy to memorize.`;

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.5,
      },
    });

    let flashcards = [];
    if (response.text) {
      const data = JSON.parse(response.text);
      flashcards = data.flashcards;
    }

    res.json({ flashcards });

  } catch (error) {
    console.error("Server Flashcard Error:", error);
    res.status(500).json({ error: "Failed to generate flashcards" });
  }
});

// 5. TTS Endpoint (Neural Voice)
app.post('/api/tts', async (req, res) => {
  if (!ai) {
    res.status(500).json({ error: "Server missing API Key" });
    return;
  }

  try {
    const { text } = req.body;
    // Shorten text if too long to prevent timeouts
    const safeText = text.substring(0, 500);

    const response = await ai.models.generateContent({
      model: TTS_MODEL,
      contents: { parts: [{ text: safeText }] },
      config: {
        // Type assertion used because Modality.AUDIO might be strictly typed in recent SDK versions
        responseModalities: ['AUDIO' as any], 
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const audioData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (audioData) {
      res.json({ audioData });
    } else {
      throw new Error("No audio data returned");
    }

  } catch (error) {
    console.error("Server TTS Error:", error);
    res.status(500).json({ error: "Failed to generate speech" });
  }
});

// 6. Certificate Art Endpoint (Image Generation)
app.post('/api/certificate', async (req, res) => {
  if (!ai) {
    res.status(500).json({ error: "Server missing API Key" });
    return;
  }

  try {
    const { courseTitle, moduleTitle } = req.body;
    const prompt = `Design a futuristic, abstract, digital art award certificate background for a course titled "${courseTitle}: ${moduleTitle}". 
    Use a color palette of cyan, gold, and deep blue. Geometric shapes, high tech, 3d render style. No text.`;

    const response = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: "4:3",
        }
      }
    });

    // Extract image data
    let imageData = null;
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        imageData = part.inlineData.data;
        break;
      }
    }

    if (imageData) {
      res.json({ imageData });
    } else {
      throw new Error("No image generated");
    }

  } catch (error) {
    console.error("Server Certificate Error:", error);
    res.status(500).json({ error: "Failed to generate certificate art" });
  }
});


// 8. Mint Certificate Endpoint
app.post('/api/mint', async (req, res) => {
  try {
    const { to, tokenURI, score, courseName, contractAddress } = req.body;

    // Validate input
    if (!to || !tokenURI || (typeof score !== 'number') || !courseName) {
      res.status(400).json({ error: 'Missing required fields: to, tokenURI, score, courseName' });
      return;
    }

    // Resolve contract address: prefer body, fallback to env
    const addr = contractAddress || process.env.TUTOR_CERT_ADDRESS;
    if (!addr) {
      res.status(500).json({ error: 'Contract address not configured. Set TUTOR_CERT_ADDRESS in .env or pass contractAddress in body.' });
      return;
    }

    const rpc = process.env.RPC_URL || 'http://127.0.0.1:8545';
    const privateKey = process.env.PRIVATE_KEY;
    if (!privateKey) {
      res.status(500).json({ error: 'Server missing PRIVATE_KEY in environment for signing transactions.' });
      return;
    }

    // Load compiled artifact to get ABI
    const artifactPath = resolve(__dirname, '../contracts/solidity/artifacts/contracts/TutorCertificate.sol/TutorCertificate.json');
    if (!fs.existsSync(artifactPath)) {
      res.status(500).json({ error: `Contract artifact not found at ${artifactPath}. Run Hardhat compile first.` });
      return;
    }

    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    const provider = new ethers.JsonRpcProvider(rpc);
    const wallet = new ethers.Wallet(privateKey, provider);
    const contract = new ethers.Contract(addr, artifact.abi, wallet);

    // Send transaction
    const tx = await contract.mintCertificate(to, tokenURI, score, courseName);
    const receipt = await tx.wait();

    // Try to extract tokenId from CertificateMinted event
    let tokenId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === 'CertificateMinted') {
          tokenId = parsed.args.tokenId?.toString?.() || parsed.args[1]?.toString?.();
          break;
        }
      } catch (e) {
        // ignore non-matching logs
      }
    }

    res.json({ txHash: receipt.transactionHash, tokenId });

  } catch (error) {
    console.error('Mint Endpoint Error:', error);
    res.status(500).json({ error: 'Failed to mint certificate', details: (error as any).toString() });
  }
});


// 7. Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: "ok", message: "TutorChain Backend Operational" });
});

app.listen(port, () => {
  console.log(`\n--- TutorChain Backend running at http://localhost:${port} ---\n`);
});


// 9. Mint with metadata (pin image + metadata to IPFS then mint)
app.post('/api/mint-with-metadata', async (req, res) => {
  try {
    const { to, courseName, score, imageData, imageUrl, name, description, contractAddress } = req.body;

    if (!to || (typeof score !== 'number') || !courseName) {
      res.status(400).json({ error: 'Missing required fields: to, score, courseName' });
      return;
    }

    const nftKey = process.env.NFT_STORAGE_KEY;
    if (!nftKey) {
      res.status(500).json({ error: 'Server missing NFT_STORAGE_KEY in environment for pinning metadata.' });
      return;
    }

    // Prepare image file for nft.storage
    let imageFile: any = null;

    if (imageData) {
      // imageData is expected to be a data URI (`data:image/png;base64,...`) or raw base64
      let base64 = imageData;
      let mime = 'application/octet-stream';
      if (base64.startsWith('data:')) {
        const parts = base64.split(',');
        const meta = parts[0];
        base64 = parts[1];
        const m = meta.match(/data:(.*);base64/);
        if (m) mime = m[1];
      }
      const buffer = Buffer.from(base64, 'base64');
      imageFile = new NFTFile([buffer], 'certificate.png', { type: mime });
    } else if (imageUrl) {
      // fetch the image and convert to buffer
      const fetched = await fetch(imageUrl);
      if (!fetched.ok) throw new Error('Failed to fetch image at provided imageUrl');
      const arrayBuf = await fetched.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const mime = fetched.headers.get('content-type') || 'image/png';
      imageFile = new NFTFile([buffer], 'certificate.png', { type: mime });
    } else {
      res.status(400).json({ error: 'Missing imageData or imageUrl to pin' });
      return;
    }

    const client = new NFTStorage({ token: nftKey });

    // Build metadata
    const metaName = name || `${courseName} Certificate`;
    const metaDesc = description || `Certificate for ${courseName} — score ${score}%`;

    // Use nft.storage client.store to pin metadata + image
    const metadata = await client.store({
      name: metaName,
      description: metaDesc,
      image: imageFile,
      properties: {
        score,
        courseName
      }
    });

    // metadata.url is an ipfs:// URL
    const tokenURI = metadata.url;

    // Now mint using the same logic as /api/mint
    const addr = contractAddress || process.env.TUTOR_CERT_ADDRESS;
    if (!addr) {
      res.status(500).json({ error: 'Contract address not configured. Set TUTOR_CERT_ADDRESS in .env or pass contractAddress in body.' });
      return;
    }

    const rpc = process.env.RPC_URL || 'http://127.0.0.1:8545';
    const privateKey = process.env.PRIVATE_KEY;
    if (!privateKey) {
      res.status(500).json({ error: 'Server missing PRIVATE_KEY in environment for signing transactions.' });
      return;
    }

    const artifactPath = resolve(__dirname, '../contracts/solidity/artifacts/contracts/TutorCertificate.sol/TutorCertificate.json');
    if (!fs.existsSync(artifactPath)) {
      res.status(500).json({ error: `Contract artifact not found at ${artifactPath}. Run Hardhat compile first.` });
      return;
    }

    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    const provider = new ethers.JsonRpcProvider(rpc);
    const wallet = new ethers.Wallet(privateKey, provider);
    const contract = new ethers.Contract(addr, artifact.abi, wallet);

    const tx = await contract.mintCertificate(to, tokenURI, score, courseName);
    const receipt = await tx.wait();

    // Extract tokenId
    let tokenId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === 'CertificateMinted') {
          tokenId = parsed.args.tokenId?.toString?.() || parsed.args[1]?.toString?.();
          break;
        }
      } catch (e) {
        // ignore
      }
    }

    res.json({ txHash: receipt.transactionHash, tokenId, tokenURI });

  } catch (error) {
    console.error('Mint-with-metadata Error:', error);
    res.status(500).json({ error: 'Failed to pin and mint', details: (error as any).toString() });
  }
});