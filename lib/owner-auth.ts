import "server-only";
import GitHubProvider from "next-auth/providers/github";
import type { NextAuthOptions, Session } from "next-auth";
import {
  OWNER_GITHUB_ID, isOwnerAuthConfigured, isOwnerGitHubIdentity,
} from "./owner-auth-policy";

// Server-side OAuth provider credentials and encrypted HTTP-only JWT cookies.
// Never use next-auth withAuth middleware: all private pages check sessions in
// their server components. Unauthenticated requests never render Room.
export const ownerAuthOptions: NextAuthOptions = {
  providers: [
    GitHubProvider({
      clientId: process.env.ADMIN_GITHUB_CLIENT_ID ?? "",
      clientSecret: process.env.ADMIN_GITHUB_CLIENT_SECRET ?? "",
      authorization: { params: { scope: "read:user" } },
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  debug: false,
  session: { strategy: "jwt", maxAge: 60 * 60 * 4 },
  jwt: { maxAge: 60 * 60 * 4 },
  callbacks: {
    async signIn({ account }) {
      return (
        isOwnerAuthConfigured() &&
        isOwnerGitHubIdentity(account?.provider, account?.providerAccountId)
      );
    },
    async jwt({ token, account }) {
      if (account) {
        token.ownerGitHubId = isOwnerGitHubIdentity(account.provider, account.providerAccountId)
          ? OWNER_GITHUB_ID : undefined;
      }
      return token;
    },
    async session({ session, token }) {
      // Both claims come from the server-verified OAuth identity and encrypted
      // JWT. Do not authorize by editable email, username, or client input.
      (session as Session & { ownerAuthenticated?: boolean }).ownerAuthenticated =
        isOwnerAuthConfigured() &&
        token.sub === OWNER_GITHUB_ID &&
        token.ownerGitHubId === OWNER_GITHUB_ID;
      // NextAuth strips session.expires in server components. Keep the
      // verified JWT deadline so an open tab cannot outlive its cookie.
      if (typeof token.exp === "number")
        Object.assign(session, { ownerExpiresAt: token.exp * 1000 });
      return session;
    },
  },
};

export function isOwnerSession(session: Session | null) {
  return !!session &&
    (session as Session & { ownerAuthenticated?: boolean }).ownerAuthenticated === true;
}
