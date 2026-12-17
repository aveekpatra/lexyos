import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { createTools } from "@/lib/ai/tools";
import { AGENT_INSTRUCTIONS } from "@/lib/ai/agent-instructions";

/**
 * The Lexyos tools for the signed-in user, as the Mac app's local `lexyos`
 * command reaches them: the app forwards each request here with its own Clerk
 * session token, so agents on the Mac need no key of their own.
 *
 *   GET  -> { instructions, tools: [{ name, description, inputSchema }] }
 *   POST { name, arguments } -> { result }
 */

export const maxDuration = 60;

async function toolsForCaller() {
  const { userId, getToken } = await auth();
  if (!userId) return null;
  const token = await getToken({ template: "convex" });
  if (!token) return null;
  return createTools(token);
}

const unauthorised = () => Response.json({ error: "Not signed in" }, { status: 401 });

export async function GET() {
  const tools = await toolsForCaller();
  if (!tools) return unauthorised();
  const list = Object.entries(tools).map(([name, def]) => ({
    name,
    description: def.description as string,
    inputSchema: z.toJSONSchema(def.inputSchema, { io: "input", unrepresentable: "any" }),
  }));
  return Response.json({ instructions: AGENT_INSTRUCTIONS, tools: list });
}

export async function POST(req: Request) {
  const tools = await toolsForCaller();
  if (!tools) return unauthorised();
  const body = (await req.json().catch(() => null)) as { name?: unknown; arguments?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name : "";
  const tool = tools[name];
  if (!tool) return Response.json({ error: `Unknown tool: ${name || "(none)"}` }, { status: 404 });
  const parsed = (tool.inputSchema as z.ZodType).safeParse(body?.arguments ?? {});
  if (!parsed.success) return Response.json({ error: `Invalid arguments for ${name}:\n${z.prettifyError(parsed.error)}` }, { status: 400 });
  const result = await tool.execute(parsed.data);
  return Response.json({ result });
}
