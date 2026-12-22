import { z } from "zod";

// Base schema for common HN item fields
const baseHnItemSchema = z.object({
  id: z
    .number("Item ID must be a number")
    .int("Item ID must be an integer")
    .positive("Item ID must be positive"),

  time: z
    .number("Timestamp must be a number")
    .int("Timestamp must be an integer")
    .min(0, "Timestamp must be non-negative"),

  by: z
    .string("Author name must be a string")
    .min(1, "Author name cannot be empty"),

  type: z
    .string("Item type must be a string")
    .min(1, "Item type cannot be empty"),

  lastUpdated: z
    .number("Last updated timestamp must be a number")
    .int("Last updated timestamp must be an integer")
    .min(0, "Last updated timestamp must be non-negative"),
});

// Schema for HnItem (main story/item schema)
const hnItemSchema = baseHnItemSchema.extend({
  title: z
    .string("Story title must be a string")
    .min(1, "Story title cannot be empty"),

  score: z
    .number("Story score must be a number")
    .int("Story score must be an integer")
    .min(0, "Story score must be non-negative"),

  descendants: z
    .number()
    .int("Descendants count must be an integer")
    .min(0, "Descendants count must be non-negative")
    .optional(),

  url: z.string().url("URL must be a valid URL").optional(),

  text: z.string().optional(),

  kidsObj: z.array(z.any()).optional(), // Simplified to avoid circular reference issues
});

// Check a story before saving it for offline reading.
export function validateHnItem(data: unknown) {
  const result = hnItemSchema.safeParse(data);
  if (result.success) {
    return { success: true as const };
  }
  const error = result.error.issues
    .map((issue) => `${issue.message} at ${issue.path.join(".")}`)
    .join("\n");
  return { success: false as const, error };
}
