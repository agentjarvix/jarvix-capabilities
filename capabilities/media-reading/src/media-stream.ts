/** Encode bytes without retaining the complete media in memory. */
export async function* streamBase64Json(
  chunks: AsyncIterable<Uint8Array>,
  prefix: string,
  suffix: string,
): AsyncGenerator<string>
{
  yield prefix;
  let carry = Buffer.alloc(0);
  for await (const chunk of chunks)
  {
    let offset = 0;
    if (carry.length > 0)
    {
      const needed = Math.min(3 - carry.length, chunk.length);
      carry = Buffer.concat([carry, chunk.subarray(0, needed)]);
      offset = needed;
      if (carry.length === 3)
      {
        yield carry.toString("base64");
        carry = Buffer.alloc(0);
      }
    }
    const length = Math.floor((chunk.length - offset) / 3) * 3;
    if (length > 0) yield Buffer.from(chunk.buffer, chunk.byteOffset + offset, length).toString("base64");
    offset += length;
    if (offset < chunk.length) carry = Buffer.from(chunk.subarray(offset));
  }
  if (carry.length > 0) yield carry.toString("base64");
  yield suffix;
}
