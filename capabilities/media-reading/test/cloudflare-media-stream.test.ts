import { expect, it, vi } from "vitest";
import { streamBase64Json } from "../src/media-stream.ts";

it("encodes JSON incrementally across arbitrary input boundaries", async () =>
{
  for (const size of [0, 1, 2, 3, 4, 5, 10, 4097])
  {
    const bytes = Uint8Array.from({ length: size }, (_, index) => index % 256);
    for (const chunkSize of [1, 2, 3, 4, 17, 1024])
    {
      async function* chunks()
      {
        await Promise.resolve();
        for (let index = 0; index < bytes.length; index += chunkSize)
        {
          yield bytes.subarray(index, index + chunkSize);
        }
      }
      let json = "";
      for await (const chunk of streamBase64Json(chunks(), "{\"audio\":\"", "\"}")) json += chunk;
      expect(JSON.parse(json)).toEqual({ audio: Buffer.from(bytes).toString("base64") });
    }
  }
});

it("reads only on demand and closes its input on cancellation", async () =>
{
  const read = vi.fn();
  const close = vi.fn();
  async function* chunks()
  {
    await Promise.resolve();
    try
    {
      read();
      yield new Uint8Array([1, 2, 3]);
      read();
      yield new Uint8Array([4, 5, 6]);
    }
    finally
    {
      close();
    }
  }
  const output = streamBase64Json(chunks(), "{\"audio\":\"", "\"}");
  expect((await output.next()).value).toBe("{\"audio\":\"");
  expect(read).not.toHaveBeenCalled();
  expect((await output.next()).value).toBe("AQID");
  expect(read).toHaveBeenCalledOnce();
  await output.return(undefined);
  expect(close).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledOnce();
});

it("propagates a failed media stream instead of completing the request", async () =>
{
  async function* chunks(): AsyncGenerator<Uint8Array>
  {
    await Promise.resolve();
    yield new Uint8Array([1, 2, 3]);
    throw new Error("media transfer failed");
  }
  const output = streamBase64Json(chunks(), "{\"audio\":\"", "\"}");
  expect((await output.next()).value).toBe("{\"audio\":\"");
  expect((await output.next()).value).toBe("AQID");
  await expect(output.next()).rejects.toThrow("media transfer failed");
});
