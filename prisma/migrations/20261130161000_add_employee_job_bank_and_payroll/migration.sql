-- AlterTable
ALTER TABLE "employee"
ADD COLUMN IF NOT EXISTS "jobTitle" TEXT,
ADD COLUMN IF NOT EXISTS "bankAccount" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "payroll_record" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "periodYear" INTEGER NOT NULL,
    "periodMonth" INTEGER NOT NULL,
    "workingDays" INTEGER NOT NULL DEFAULT 0,
    "presentDays" INTEGER NOT NULL DEFAULT 0,
    "sickDays" INTEGER NOT NULL DEFAULT 0,
    "permissionDays" INTEGER NOT NULL DEFAULT 0,
    "absentDays" INTEGER NOT NULL DEFAULT 0,
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "baseSalary" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "allowance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overtimePay" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bonus" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "otherEarnings" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionLate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionAbsent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionBpjs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionLoan" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionSavings" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "otherDeductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "remainingLoan" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalSavings" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grossTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "whatsappSlipText" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payroll_record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_record_employeeId_periodYear_periodMonth_key"
ON "payroll_record"("employeeId", "periodYear", "periodMonth");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "payroll_record_periodYear_periodMonth_idx"
ON "payroll_record"("periodYear", "periodMonth");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'payroll_record_employeeId_fkey'
    ) THEN
        ALTER TABLE "payroll_record"
        ADD CONSTRAINT "payroll_record_employeeId_fkey"
        FOREIGN KEY ("employeeId") REFERENCES "employee"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
