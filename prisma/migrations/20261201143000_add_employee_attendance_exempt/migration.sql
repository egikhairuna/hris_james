-- AlterTable
ALTER TABLE "employee"
ADD COLUMN IF NOT EXISTS "isAttendanceExempt" BOOLEAN NOT NULL DEFAULT false;
