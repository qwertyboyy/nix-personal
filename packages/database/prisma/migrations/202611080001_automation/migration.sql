-- CreateTable
CREATE TABLE "AutomationSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'workspace',
    "instanceId" TEXT NOT NULL,
    "telegramTo" TEXT,
    "telegramAccountId" TEXT NOT NULL DEFAULT 'default',
    "telegramAuthorizedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Routine" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientRequestId" TEXT,
    "agentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'AGENT_TASK',
    "instruction" TEXT NOT NULL,
    "timeOfDay" TEXT NOT NULL DEFAULT '08:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "syncedVersion" INTEGER NOT NULL DEFAULT 0,
    "cronJobId" TEXT,
    "syncError" TEXT,
    "nextRunAt" DATETIME,
    "lastRunAt" DATETIME,
    "lastRunStatus" TEXT,
    "deliveryStatus" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Routine_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RoutineRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "routineId" TEXT NOT NULL,
    "runKey" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RoutineRun_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "Routine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RoutineRun_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientRequestId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "assignedAgentId" TEXT,
    "projectId" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'BACKLOG',
    "deadline" DATETIME,
    "result" TEXT,
    "source" TEXT NOT NULL DEFAULT 'DASHBOARD',
    "openclawRunId" TEXT,
    "openclawSessionId" TEXT,
    "executionState" TEXT NOT NULL DEFAULT 'NONE',
    "executionKey" TEXT,
    "executionJobId" TEXT,
    "executionRequestedAt" DATETIME,
    "executionError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Task_assignedAgentId_fkey" FOREIGN KEY ("assignedAgentId") REFERENCES "Agent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("assignedAgentId", "createdAt", "deadline", "description", "id", "openclawRunId", "openclawSessionId", "priority", "projectId", "result", "source", "status", "title", "updatedAt") SELECT "assignedAgentId", "createdAt", "deadline", "description", "id", "openclawRunId", "openclawSessionId", "priority", "projectId", "result", "source", "status", "title", "updatedAt" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE UNIQUE INDEX "Task_clientRequestId_key" ON "Task"("clientRequestId");
CREATE UNIQUE INDEX "Task_openclawRunId_key" ON "Task"("openclawRunId");
CREATE UNIQUE INDEX "Task_executionKey_key" ON "Task"("executionKey");
CREATE UNIQUE INDEX "Task_executionJobId_key" ON "Task"("executionJobId");
CREATE INDEX "Task_assignedAgentId_status_idx" ON "Task"("assignedAgentId", "status");
CREATE INDEX "Task_status_createdAt_idx" ON "Task"("status", "createdAt");
CREATE INDEX "Task_projectId_idx" ON "Task"("projectId");
CREATE INDEX "Task_executionState_createdAt_idx" ON "Task"("executionState", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "AutomationSettings_instanceId_key" ON "AutomationSettings"("instanceId");

-- CreateIndex
CREATE UNIQUE INDEX "Routine_clientRequestId_key" ON "Routine"("clientRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "Routine_cronJobId_key" ON "Routine"("cronJobId");

-- CreateIndex
CREATE INDEX "Routine_enabled_agentId_idx" ON "Routine"("enabled", "agentId");

-- CreateIndex
CREATE UNIQUE INDEX "RoutineRun_taskId_key" ON "RoutineRun"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "RoutineRun_routineId_runKey_key" ON "RoutineRun"("routineId", "runKey");

