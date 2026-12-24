// Runs jobs of a bundled test on worker threads. The bundle starts itself again as a worker, so one file holds both sides.
import { isMainThread, parentPort, Worker } from 'node:worker_threads';

/** Worker side: answers jobs until the pool is closed. Returns false on the main thread. */
export function serve<J, R>(work: (job: J) => R): boolean {
    if (isMainThread || !parentPort) return false;
    const port = parentPort;
    port.on('message', (m: { i: number; job: J }) => { try { port.postMessage({ i: m.i, r: work(m.job) }); } catch (e) { port.postMessage({ i: m.i, e: String((e as Error).stack || e) }); } });
    return true;
}

/** Main side: results come back in job order, whatever order they finish in. */
export function runAll<J, R>(file: string, jobs: J[], workers: number, tick?: (done: number) => void): Promise<R[]> {
    return new Promise((resolve, reject) => {
        const out: R[] = new Array(jobs.length), pool: Worker[] = [];
        let next = 0, done = 0;
        const end = (e?: unknown) => { pool.forEach((w) => w.terminate()); if (e) reject(e); else resolve(out); };
        if (!jobs.length) { resolve(out); return; }
        for (let k = 0; k < Math.min(workers, jobs.length); k++) {
            const w = new Worker(file);
            const feed = () => { if (next < jobs.length) { w.postMessage({ i: next, job: jobs[next] }); next++; } };
            w.on('message', (m: { i: number; r: R; e?: string }) => { if (m.e) { end(new Error(m.e)); return; } out[m.i] = m.r; done++; if (tick) tick(done); if (done === jobs.length) end(); else feed(); });
            w.on('error', end);
            pool.push(w);
            feed();
        }
    });
}

/** --name value, or the default. */
export function arg(name: string, d: string): string { const i = process.argv.indexOf('--' + name); return i < 0 ? d : process.argv[i + 1] || d; }
export const flag = (name: string) => process.argv.indexOf('--' + name) >= 0;
