export class BodyTooLarge extends Error {}

/** Reads a form, and stops as soon as the body passes the limit, whatever length was claimed. */
export async function readForm(request: Request, maxBytes: number): Promise<FormData> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw new BodyTooLarge();
  let size = 0;
  const counted = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > maxBytes) controller.error(new BodyTooLarge());
        else controller.enqueue(chunk);
      },
    }),
  );
  const type = request.headers.get("content-type") ?? "";
  try {
    return await new Response(counted ?? null, { headers: { "Content-Type": type } }).formData();
  } catch (error) {
    throw size > maxBytes ? new BodyTooLarge() : error;
  }
}
