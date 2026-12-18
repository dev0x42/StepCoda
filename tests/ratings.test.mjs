import { compareRatings, personalEstimate } from "../app/src/personal.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { chartKey, demands, openRatings, readRatings } from "../app/src/ratings.ts";
import { estimateDifficulty } from "../app/src/difficulty.ts";
import { charts, song } from "../app/src/song.ts";

const chart = charts[0], grid = song.timing;
const result = estimateDifficulty(chart, grid);
const row = {
  scale: "classic", song: "a".repeat(64), chart: await chartKey(chart, grid),
  rating: 5.2, challenges: ["speed"], reference: result.estimate,
  demands: demands(result.stats),
};

test("rating identity uses panels, holds and timing, independent of order or labels", async () => {
  assert.equal(await chartKey({meter:9,notes:[...chart.notes].reverse()},grid),row.chart);
  assert.notEqual(await chartKey(chart,{...grid,beatZero:0}),row.chart);
  const edited = structuredClone(chart);
  edited.notes.find(n=>n.endBeat).endBeat += 0.25;
  assert.notEqual(await chartKey(edited,grid),row.chart);
});

test("ratings replace a prior vote, preserve both scales and omit extra fields", () => {
  const data = new Map();
  const storage = () => ({
    getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),
  });
  const profile = openRatings(storage);
  profile.record(row);
  profile.record({...row, scale:"modern",rating:15});
  profile.record({...row, rating:6, title:"Private", demands:{...row.demands,path:"Private"}});
  const restored = openRatings(storage);
  assert.equal(restored.rows.length,2);
  assert.deepEqual(restored.rows.map(r=>r.rating),[15,6]);
  assert.doesNotMatch(restored.serialize(), /Private|note|path/);
  assert.throws(()=>readRatings(restored.serialize().replace('"rating":6','"rating":17')));
  assert.throws(()=>profile.record({...row,scale:"other"}));
  assert.throws(()=>profile.record({...row,challenges:["bad"]}));
  restored.reset();
  assert.deepEqual(openRatings(storage).rows,[]);
});

test("blocked storage keeps feedback in memory and still allows export and reset", () => {
  const storage = () => ({getItem(){throw Error()},removeItem(){throw Error()}});
  const p = openRatings(storage);
  p.record(row);
  assert.match(p.notice,/tab/);
  assert.deepEqual(readRatings(p.serialize()),[row]);
  p.reset();
  assert.deepEqual(p.rows,[]);
});

function example(i, extra = {}) {
  return { ...row, song: i.toString(16).padStart(64,"0"), reference: 6, rating: 7, ...extra };
}

test("sparse feedback stays on the reference and never learns from the current recording", () => {
  const ratings = [example(1), example(2), example(3)];
  const sameSong = example(3, {chart:"c".repeat(64),rating:1});
  assert.deepEqual(personalEstimate([...ratings,sameSong],example(3)),{songs:2});
  assert.deepEqual(personalEstimate(ratings,example(0,{scale:"modern"})),{songs:0});
  const unseen = personalEstimate(ratings,example(0));
  assert.equal(unseen.estimate,6.5);
  assert.match(unseen.confidence,/Limited/);
  assert.deepEqual(personalEstimate([...ratings,example(0,{rating:1})],example(0)),unseen);
  assert.deepEqual(personalEstimate([...ratings,...Array(50).fill(example(1))],example(0)),unseen);
});

test("feedback weights similar demands without using the held-out rating or meter", () => {
  const target = example(0);
  for (const challenge of ["stamina","technique","speed"]) {
    const training = Array.from({length:10},(_,i)=>example(i+1,{
      rating:8, challenges:[challenge], demands:{...row.demands,[challenge]:20},
    }));
    const near = personalEstimate(training,{...target,demands:{...target.demands,[challenge]:20}});
    const far = personalEstimate(training,{...target,demands:{...target.demands,[challenge]:0}});
    assert.ok(near.estimate > far.estimate);
    assert.match(near.confidence,/Moderate/);
    assert.equal(personalEstimate(training,{...target,rating:1,meter:1}).estimate,
      personalEstimate(training,target).estimate);
  }
  assert.match(personalEstimate([example(1),example(2,{rating:4}),example(3)],target).confidence,/vary/);
  const high = [1,2,3].map(i=>example(i,{scale:"modern",reference:12,rating:19}));
  assert.equal(personalEstimate(high,example(0,{scale:"modern",reference:12})).estimate,13);
});

test("error comparison holds out whole songs and scores each scale separately", () => {
  const classic = [1,2,3,4].flatMap(i=>[example(i),example(i,{chart:"d".repeat(64)})]);
  const modern = [1,2,3,4].map(i=>example(i,{scale:"modern",rating:4}));
  const mixed = [...classic,...modern];
  assert.deepEqual(compareRatings(mixed,"classic"),
    {songs:4,charts:8,referenceMAE:1,personalMAE:0.5});
  assert.deepEqual(compareRatings(mixed,"modern"),
    {songs:4,charts:4,referenceMAE:2,personalMAE:1});
  assert.equal(compareRatings(mixed.slice(2),"classic"),undefined);
  const conflicting = [1,2,3,4].map(i=>example(i,{rating:i%2 ? 5 : 7}));
  const error = compareRatings(conflicting,"classic");
  assert.ok(error.personalMAE > error.referenceMAE);
});
