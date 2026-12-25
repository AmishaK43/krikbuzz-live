-- CreateTable
CREATE TABLE "InningsSummary" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "cycle" INTEGER NOT NULL,
    "innings" INTEGER NOT NULL,
    "summary" TEXT NOT NULL,
    "highlights" JSONB NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'fallback',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InningsSummary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InningsSummary_matchId_createdAt_idx" ON "InningsSummary"("matchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "InningsSummary_matchId_cycle_innings_key" ON "InningsSummary"("matchId", "cycle", "innings");

-- AddForeignKey
ALTER TABLE "InningsSummary" ADD CONSTRAINT "InningsSummary_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
