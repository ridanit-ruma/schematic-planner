-- CreateEnum
CREATE TYPE "PlanType" AS ENUM ('DIAGRAM', 'DOCUMENT');

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "type" "PlanType" NOT NULL DEFAULT 'DIAGRAM';
