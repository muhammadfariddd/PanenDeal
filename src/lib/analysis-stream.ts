import { type OnProgress, streamType } from "./progress";

// Only the final result acknowledges a successful save. A disconnect must never
// replay the mutation or interrupt a save already in progress.
export function analysisResponse<T>(
  req: Request,
  run: (notify?: OnProgress) => Promise<T>,
  failure: (error: unknown) => Response,
): Promise<Response> {
  if (req.headers.get("accept") !== streamType)
    return run().then((result) => Response.json(result));
  const encoder = new TextEncoder();
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      function emit(event: unknown) {
        if (!closed)
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      void run((progress) => emit({ type: "progress", progress }))
        .then((result) => emit({ type: "result", result }))
        .catch(async (error) => {
          const reply = failure(error);
          const { error: message } = await reply.json();
          emit({ type: "error", status: reply.status, message });
        })
        .finally(() => {
          if (!closed) controller.close();
        });
    },
    cancel() {
      closed = true;
    },
  });
  return Promise.resolve(
    new Response(body, {
      headers: {
        "Content-Type": streamType + "; charset=utf-8",
        "Cache-Control": "private, no-store, no-transform",
        "X-Content-Type-Options": "nosniff",
        Vary: "Accept",
      },
    }),
  );
}
