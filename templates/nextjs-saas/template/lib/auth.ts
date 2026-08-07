import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
// #if auth == github
import GitHub from "next-auth/providers/github";
// #endif
// #if auth == google
import Google from "next-auth/providers/google";
// #endif
// #if auth == email
import Nodemailer from "next-auth/providers/nodemailer";
// #endif
import { prisma } from "./prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  providers: [
    // #if auth == github
    GitHub,
    // #endif
    // #if auth == google
    Google,
    // #endif
    // #if auth == email
    Nodemailer({
      server: process.env.EMAIL_SERVER,
      from: process.env.EMAIL_FROM,
    }),
    // #endif
  ],
  pages: {
    signIn: "/login",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isOnDashboard = nextUrl.pathname.startsWith("/dashboard");
      if (isOnDashboard) return isLoggedIn;
      return true;
    },
  },
});
