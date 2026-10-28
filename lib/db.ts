import { PrismaClient } from "@prisma/client";

const globalDatabase = globalThis as unknown as { lokerbaliDb?: PrismaClient };
export const db = globalDatabase.lokerbaliDb ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalDatabase.lokerbaliDb = db;
