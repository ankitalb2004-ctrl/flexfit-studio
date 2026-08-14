import { z } from "zod";
import { cookies } from "next/headers";
import { router, publicProcedure, protectedProcedure, SESSION_COOKIE } from "../trpc";
import { authService } from "../services/auth-service";

export const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user),

  login: publicProcedure
    .input(z.object({ email: z.string().email(), password: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const { user, token, expiresAt } = await authService.login(ctx.db, input);

      const store = await cookies();
      store.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        expires: expiresAt,
      });

      return { id: user.id, name: user.name, role: user.role };
    }),

  register: publicProcedure
    .input(
      z.object({
        email: z.string().email(),
        password: z.string().min(6),
        name: z.string().min(1),
        phone: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return authService.register(ctx.db, input);
    }),

  logout: protectedProcedure.mutation(async ({ ctx }) => {
    await authService.logout(ctx.db, ctx.token);
    const store = await cookies();
    store.delete(SESSION_COOKIE);
    return { ok: true };
  }),
});
