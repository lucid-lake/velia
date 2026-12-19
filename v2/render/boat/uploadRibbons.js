// Rigging and telltales share this upload path. Each set owns its buffers.
// The counts passed to writeBuffer are typed array elements, not byte offsets.
export function uploadRibbons(queue, buffers, data) {
  const n = data.points * 2;
  queue.writeBuffer(buffers.pos, 0, data.position, 0, n * 3);
  queue.writeBuffer(buffers.oth, 0, data.other, 0, n * 3);
  queue.writeBuffer(buffers.diam, 0, data.diam, 0, n);
  queue.writeBuffer(buffers.col, 0, data.color, 0, n * 3);
  if (data.topologyChanged) {
    queue.writeBuffer(buffers.side, 0, data.side, 0, n);
    queue.writeBuffer(buffers.idx, 0, data.index, 0, data.indices);
  }
}
