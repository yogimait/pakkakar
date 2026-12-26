-- CreateEnum
CREATE TYPE "public"."MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "public"."GoalCategory" AS ENUM ('READING', 'CLEANING', 'FITNESS', 'STUDY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "public"."GoalStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "public"."EnvelopeStatus" AS ENUM ('LOCKED', 'UNLOCKED', 'PARTIAL_DOWNSCALE', 'FORFEITED', 'ROLLED_OVER');

-- CreateEnum
CREATE TYPE "public"."EnvelopeKind" AS ENUM ('DAILY', 'BUFFER');

-- CreateEnum
CREATE TYPE "public"."LedgerEntryType" AS ENUM ('DEPOSIT', 'UNLOCK', 'DOWNSCALE_UNLOCK', 'ROLLOVER', 'FORFEIT');

-- CreateEnum
CREATE TYPE "public"."ProofFinalStatus" AS ENUM ('PENDING', 'CLARIFY', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "public"."Session" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "preferredLanguage" TEXT NOT NULL DEFAULT 'hi-IN',
    "procrastinationType" TEXT,
    "vaultLockedInr" INTEGER NOT NULL DEFAULT 0,
    "vaultUnlockedInr" INTEGER NOT NULL DEFAULT 0,
    "vaultForfeitedInr" INTEGER NOT NULL DEFAULT 0,
    "currentStreak" INTEGER NOT NULL DEFAULT 0,
    "consecutiveMisses" INTEGER NOT NULL DEFAULT 0,
    "depositInr" INTEGER NOT NULL DEFAULT 200,
    "dailyBudgetInr" INTEGER NOT NULL DEFAULT 20,
    "durationDays" INTEGER NOT NULL DEFAULT 10,
    "onboardingTurns" INTEGER NOT NULL DEFAULT 0,
    "onboardingComplete" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "ledgerHeadHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Goal" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "public"."GoalCategory" NOT NULL DEFAULT 'CUSTOM',
    "dailyStakeInr" INTEGER NOT NULL DEFAULT 20,
    "proofRule" TEXT NOT NULL DEFAULT '',
    "status" "public"."GoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DailyEnvelope" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "goalId" TEXT,
    "dateIst" TEXT NOT NULL,
    "amountInr" INTEGER NOT NULL,
    "status" "public"."EnvelopeStatus" NOT NULL DEFAULT 'LOCKED',
    "kind" "public"."EnvelopeKind" NOT NULL DEFAULT 'DAILY',
    "miniGoal" TEXT,
    "downscaleAccepted" BOOLEAN NOT NULL DEFAULT false,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyEnvelope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Message" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" "public"."MessageRole" NOT NULL,
    "text" TEXT NOT NULL,
    "audioUrl" TEXT,
    "cardType" TEXT,
    "cardPayloadJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProofSubmission" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "envelopeId" TEXT NOT NULL,
    "imageDhash" TEXT NOT NULL,
    "retakeDhash" TEXT,
    "extractedText" TEXT,
    "clefScoresJson" JSONB,
    "followupQuestion" TEXT,
    "followupAnswer" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "prismVerdictJson" JSONB,
    "finalStatus" "public"."ProofFinalStatus" NOT NULL DEFAULT 'PENDING',
    "confidence" INTEGER,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProofSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VaultLedgerEntry" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "goalId" TEXT,
    "envelopeId" TEXT,
    "type" "public"."LedgerEntryType" NOT NULL,
    "amountInr" INTEGER NOT NULL,
    "lockedAfterInr" INTEGER NOT NULL,
    "unlockedAfterInr" INTEGER NOT NULL,
    "forfeitedAfterInr" INTEGER NOT NULL,
    "prevHash" TEXT NOT NULL,
    "entryHash" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VaultLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProgressCard" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "goalId" TEXT,
    "proofId" TEXT,
    "title" TEXT NOT NULL,
    "extractedText" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en-IN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Goal_sessionId_idx" ON "public"."Goal"("sessionId");

-- CreateIndex
CREATE INDEX "DailyEnvelope_sessionId_dateIst_idx" ON "public"."DailyEnvelope"("sessionId", "dateIst");

-- CreateIndex
CREATE UNIQUE INDEX "DailyEnvelope_goalId_dateIst_kind_key" ON "public"."DailyEnvelope"("goalId", "dateIst", "kind");

-- CreateIndex
CREATE INDEX "Message_sessionId_createdAt_idx" ON "public"."Message"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "ProofSubmission_sessionId_imageDhash_idx" ON "public"."ProofSubmission"("sessionId", "imageDhash");

-- CreateIndex
CREATE INDEX "ProofSubmission_goalId_idx" ON "public"."ProofSubmission"("goalId");

-- CreateIndex
CREATE INDEX "VaultLedgerEntry_sessionId_createdAt_idx" ON "public"."VaultLedgerEntry"("sessionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressCard_proofId_key" ON "public"."ProgressCard"("proofId");

-- CreateIndex
CREATE INDEX "ProgressCard_sessionId_createdAt_idx" ON "public"."ProgressCard"("sessionId", "createdAt");

-- AddForeignKey
ALTER TABLE "public"."Goal" ADD CONSTRAINT "Goal_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DailyEnvelope" ADD CONSTRAINT "DailyEnvelope_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DailyEnvelope" ADD CONSTRAINT "DailyEnvelope_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "public"."Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProofSubmission" ADD CONSTRAINT "ProofSubmission_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProofSubmission" ADD CONSTRAINT "ProofSubmission_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "public"."Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProofSubmission" ADD CONSTRAINT "ProofSubmission_envelopeId_fkey" FOREIGN KEY ("envelopeId") REFERENCES "public"."DailyEnvelope"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VaultLedgerEntry" ADD CONSTRAINT "VaultLedgerEntry_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VaultLedgerEntry" ADD CONSTRAINT "VaultLedgerEntry_envelopeId_fkey" FOREIGN KEY ("envelopeId") REFERENCES "public"."DailyEnvelope"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProgressCard" ADD CONSTRAINT "ProgressCard_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "public"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProgressCard" ADD CONSTRAINT "ProgressCard_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "public"."ProofSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;
