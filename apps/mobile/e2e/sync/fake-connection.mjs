/**
 * A connection that the played app has open, and goes on with in its next run, as a real one does.
 * It stands at the path that is given, until the other end of the road or the app is gone.
 */
import { rmSync } from 'node:fs';
import { connect, createServer } from 'node:net';

const [port, place] = process.argv.slice(2);
const gone = () => {
  rmSync(place, { force: true });
  process.exit();
};
const road = connect(Number(port), '127.0.0.1').on('error', gone).on('close', gone);
road.on('connect', () => {
  createServer((run) => {
    run.on('error', () => undefined);
    run.pipe(road, { end: false });
    road.pipe(run);
  }).listen(place);
});
