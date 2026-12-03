import {
  getSessionCookieName,
  getSessionCookieOptions,
} from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { invokeLLM } from "./_core/llm";
import { z } from "zod";

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(getSessionCookieName(ctx.req), {
        ...cookieOptions,
        maxAge: -1,
      });
      return {
        success: true,
      } as const;
    }),
  }),

  textLab: router({
    transform: publicProcedure
      .input(
        z.object({
          operation: z.enum(["rewrite", "fix"]),
          source: z.string().min(1).max(20000),
          instruction: z.string().max(1000).optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const operationLabel = input.operation === "rewrite" ? "rewrite" : "fix and clean up";
        const instruction = input.instruction?.trim() || "Keep the meaning, improve clarity, and preserve useful details.";

        try {
          const response = await invokeLLM({
            messages: [
              {
                role: "system",
                content:
                  "You are a precise workplace writing assistant. Return only the transformed text, with no preamble, explanation, or markdown fences. Do not invent facts.",
              },
              {
                role: "user",
                content: `Perform this operation: ${operationLabel}. Additional direction: ${instruction}\n\nSource text:\n${input.source}`,
              },
            ],
            maxTokens: 4000,
          });

          const content = response.choices[0]?.message?.content;
          const output = typeof content === "string" ? content.trim() : "";
          if (output) return { output, source: "ai" as const };
        } catch (error) {
          console.warn("Text Lab LLM transform unavailable; using local fallback", error);
        }

        const fallback = input.operation === "fix"
          ? input.source.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
          : input.source.trim();
        return { output: fallback, source: "local" as const };
      }),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
