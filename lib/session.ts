import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "./db";

export async function currentUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  return user && user.emailVerifiedAt && !user.suspendedAt && !user.closedAt
    ? user
    : null;
}
export async function requireUser(role?: "ADMIN" | "EMPLOYER") {
  const user = await currentUser();
  if (!user) redirect("/masuk");
  if (role && user.role !== role)
    redirect(user.role === "ADMIN" ? "/admin" : "/dashboard");
  return user;
}
