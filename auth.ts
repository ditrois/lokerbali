import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { db } from "./lib/db";
import { authenticateAccount } from "./lib/accounts";
import { rateLimit } from "./lib/security";
import { requestIdentity } from "./lib/http";

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/masuk" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(credentials, request) {
        try {
          await rateLimit(
            db,
            "auth-provider-ip",
            requestIdentity(request),
            40,
            15 * 60_000,
          );
          return await authenticateAccount(db, credentials);
        } catch {
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.sessionVersion = (
          user as { sessionVersion?: number }
        ).sessionVersion;
      }
      return token;
    },
    async session({ session, token }) {
      const user = token.sub
        ? await db.user.findUnique({
            where: { id: token.sub },
            select: {
              id: true,
              sessionVersion: true,
              emailVerifiedAt: true,
              suspendedAt: true,
              closedAt: true,
            },
          })
        : null;
      session.user.id =
        user &&
        user.emailVerifiedAt &&
        !user.suspendedAt &&
        !user.closedAt &&
        user.sessionVersion === token.sessionVersion
          ? user.id
          : "";
      return session;
    },
  },
  logger: {
    error() {
      console.error(JSON.stringify({ event: "auth.request.failed" }));
    },
  },
});
