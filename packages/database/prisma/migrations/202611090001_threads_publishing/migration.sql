ALTER TABLE "Task" ADD COLUMN "threadsPublishRequested" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ThreadsPublication" (
  "taskId" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "accountGeneration" TEXT NOT NULL,
  "threadsUserId" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'WAITING_FOR_TEXT',
  "text" TEXT,
  "containerId" TEXT,
  "mediaId" TEXT,
  "permalink" TEXT,
  "error" TEXT,
  "checks" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ThreadsPublication_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ThreadsPublication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "ThreadsAccount" ("userId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ThreadsPublication_state_updatedAt_idx" ON "ThreadsPublication"("state", "updatedAt");
CREATE INDEX "ThreadsPublication_userId_idx" ON "ThreadsPublication"("userId");
