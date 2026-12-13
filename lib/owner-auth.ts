// GitHub OAuth 2.0 + an encrypted, HTTP-only JWT session. No database is needed.
// This file is server-only; never import it into client components.
import "server-only";
import GitHubProvider from "next-auth/providers/github";
import type { NextAuthOptions } from "next-auth";

// Immutable public GitHub account ID for the already-connected repository owner.
// Do not authorize by editable GitHub display name or email address.
const OWNER_GITHUB_ID = "284662536";

export function isOwnerAuthConfigured() {
  return Boolean(
    process.env.ADMIN_GITHUB_CLIENT_ID &&
    process.env.ADMIN_GITHUB_CLIENT_SECRET &&
    process.env.NEXTAUTH_SECRET &&
    process.env.NEXTAUTH_SECRET.length >= 32,
  );
}

export function isOwnerGitHubIdentity(provider?: string, providerAccountId?: string) {
  return provider === "github" && providerAccountId === OWNER_GITHUB_ID;
}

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
        token.ownerGitHubId = isOwnerGitHubIdentity(
          account.provider,
          account.providerAccountId,
        ) ? OWNER_GITHUB_ID : undefined;
      }
      return token;
    },
    async session({ session, token }) {
      // A valid session must have both the signed owner claim and matching subject.
      // Do not trust user-supplied email, query parameters, or client-side state.
      (session as typeof session & { ownerAuthenticated?: boolean }).ownerAuthenticated =
        isOwnerAuthConfigured() &&
        token.sub === OWNER_GITHUB_ID &&
        token.ownerGitHubId === OWNER_GITHUB_ID;
      return session;
    },
  },
};
