/// <reference lib="webworker" />
import { ChunkBuilder, type ChunkRequest } from './terrainChunk';
import { RoadTrim, trimChunk } from './roadTrim';
import { TerrainField, type FieldInput } from './terrainField';

type InMsg = { type: 'init'; input: FieldInput } | { type: 'chunk'; req: ChunkRequest };

let builder: ChunkBuilder | null = null;
let trim: RoadTrim | null = null;
const pending: ChunkRequest[] = [];

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    const field = new TerrainField(msg.input);
    builder = new ChunkBuilder(field, msg.input.seed);
    trim = msg.input.trim ? new RoadTrim(msg.input.trim) : null;
    ctx.postMessage({ type: 'ready' });
    while (pending.length) run(pending.shift()!);
  } else if (msg.type === 'chunk') {
    if (!builder) pending.push(msg.req);
    else run(msg.req);
  }
};

function run(req: ChunkRequest) {
  const res = builder!.build(req);
  if (trim) trimChunk(trim, res, req);
  ctx.postMessage({ type: 'chunk', res }, [
    res.positions.buffer,
    res.normals.buffer,
    res.colors.buffer,
    res.props.buffer,
    res.propTints.buffer,
  ]);
}
