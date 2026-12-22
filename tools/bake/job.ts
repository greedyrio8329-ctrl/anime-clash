import { parentPort, workerData } from 'node:worker_threads';
import { bakeClip, type BakedFrame } from './lib/clip.ts';
import { roster } from './roster.ts';

/** Worker: bakes the clips it is sent and posts each one back. */
export interface JobInput {
  who: string;
  clip: string;
}
export interface JobOutput extends JobInput {
  frames: BakedFrame[];
}

if (parentPort && workerData === 'bake') {
  const port = parentPort;
  port.on('message', (job: JobInput) => {
    const entry = roster.find((r) => r.model.id === job.who)!;
    const frames = bakeClip(entry.model, entry.clips.find((c) => c.id === job.clip)!);
    port.postMessage({ ...job, frames } satisfies JobOutput);
  });
}
