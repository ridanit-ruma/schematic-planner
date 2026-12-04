-- AlterTable
ALTER TABLE "User" ADD COLUMN     "storageTierId" TEXT;

-- CreateTable
CREATE TABLE "StorageTier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "limitBytes" BIGINT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorageTier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StorageTier_name_key" ON "StorageTier"("name");

-- CreateIndex
CREATE INDEX "User_storageTierId_idx" ON "User"("storageTierId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_storageTierId_fkey" FOREIGN KEY ("storageTierId") REFERENCES "StorageTier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The tier every existing account is in until the instance owner says otherwise:
-- the 500 MB that was the only limit before tiers.
INSERT INTO "StorageTier" ("id", "name", "limitBytes", "isDefault") VALUES ('tier_free', 'Free', 524288000, true);
