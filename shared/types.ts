export type Difficulty = 'easy' | 'medium' | 'hard';

export type ReviewStatus = 'approved' | 'needs_image' | 'pending_review';

export type GameMode = 'live' | 'trial';

export type GamePhase =
  | 'WAITING_FOR_REFEREE'
  | 'WHEEL_SPINNING'
  | 'READY'
  | 'QUESTION_LOADING'
  | 'PLAYING'
  | 'PAUSED'
  | 'ROUND_OVER'
  | 'MATCH_OVER';

export type PauseReason = 'MANUAL' | 'CONNECTION_LOST' | 'CATEGORY_EMPTY' | null;

export interface CategoryInfo {
  id: string;
  nameAr: string;
  approvedCount: number;
  needsImageCount: number;
  difficultyCounts: Record<Difficulty, number>;
}

export interface QuestionRecord {
  id: string;
  categoryId: string;
  difficulty: Difficulty;
  questionText: string;
  imagePath: string;
  answer: string;
  acceptedAnswers: string[];
  refereeNote: string;
  sourceTitle: string;
  sourceUrl: string;
  author: string;
  license: string;
  attributionRequired: boolean;
  reviewStatus: ReviewStatus;
  hasTextInLogo?: boolean;
}

export interface TeamConfig {
  id: 1 | 2;
  name: string;
  color: string;
}

export interface MatchSettings {
  team1: TeamConfig;
  team2: TeamConfig;
  initialTimeSec: 30 | 45 | 60 | 90;
  skipPenaltySec: number;
  totalRounds: 1 | 3 | 5;
  difficulty: Difficulty;
  selectedCategories: string[];
  soundEnabled: boolean;
  reducedMotion: boolean;
}

export interface PublicQuestionPayload {
  questionId: string;
  categoryId: string;
  categoryNameAr: string;
  difficulty: Difficulty;
  questionText: string;
  mediaUrl: string;
}

export interface RefereeQuestionPayload extends PublicQuestionPayload {
  answer: string;
  acceptedAnswers: string[];
  refereeNote: string;
}

export interface WheelSpinState {
  availableCategoryIds: string[];
  targetCategoryId: string;
  spinStartedAt: number;
  spinDurationMs: number;
}

export interface PendingPairRequest {
  requestId: string;
  deviceLabel: string;
  requestedAt: number;
}

export interface RoundSummary {
  roundNumber: number;
  categoryId: string;
  categoryNameAr: string;
  winnerTeam: 1 | 2;
  team1RemainingMs: number;
  team2RemainingMs: number;
  endedBy: 'timeout' | 'skip_timeout' | 'manual';
}

export interface PublicRoomState {
  roomCode: string;
  mode: GameMode;
  phase: GamePhase;
  pauseReason: PauseReason;
  stateVersion: number;
  settings: MatchSettings;
  currentRound: number;
  startingTeam: 1 | 2;
  activeTeam: 1 | 2;
  team1RemainingMs: number;
  team2RemainingMs: number;
  roundsWon: { 1: number; 2: number };
  roundHistory: RoundSummary[];
  currentCategoryId: string | null;
  currentCategoryNameAr: string | null;
  availableCategoriesInMatch: Array<{ id: string; nameAr: string; remainingCount: number }>;
  wheelSpin: WheelSpinState | null;
  currentQuestion: PublicQuestionPayload | null;
  preloadMediaUrls: string[];
  timerRunning: boolean;
  serverTimestamp: number;
  displayConnected: boolean;
  refereeConnected: boolean;
  refereePaired: boolean;
  pendingPairRequest: PendingPairRequest | null;
  pairToken: string | null;
  lastEventType: 'correct' | 'skip' | 'round_end' | 'match_end' | 'image_replaced' | null;
  lastEventTimestamp: number;
}

export interface RefereeRoomState extends PublicRoomState {
  currentQuestion: RefereeQuestionPayload | null;
}

export interface SourceCreditItem {
  id: string;
  categoryId: string;
  categoryNameAr: string;
  questionText: string;
  imagePath: string;
  sourceTitle: string;
  sourceUrl: string;
  author: string;
  license: string;
  attributionRequired: boolean;
}
