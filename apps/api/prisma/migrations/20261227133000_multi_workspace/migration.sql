-- Multi-workspace, practicalalty plan, checklist, and held proof verdict.
ALTER TYPE "ProofFinalStatus" ADD VALUE IF NOT EXISTS 'HELD';

CREATE TYPE "ChecklistStatus" AS ENUM ('PENDING', 'VERIFYING', 'HELD', 'VERIFIED', 'FORFEITED');

ALTER TABLE "Session"
  ADD COLUMN "ownerId" TEXT,
  ADD COLUMN "practicalityScore" INTEGER,
  ADD COLUMN "planJson" JSONB;

CREATE INDEX "Session_ownerId_idx" ON "Session"("ownerId");

ALTER TABLE "Goal"
  ADD COLUMN "sourceTitle" TEXT,
  ADD COLUMN "sourceLanguage" TEXT;

ALTER TABLE "DailyEnvelope"
  ADD COLUMN "miniGoalSource" TEXT;

ALTER TABLE "ProgressCard"
  ADD COLUMN "sourceTitle" TEXT,
  ADD COLUMN "sourceLanguage" TEXT;

CREATE TABLE "ChecklistItem" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "dayNumber" INTEGER NOT NULL,
  "dateIst" TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL DEFAULT 0,
  "title" TEXT NOT NULL,
  "sourceTitle" TEXT,
  "proofRequirement" TEXT NOT NULL DEFAULT '',
  "sourceProofRequirement" TEXT,
  "status" "ChecklistStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChecklistItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ChecklistItem_sessionId_dateIst_idx" ON "ChecklistItem"("sessionId", "dateIst");

ALTER TABLE "ChecklistItem"
  ADD CONSTRAINT "ChecklistItem_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
