import { z } from "zod";

export const judgingParameters = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      description: z.string().trim().min(1).max(1000),
      weight: z.number().int().min(0).max(100),
    }),
  )
  .max(20)
  .refine(
    (rows) =>
      !rows.length ||
      rows.reduce((total, row) => total + row.weight, 0) === 100,
    "Parameter weights must total 100 points.",
  );
export type JudgingParameter = z.infer<typeof judgingParameters>[number];

const marker =
  "\n\nJudging parameters (these scoring weights override earlier weights; total 100 points; assess transcript evidence only):\n";

export function composePrompt(text: string, parameters: JudgingParameter[]) {
  const rows = judgingParameters.parse(parameters);
  return rows.length
    ? `${text.trim()}${marker}${JSON.stringify(rows, null, 2)}`
    : text.trim();
}

export function splitPrompt(text: string): {
  text: string;
  parameters: JudgingParameter[];
} {
  const index = text.lastIndexOf(marker);
  if (index >= 0) {
    try {
      return {
        text: text.slice(0, index),
        parameters: judgingParameters.parse(
          JSON.parse(text.slice(index + marker.length)),
        ),
      };
    } catch {
      // Keep malformed or manually edited legacy content intact in the editor.
    }
  }
  return { text, parameters: [] };
}
