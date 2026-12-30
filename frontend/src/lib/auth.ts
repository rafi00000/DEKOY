import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/mongodb";
import { AdminModel } from "@/models/Admin";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/admin/login",
  },
  providers: [
    Credentials({
      name: "Admin Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;

        // Primary path: separate Express backend API
        if (isBackendApiConfigured()) {
          try {
            const res = await fetch(`${getBackendApiUrl()}/admin/login`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                email: parsed.data.email.toLowerCase().trim(),
                password: parsed.data.password,
              }),
              cache: "no-store",
            });
            if (!res.ok) return null;
            const data = (await res.json()) as {
              token: string;
              admin: { id: string; email: string; name: string };
            };
            if (!data.token || !data.admin) return null;
            return {
              id: data.admin.id,
              email: data.admin.email,
              name: data.admin.name,
              role: "admin",
              backendToken: data.token,
            };
          } catch {
            return null;
          }
        }

        // Fallback path if MONGODB_URI is set directly on frontend
        if (!isDatabaseConfigured()) return null;
        await connectToDatabase();
        const admin = await AdminModel.findOne({
          email: parsed.data.email.toLowerCase().trim(),
          isActive: true,
        });
        if (!admin) return null;
        const valid = await bcrypt.compare(parsed.data.password, admin.passwordHash);
        if (!valid) return null;

        return {
          id: admin._id.toString(),
          email: admin.email,
          name: admin.name,
          role: "admin",
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = "admin";
        token.sub = user.id;
        const withToken = user as { backendToken?: string };
        if (withToken.backendToken) {
          token.backendToken = withToken.backendToken;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        (session.user as { role?: string }).role =
          typeof token.role === "string" ? token.role : "admin";
        if (typeof token.backendToken === "string") {
          (session.user as { backendToken?: string }).backendToken =
            token.backendToken;
        }
      }
      return session;
    },
  },
});

export async function requireAdmin() {
  const session = await auth();
  const user = session?.user as
    | { id?: string; email?: string | null; name?: string | null; role?: string; backendToken?: string }
    | undefined;
  if (!user?.id || user.role !== "admin") {
    return null;
  }
  return {
    id: user.id,
    email: user.email ?? "",
    name: user.name ?? "",
    backendToken: user.backendToken,
  };
}
