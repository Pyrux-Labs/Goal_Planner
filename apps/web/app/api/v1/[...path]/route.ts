import { handleRest } from "@/lib/api/rest";

type Ctx = RouteContext<"/api/v1/[...path]">;
const segments = async (ctx: Ctx) => (await ctx.params).path;

export async function GET(request: Request, ctx: Ctx) {
  return handleRest(request, "GET", await segments(ctx));
}
export async function POST(request: Request, ctx: Ctx) {
  return handleRest(request, "POST", await segments(ctx));
}
export async function PATCH(request: Request, ctx: Ctx) {
  return handleRest(request, "PATCH", await segments(ctx));
}
export async function DELETE(request: Request, ctx: Ctx) {
  return handleRest(request, "DELETE", await segments(ctx));
}
