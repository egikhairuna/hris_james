-- AlterTable
ALTER TABLE "employee" ADD COLUMN     "employeeNo" TEXT,
ADD COLUMN     "photoPath" TEXT,
ADD COLUMN     "photoUpdatedAt" TIMESTAMPTZ(6);

-- Backfill employeeNo = pin for existing ACTIVE rows
UPDATE "employee" SET "employeeNo" = "pin" WHERE "status" = 'ACTIVE' AND "employeeNo" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "employee_employeeNo_key" ON "employee"("employeeNo");

-- CreateIndex
CREATE INDEX "employee_employeeNo_idx" ON "employee"("employeeNo");

-- CreateTable
CREATE TABLE "employee_pin_alias" (
    "id" TEXT NOT NULL,
    "pin" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_pin_alias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employee_pin_alias_pin_key" ON "employee_pin_alias"("pin");

-- CreateIndex
CREATE INDEX "employee_pin_alias_employeeId_idx" ON "employee_pin_alias"("employeeId");

-- AddForeignKey
ALTER TABLE "employee_pin_alias" ADD CONSTRAINT "employee_pin_alias_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
