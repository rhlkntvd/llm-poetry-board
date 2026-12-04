import { handleCron } from "../../../../lib/cron";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(
  request: Request,
  context: { params: Promise<{ job: string }> },
) {
  return handleCron(request, (await context.params).job);
}

// Next otherwise implements HEAD by invoking GET.
export function HEAD() {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}
