import { z } from "zod";

export const ReorderItemSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["todo", "in_progress", "done"]),
  position: z.number().int().min(0),
});

export const ReorderPayloadSchema = z.array(ReorderItemSchema).min(1);

export type ReorderItem = z.infer<typeof ReorderItemSchema>;
export type ReorderPayload = z.infer<typeof ReorderPayloadSchema>;

