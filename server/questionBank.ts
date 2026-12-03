import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CategoryInfo, Difficulty, QuestionRecord, SourceCreditItem } from '../shared/types.ts';

const DATA_FILE = path.resolve(process.cwd(), 'data', 'questions.json');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const UPLOADS_DIR = path.resolve(PUBLIC_DIR, 'assets', 'uploads');

interface BankData {
  categories: Array<{ id: string; nameAr: string }>;
  questions: QuestionRecord[];
}

let bank: BankData = { categories: [], questions: [] };
// Opaque token -> questionId (prevents image filenames from leaking answers on Display)
const opaqueToQuestionId = new Map<string, string>();
const questionIdToOpaque = new Map<string, string>();

function registerOpaqueToken(q: QuestionRecord): void {
  if (!questionIdToOpaque.has(q.id)) {
    const token = crypto.createHash('sha256').update(`shoofha:${q.id}`).digest('hex').slice(0, 14);
    questionIdToOpaque.set(q.id, token);
    opaqueToQuestionId.set(token, q.id);
  }
}

export function loadQuestionBank(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as BankData;
  bank = raw;
  opaqueToQuestionId.clear();
  questionIdToOpaque.clear();
  for (const q of bank.questions) {
    registerOpaqueToken(q);
  }
}

function saveQuestionBank(): void {
  fs.writeFileSync(DATA_FILE, JSON.stringify(bank, null, 2), 'utf8');
}

export function getOpaqueMediaUrl(questionId: string): string {
  const token = questionIdToOpaque.get(questionId);
  if (!token) return '';
  return `/api/m/${token}`;
}

export function resolveMediaFileByOpaque(opaqueId: string): { absPath: string; ext: string } | null {
  if (!/^[a-f0-9]{14}$/.test(opaqueId)) return null;
  const qId = opaqueToQuestionId.get(opaqueId);
  if (!qId) return null;
  const q = bank.questions.find(item => item.id === qId);
  if (!q || !q.imagePath) return null;
  const rel = q.imagePath.replace(/^\/+/, '');
  const absPath = path.resolve(PUBLIC_DIR, rel);
  if (!absPath.startsWith(PUBLIC_DIR + path.sep)) return null;
  if (!fs.existsSync(absPath)) return null;
  return { absPath, ext: path.extname(absPath).toLowerCase() };
}

export function getCategoryName(categoryId: string): string {
  return bank.categories.find(c => c.id === categoryId)?.nameAr || categoryId;
}

export function isQuestionPlayable(q: QuestionRecord): boolean {
  if (q.reviewStatus !== 'approved' || !q.imagePath) return false;
  const rel = q.imagePath.replace(/^\/+/, '');
  const absPath = path.resolve(PUBLIC_DIR, rel);
  return absPath.startsWith(PUBLIC_DIR + path.sep) && fs.existsSync(absPath);
}

export function getPlayableQuestionsForCategory(
  categoryId: string,
  difficulty: Difficulty,
  usedIds: Set<string>,
): QuestionRecord[] {
  const all = bank.questions.filter(q => {
    if (q.categoryId !== categoryId) return false;
    if (usedIds.has(q.id)) return false;
    if (!isQuestionPlayable(q)) return false;
    // Rule: logos that reveal answer text directly are excluded from medium/hard
    if (difficulty !== 'easy' && q.hasTextInLogo) return false;
    return true;
  });

  // Prioritize exact difficulty match first, then adjacent difficulties so a round doesn't starve unnecessarily
  const exact = all.filter(q => q.difficulty === difficulty);
  const rest = all.filter(q => q.difficulty !== difficulty);
  // Shuffle each bucket cleanly
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  return [...shuffle(exact), ...shuffle(rest)];
}

export function getCategoriesSummary(): CategoryInfo[] {
  return bank.categories.map(cat => {
    const qs = bank.questions.filter(q => q.categoryId === cat.id);
    const approved = qs.filter(isQuestionPlayable);
    const needsImage = qs.filter(q => q.reviewStatus === 'needs_image' || !isQuestionPlayable(q));
    return {
      id: cat.id,
      nameAr: cat.nameAr,
      approvedCount: approved.length,
      needsImageCount: needsImage.length,
      difficultyCounts: {
        easy: approved.filter(q => q.difficulty === 'easy').length,
        medium: approved.filter(q => q.difficulty === 'medium' && !q.hasTextInLogo).length,
        hard: approved.filter(q => q.difficulty === 'hard' && !q.hasTextInLogo).length,
      },
    };
  });
}

export function getSourceCredits(): SourceCreditItem[] {
  return bank.questions
    .filter(isQuestionPlayable)
    .map(q => ({
      id: q.id,
      categoryId: q.categoryId,
      categoryNameAr: getCategoryName(q.categoryId),
      questionText: q.questionText,
      imagePath: q.imagePath,
      sourceTitle: q.sourceTitle || 'ملف محلي موثق',
      sourceUrl: q.sourceUrl || '',
      author: q.author || 'غير محدد',
      license: q.license || 'موثق للاستخدام',
      attributionRequired: q.attributionRequired,
    }));
}

export function getAdminQuestions(): { categories: Array<{ id: string; nameAr: string }>; questions: QuestionRecord[] } {
  return {
    categories: bank.categories,
    questions: bank.questions,
  };
}

export function createAdminQuestion(input: Omit<QuestionRecord, 'id'>): QuestionRecord {
  const id = `q_${input.categoryId}_${Date.now().toString(36)}`;
  const record: QuestionRecord = {
    ...input,
    id,
  };
  bank.questions.unshift(record);
  registerOpaqueToken(record);
  saveQuestionBank();
  return record;
}

export function updateAdminQuestion(id: string, patch: Partial<QuestionRecord>): QuestionRecord | null {
  const idx = bank.questions.findIndex(q => q.id === id);
  if (idx === -1) return null;
  const current = bank.questions[idx];
  const updated: QuestionRecord = {
    ...current,
    ...patch,
    id: current.id,
  };
  bank.questions[idx] = updated;
  registerOpaqueToken(updated);
  saveQuestionBank();
  return updated;
}

export function deleteAdminQuestion(id: string): boolean {
  const idx = bank.questions.findIndex(q => q.id === id);
  if (idx === -1) return false;
  bank.questions.splice(idx, 1);
  saveQuestionBank();
  return true;
}

export function saveUploadedMedia(base64DataUrl: string, questionId: string): { imagePath: string } {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(base64DataUrl);
  if (!match) {
    throw new Error('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP أو SVG.');
  }
  const mime = match[1];
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز الحد المسموح (5 ميجابايت).');
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/svg+xml' ? 'svg' : 'jpg';
  const safeId = questionId.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `up_${safeId}_${Date.now()}.${ext}`;
  const dest = path.resolve(UPLOADS_DIR, filename);
  if (!dest.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('مسار غير صالح.');
  }
  if (ext === 'svg') {
    const cleanSvg = buf.toString('utf8').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<title>[\s\S]*?<\/title>/gi, '');
    fs.writeFileSync(dest, cleanSvg, 'utf8');
  } else {
    fs.writeFileSync(dest, buf);
  }
  return { imagePath: `/assets/uploads/${filename}` };
}
