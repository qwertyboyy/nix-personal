CREATE TABLE "ThreadsAccount" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "generation" TEXT NOT NULL,
  "threadsUserId" TEXT,
  "username" TEXT,
  "encryptedToken" TEXT,
  "grantedScopes" TEXT NOT NULL DEFAULT '[]',
  "expiresAt" DATETIME,
  "tokenIssuedAt" DATETIME,
  "verifiedAt" DATETIME,
  "reconnectRequired" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "ThreadsAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ThreadsAccount_threadsUserId_key" ON "ThreadsAccount"("threadsUserId");
CREATE TABLE "ThreadsOAuthState" (
  "stateHash" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "generation" TEXT NOT NULL,
  "sessionHash" TEXT NOT NULL,
  "browserHash" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  CONSTRAINT "ThreadsOAuthState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "ThreadsAccount" ("userId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ThreadsOAuthState_expiresAt_idx" ON "ThreadsOAuthState"("expiresAt");
CREATE TABLE "ThreadsDeletionReceipt" (
  "codeHash" TEXT NOT NULL PRIMARY KEY,
  "subjectHash" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" DATETIME NOT NULL
);
CREATE INDEX "ThreadsDeletionReceipt_expiresAt_idx" ON "ThreadsDeletionReceipt"("expiresAt");
CREATE INDEX "ThreadsDeletionReceipt_subjectHash_createdAt_idx" ON "ThreadsDeletionReceipt"("subjectHash", "createdAt");
