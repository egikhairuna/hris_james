import { defineConfig } from "@prisma/config";

export default defineConfig({
  datasource: {
    url: process.env.DATABASE_URL || "postgresql://absensi_user:absensi_password@localhost:5432/absensi_db?schema=public",
  },
});
