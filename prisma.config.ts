import "dotenv/config";
import { defineConfig } from "prisma/config";

// The CLI (migrations) uses the direct, non-pooled connection when available;
// the application runtime uses the pooled DATABASE_URL via the pg driver adapter.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL ?? "",
  },
});
