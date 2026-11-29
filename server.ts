import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const PORT = 3000;
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'mistertech9999999@gmail.com').toLowerCase();
const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

// Load Firebase projectId safely for verifyIdToken (needs no IAM)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const rawCfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (rawCfg?.projectId && rawCfg.projectId !== 'remixed-project-id') {
      firebaseProjectId = rawCfg.projectId;
    }
  } catch (err) {
    console.error('Failed to parse firebase-applet-config.json:', err);
  }
}

if (firebaseProjectId) {
  const adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseProjectId });
  void adminApp;
}

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

async function verifyBearerToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token || !firebaseProjectId) {
    res.status(401).json({ error: 'Invalid authentication session.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(token);
    req.authUser = decoded;
    next();
  } catch (err) {
    console.error('Token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

function requireOwner(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const email = (req.authUser?.email || '').toLowerCase();
  const verified = req.authUser?.email_verified === true;
  if (!verified || email !== OWNER_EMAIL) {
    res.status(403).json({ error: 'Owner permissions required for this action.' });
    return;
  }
  next();
}

// Allowed upload extensions & MIME types
const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.mp4',
  '.webm',
  '.ogg',
  '.mov',
  '.m4v',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.txt',
]);

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain; charset=utf-8',
};

const storageEngine = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_ROOT);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    const fileId = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}${safeExt}`;
    cb(null, fileId);
  },
});

const uploadMiddleware = multer({
  storage: storageEngine,
  limits: {
    fileSize: 250 * 1024 * 1024, // 250MB max per file
    files: 20,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`Unsupported file type: ${ext || 'unknown'}`));
      return;
    }
    cb(null, true);
  },
});

// SSRF guard for Existing AI endpoint URL
function validateExternalEndpoint(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('AI endpoint must use https or http protocol.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Private or loopback AI endpoint addresses are blocked.');
  }
  if (net.isIPv4(hostname)) {
    const parts = hostname.split('.').map(Number);
    if (
      parts[0] === 127 ||
      parts[0] === 10 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      throw new Error('Private network AI endpoint addresses are blocked.');
    }
  }
  return parsed;
}

// Track live AI verification state honestly (never claim connected unless verified)
const aiVerificationState: {
  verified: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
} = {
  verified: false,
  lastCheckedAt: null,
  lastError: null,
};

function getAiConfig() {
  const existingEndpoint = (process.env.EXISTING_AI_ENDPOINT || '').trim();
  const existingKey = (process.env.EXISTING_AI_API_KEY || '').trim();
  const existingModel = (process.env.EXISTING_AI_MODEL || '').trim();
  const existingFormat = (process.env.EXISTING_AI_FORMAT || 'openai').trim().toLowerCase();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (existingEndpoint) {
    let host: string | null = null;
    try {
      host = validateExternalEndpoint(existingEndpoint).host;
    } catch {
      host = 'invalid-endpoint';
    }
    return {
      configured: true,
      providerMode: 'existing_ai' as const,
      endpoint: existingEndpoint,
      apiKey: existingKey,
      modelName: existingModel || 'configured-model',
      format: existingFormat,
      endpointHost: host,
      geminiKey,
    };
  }

  if (geminiKey) {
    return {
      configured: true,
      providerMode: 'gemini_secret' as const,
      endpoint: '',
      apiKey: geminiKey,
      modelName: 'gemini-4-hydrogen',
      format: 'gemini',
      endpointHost: 'server-gemini-connector',
      geminiKey,
    };
  }

  return {
    configured: false,
    providerMode: 'unconfigured' as const,
    endpoint: '',
    apiKey: '',
    modelName: null,
    format: 'none',
    endpointHost: null,
    geminiKey: '',
  };
}

async function callConfiguredAi(params: {
  systemPrompt: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  inlineAttachment?: { mimeType: string; base64Data: string };
  jsonSchema?: Record<string, unknown>;
}): Promise<string> {
  const cfg = getAiConfig();
  if (!cfg.configured) {
    throw new Error(
      'No AI backend is configured yet. Set EXISTING_AI_ENDPOINT and EXISTING_AI_API_KEY (or GEMINI_API_KEY) in Secrets.'
    );
  }

  if (cfg.providerMode === 'existing_ai') {
    const validatedUrl = validateExternalEndpoint(cfg.endpoint);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (cfg.apiKey) {
      headers['Authorization'] = `Bearer ${cfg.apiKey}`;
    }

    const payload =
      cfg.format === 'custom'
        ? {
            system: params.systemPrompt,
            messages: params.messages,
            model: cfg.modelName,
          }
        : {
            model: cfg.modelName,
            messages: [
              { role: 'system', content: params.systemPrompt },
              ...params.messages.map((m) => ({ role: m.role, content: m.content })),
            ],
          };

    const response = await fetch(validatedUrl.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Existing AI responded with HTTP ${response.status}: ${errText.slice(0, 200)}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const openAiText =
      (data as { choices?: { message?: { content?: string } }[] })?.choices?.[0]?.message?.content;
    const directText =
      (data as { reply?: string; answer?: string; text?: string; content?: string }).reply ||
      (data as { answer?: string }).answer ||
      (data as { text?: string }).text ||
      (data as { content?: string }).content;

    const finalText = openAiText || directText;
    if (!finalText) {
      throw new Error('Existing AI response did not include text output.');
    }
    return finalText;
  }

  // Gemini server-side SDK connector when configured via Secrets
  const ai = new GoogleGenAI({
    apiKey: cfg.geminiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.inlineAttachment) {
    parts.push({
      inlineData: {
        mimeType: params.inlineAttachment.mimeType,
        data: params.inlineAttachment.base64Data,
      },
    });
  }
  const conversationText = params.messages
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
    .join('\n\n');
  parts.push({ text: conversationText });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction: params.systemPrompt,
      ...(params.jsonSchema
        ? {
            responseMimeType: 'application/json',
            responseSchema: params.jsonSchema,
          }
        : {}),
    },
  });

  if (!response.text) {
    throw new Error('AI service returned an empty response.');
  }
  return response.text;
}

function deterministicFileDetect(filename: string) {
  const lower = filename.toLowerCase();
  let curriculumId: 'kerala_scert' | 'cbse_ncert' | '' = '';
  if (lower.includes('scert') || lower.includes('kerala')) curriculumId = 'kerala_scert';
  else if (lower.includes('cbse') || lower.includes('ncert')) curriculumId = 'cbse_ncert';

  let classNumber: number | null = null;
  const classMatch = lower.match(/(?:class|std|grade|c)[_\-\s]*([1-9]|10)(?!\d)/i);
  if (classMatch) {
    classNumber = Number(classMatch[1]);
  }

  let chapterNumber: number | null = null;
  const chMatch = lower.match(/(?:ch|chapter|unit)[_\-\s]*(\d{1,2})/i);
  if (chMatch) {
    chapterNumber = Number(chMatch[1]);
  }

  let subjectGuess = '';
  if (lower.includes('math')) subjectGuess = 'Mathematics';
  else if (lower.includes('phys')) subjectGuess = 'Physics';
  else if (lower.includes('chem')) subjectGuess = 'Chemistry';
  else if (lower.includes('bio')) subjectGuess = 'Biology';
  else if (lower.includes('sci') || lower.includes('evs')) subjectGuess = lower.includes('evs') ? 'Environmental Studies (EVS)' : 'Science';
  else if (lower.includes('eng')) subjectGuess = 'English';
  else if (lower.includes('mal')) subjectGuess = 'Malayalam';
  else if (lower.includes('hin')) subjectGuess = 'Hindi';
  else if (lower.includes('social') || lower.includes('hist') || lower.includes('geo')) subjectGuess = 'Social Science';
  else if (lower.includes('ict') || lower.includes('comp')) subjectGuess = 'Information & Communication Technology (ICT)';

  let materialType: string = 'pdf_note';
  if (/\.(mp4|webm|ogg|mov|m4v)$/i.test(lower)) materialType = 'video';
  else if (lower.includes('question') || lower.includes('qp') || lower.includes('exam')) materialType = 'question_paper';
  else if (lower.includes('model')) materialType = 'model_paper';
  else if (lower.includes('answer') || lower.includes('key')) materialType = 'answer_key';
  else if (lower.includes('work')) materialType = 'worksheet';
  else if (lower.includes('textbook') || lower.includes('book') || lower.includes('ncert') || lower.includes('scert')) materialType = 'textbook';
  else if (lower.includes('revision')) materialType = 'revision_note';
  else if (lower.includes('assign')) materialType = 'assignment';

  const cleanTitle = filename
    .replace(/\.[^.]+$/, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    curriculumId: curriculumId || null,
    classNumber,
    subjectName: subjectGuess || null,
    chapterNumber,
    chapterName: null as string | null,
    materialType,
    title: cleanTitle || 'Untitled Material',
    description: '',
    confidenceNote: 'Detected from filename metadata. Please review before saving.',
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '4mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'smart-study-hub' });
  });

  // --- Cloud Storage APIs ---
  app.post(
    '/api/storage/upload',
    verifyBearerToken,
    requireOwner,
    (req, res, next) => {
      uploadMiddleware.array('files', 20)(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'File upload error' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No files provided.' });
        return;
      }
      const mapped = files.map((file) => {
        const ext = path.extname(file.filename).toLowerCase();
        return {
          storageFileId: file.filename,
          fileName: file.originalname,
          mimeType: MIME_BY_EXT[ext] || file.mimetype || 'application/octet-stream',
          fileSizeBytes: file.size,
          fileUrl: `/api/storage/files/${encodeURIComponent(file.filename)}`,
        };
      });
      res.status(201).json({ files: mapped });
    }
  );

  app.get('/api/storage/files/:fileId', (req, res) => {
    const { fileId } = req.params;
    if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(fileId)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const resolved = path.resolve(UPLOAD_ROOT, fileId);
    if (!resolved.startsWith(UPLOAD_ROOT + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const isDownload = req.query.download === '1';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', isDownload ? `attachment; filename="${fileId}"` : `inline; filename="${fileId}"`);

    const range = req.headers.range;
    if (range) {
      const match = range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : stat.size - 1;
        if (start >= stat.size || end >= stat.size || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
          return;
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(resolved, { start, end }).pipe(res);
        return;
      }
    }

    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(resolved).pipe(res);
  });

  app.delete('/api/storage/files/:fileId', verifyBearerToken, requireOwner, (req, res) => {
    const { fileId } = req.params;
    if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(fileId)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const resolved = path.resolve(UPLOAD_ROOT, fileId);
    if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    res.json({ deleted: true });
  });

  app.get('/api/storage/stats', verifyBearerToken, requireOwner, (_req, res) => {
    const entries = fs.readdirSync(UPLOAD_ROOT, { withFileTypes: true });
    let totalFiles = 0;
    let totalBytes = 0;
    for (const entry of entries) {
      if (entry.isFile()) {
        const fullPath = path.resolve(UPLOAD_ROOT, entry.name);
        totalFiles += 1;
        totalBytes += fs.statSync(fullPath).size;
      }
    }
    res.json({ totalFiles, totalBytes });
  });

  // --- Existing AI System Proxy APIs ---
  app.get('/api/ai/status', (_req, res) => {
    const cfg = getAiConfig();
    res.json({
      configured: cfg.configured,
      providerMode: cfg.providerMode,
      endpointHost: cfg.endpointHost,
      modelName: cfg.modelName,
      verified: aiVerificationState.verified,
      lastCheckedAt: aiVerificationState.lastCheckedAt,
      lastError: aiVerificationState.lastError,
    });
  });

  app.post('/api/ai/verify', verifyBearerToken, requireOwner, async (_req, res) => {
    const cfg = getAiConfig();
    aiVerificationState.lastCheckedAt = new Date().toISOString();
    if (!cfg.configured) {
      aiVerificationState.verified = false;
      aiVerificationState.lastError =
        'No AI credentials configured on the server. Add EXISTING_AI_ENDPOINT and EXISTING_AI_API_KEY (or GEMINI_API_KEY) in Secrets.';
      res.status(503).json({
        verified: false,
        providerMode: cfg.providerMode,
        error: aiVerificationState.lastError,
      });
      return;
    }

    const started = Date.now();
    try {
      const reply = await callConfiguredAi({
        systemPrompt: 'Respond with the single word READY.',
        messages: [{ role: 'user', content: 'Connection health check.' }],
      });
      aiVerificationState.verified = Boolean(reply);
      aiVerificationState.lastError = null;
      res.json({
        verified: true,
        providerMode: cfg.providerMode,
        endpointHost: cfg.endpointHost,
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      aiVerificationState.verified = false;
      aiVerificationState.lastError = err instanceof Error ? err.message : 'AI connection test failed';
      res.status(502).json({
        verified: false,
        providerMode: cfg.providerMode,
        error: aiVerificationState.lastError,
      });
    }
  });

  app.post('/api/ai/chat', verifyBearerToken, async (req, res) => {
    const { messages, context } = req.body as {
      messages?: { role: 'user' | 'assistant'; content: string }[];
      context?: {
        curriculumName?: string;
        classNumber?: number;
        subjectName?: string;
        chapterName?: string;
        language?: 'en' | 'ml';
        materialsSummary?: string;
      };
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    const safeMessages = messages
      .slice(-12)
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

    const langInstruction =
      context?.language === 'ml'
        ? 'Respond primarily in clear, natural Malayalam (using English technical terms in parentheses when helpful for Kerala SCERT / CBSE clarity).'
        : 'Respond in clear, student-friendly English (and support Malayalam terms if the student asks in Malayalam).';

    const systemPrompt = [
      'You are the AI Study Assistant inside Smart Study Hub (Classes 1–10).',
      `Selected Curriculum: ${context?.curriculumName || 'Not specified'}`,
      `Selected Class: ${context?.classNumber ? `Class ${context.classNumber}` : 'Not specified'}`,
      `Selected Subject: ${context?.subjectName || 'Not specified'}`,
      `Selected Chapter: ${context?.chapterName || 'Not specified'}`,
      langInstruction,
      'Prioritize verified published study materials from Smart Study Hub listed below when answering syllabus-related questions. If a question goes beyond the listed study material, clearly help the student step-by-step while staying aligned to their Class and Curriculum.',
      context?.materialsSummary
        ? `Verified Published Study Materials in this scope:\n${String(context.materialsSummary).slice(0, 4000)}`
        : 'No published study materials were attached for this chapter yet.',
    ].join('\n');

    try {
      const reply = await callConfiguredAi({
        systemPrompt,
        messages: safeMessages,
      });
      aiVerificationState.verified = true;
      aiVerificationState.lastCheckedAt = new Date().toISOString();
      aiVerificationState.lastError = null;
      res.json({ reply, providerMode: getAiConfig().providerMode });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI request failed.';
      res.status(503).json({ error: message });
    }
  });

  app.post('/api/ai/analyze-upload', verifyBearerToken, requireOwner, async (req, res) => {
    const { storageFileId, fileName, mimeType, catalogSummary } = req.body as {
      storageFileId?: string;
      fileName?: string;
      mimeType?: string;
      catalogSummary?: string;
    };

    if (!fileName || typeof fileName !== 'string') {
      res.status(400).json({ error: 'fileName is required for analysis.' });
      return;
    }

    const fallback = deterministicFileDetect(fileName);
    const cfg = getAiConfig();

    if (!cfg.configured) {
      res.json({
        detected: fallback,
        method: 'filename_analysis',
        aiUsed: false,
        note: 'Analyzed using filename metadata because the external AI service is not yet configured in Secrets.',
      });
      return;
    }

    let inlineAttachment: { mimeType: string; base64Data: string } | undefined;
    if (
      storageFileId &&
      /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(storageFileId) &&
      cfg.providerMode === 'gemini_secret' &&
      mimeType &&
      (mimeType === 'application/pdf' || mimeType.startsWith('image/'))
    ) {
      const resolved = path.resolve(UPLOAD_ROOT, storageFileId);
      if (resolved.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(resolved)) {
        const size = fs.statSync(resolved).size;
        if (size <= 10 * 1024 * 1024) {
          inlineAttachment = {
            mimeType,
            base64Data: fs.readFileSync(resolved).toString('base64'),
          };
        }
      }
    }

    const systemPrompt = [
      'You are classifying an uploaded school educational resource for Smart Study Hub (Classes 1–10, Kerala SCERT and CBSE NCERT).',
      'Perform OCR/reading if an image or PDF is attached, and classify into JSON.',
      'Only choose curriculumId "kerala_scert" or "cbse_ncert" if confident; otherwise empty string.',
      'Valid materialType values: video, pdf_note, textbook, worksheet, question_paper, revision_note, assignment, model_paper, answer_key.',
      catalogSummary ? `Known subjects/chapters sample:\n${String(catalogSummary).slice(0, 3500)}` : '',
    ].join('\n');

    try {
      const rawJson = await callConfiguredAi({
        systemPrompt,
        messages: [
          {
            role: 'user',
            content: `Analyze uploaded file "${fileName}" (${mimeType || 'unknown type'}) and detect curriculumId, classNumber (1-10), subjectName, chapterNumber, chapterName, materialType, title, description, and confidenceNote. Return JSON only.`,
          },
        ],
        inlineAttachment,
        jsonSchema:
          cfg.providerMode === 'gemini_secret'
            ? {
                type: Type.OBJECT,
                properties: {
                  curriculumId: { type: Type.STRING },
                  classNumber: { type: Type.INTEGER },
                  subjectName: { type: Type.STRING },
                  chapterNumber: { type: Type.INTEGER },
                  chapterName: { type: Type.STRING },
                  materialType: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  confidenceNote: { type: Type.STRING },
                },
              }
            : undefined,
      });

      const cleaned = rawJson.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as Partial<typeof fallback>;
      res.json({
        detected: {
          curriculumId:
            parsed.curriculumId === 'kerala_scert' || parsed.curriculumId === 'cbse_ncert'
              ? parsed.curriculumId
              : fallback.curriculumId,
          classNumber:
            typeof parsed.classNumber === 'number' && parsed.classNumber >= 1 && parsed.classNumber <= 10
              ? parsed.classNumber
              : fallback.classNumber,
          subjectName: parsed.subjectName || fallback.subjectName,
          chapterNumber: typeof parsed.chapterNumber === 'number' ? parsed.chapterNumber : fallback.chapterNumber,
          chapterName: parsed.chapterName || fallback.chapterName,
          materialType: parsed.materialType || fallback.materialType,
          title: parsed.title || fallback.title,
          description: parsed.description || '',
          confidenceNote: parsed.confidenceNote || 'AI-assisted detection complete. Please verify before saving.',
        },
        method: inlineAttachment ? 'ai_ocr' : 'ai_analysis',
        aiUsed: true,
      });
    } catch (err) {
      res.json({
        detected: fallback,
        method: 'filename_fallback',
        aiUsed: false,
        note: `AI detection fell back to filename matching (${err instanceof Error ? err.message : 'unavailable'}).`,
      });
    }
  });

  // Vite dev middleware or static dist
  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Study Hub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
