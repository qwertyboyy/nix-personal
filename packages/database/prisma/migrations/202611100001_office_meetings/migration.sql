CREATE TABLE "Meeting" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "taskId" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "agenda" TEXT NOT NULL,
  "participants" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Meeting_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Meeting_taskId_key" ON "Meeting"("taskId");
CREATE INDEX "Meeting_createdAt_idx" ON "Meeting"("createdAt");
