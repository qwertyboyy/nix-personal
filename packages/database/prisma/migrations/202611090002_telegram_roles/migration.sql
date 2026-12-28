ALTER TABLE "Task" ADD COLUMN "nixRole" TEXT;
ALTER TABLE "Task" ADD COLUMN "telegramDeliveryRequested" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "threadsDraftRequested" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Routine" ADD COLUMN "nixRole" TEXT;
CREATE TABLE "TelegramCommandReceipt" (
  "requestId" TEXT NOT NULL PRIMARY KEY,
  "fingerprint" TEXT NOT NULL,
  "response" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
