import { changeNotes } from "../app/src/edit.ts";
import { checkRecording } from "../app/src/recording.ts";
import { createShare, readShare } from "../app/src/share.ts";
import { fingerprint } from "../app/src/project.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readScore, importProject } from "../app/src/simfile.ts";
import { readZip } from "../app/src/readZip.ts";
import { packSong, serializeSSC, localSong } from "../app/src/export.ts";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import { inferFootwork } from "../app/src/inspection.ts";

const sm = `#TITLE:Test;
#ARTIST:Artist;
#MUSIC:test.mp3;
#OFFSET:0.125;
#BPMS:0=120,4=150;
#STOPS:;
#NOTES:
 dance-single:
 my chart:
 Medium:
 7:
 0,0,0,0,0:
 0000
 1111
 2000
 0010
 , // second bar
 0001
 3000
 0110
 0000
;`;
const source = {name:"test.mp3",sha256:"a".repeat(64),duration:16};
const events = charts => charts.map(c => c.notes.map(({beat,lane,endBeat}) =>
  [beat,lane,endBeat]).sort((a,b) => a[0]-b[0] || a[1]-b[1]));

test("SM and SSC preserve signed offset, BPM, simultaneous panels and a crossing hold", () => {
  const score = readScore(sm);
  assert.equal(score.rating, undefined);
  assert.equal(score.timing.beatZero, -0.125);
  assert.equal(score.charts[0].notes[4].endBeat, 5);
  assert.throws(() => importProject({score, scale:"classic"}, {...source,duration:1}), /outside/);
  for (const scale of ["classic","modern"]) {
    const project = importProject({score, scale}, source);
    assert.equal(project.accepted.scale ?? "classic", scale);
    const charts = project.accepted.charts.map(c => ({...c,scale}));
    const restored = readScore(serializeSSC(charts, localSong("test.mp3",project.accepted.grid)));
    assert.deepEqual(events(restored.charts), events(score.charts));
    assert.deepEqual(restored.timing, score.timing);
    assert.deepEqual(events(importProject({score:restored,scale},source).accepted.charts),events(score.charts));
    assert.deepEqual(score.charts[0].notes, inferFootwork(score.charts[0].notes).map(({foot,...n})=>n));
  }
  assert.equal(readScore(sm.replace(" 7:", " 13:")).rating, "modern");
  const zip = zipSync({"Song/a.sm":strToU8(sm),"Song/test.mp3":new Uint8Array([1])});
  assert.deepEqual(readZip(zip).charts, score.charts);
});

test("unsupported SM and SSC data is reported without partial import", () => {
  for (const [from, to, reason] of [
    ["1111","1M11",/Unsupported row/],["2000","4000",/Unsupported row/],
    ["3000","0000",/unfinished/],["4=150","4=-2",/timing/],
    ["dance-single","dance-double",/dance-double/],
    ["test.mp3","../test.mp3",/folders/],
  ]) assert.throws(()=>readScore(sm.replace(from,to)),reason);
  for (const name of ["STOPS","WARPS","DELAYS","FAKES","TIMESIGNATURES","SPEEDS","SCROLLS"])
    assert.throws(()=>readScore(sm.replace("#STOPS:;", "#"+name+":1=2;")),new RegExp(name));
  const ssc = serializeSSC(readScore(sm).charts);
  assert.throws(()=>readScore(ssc.replace("#METER:", "#BPMS:0=150;#METER:")),/chart-specific/);
  assert.throws(()=>readScore(sm+sm.slice(sm.indexOf("#NOTES"))), /Duplicate/);
});

test("OGG and WAV tags, headers, file names and unmodified ZIP bytes agree", () => {
  for (const [type, header] of [["OGG", "OggS"], ["WAV", "RIFF1234WAVE"]]) {
    const name = "Title - Artist." + type;
    const bytes = strToU8(header);
    checkRecording(name, bytes.buffer);
    assert.throws(() => checkRecording(name, strToU8("ID3").buffer), /recognize/);
    const score = readScore(sm.replace("test.mp3", name));
    const song = localSong(name,score.timing);
    assert.equal(song.title, "Title");
    assert.equal(song.artist, "Artist");
    const reopened = readZip(packSong(score.charts, bytes, song));
    assert.equal(reopened.music, "music." + type.toLowerCase());
    assert.deepEqual(reopened.audio, bytes);
    assert.equal(reopened.rating, "classic");
  }
});

test("sharing only includes accepted charts and a fingerprint unless audio is selected", async () => {
  const score = readScore(sm);
  const data = strToU8("ID3 private recording");
  const audio = new File([data],"secret.mp3");
  const sha256 = await fingerprint(data.buffer);
  const project = importProject({score,scale:"modern"},{...source,sha256,name:"/Users/private/secret.mp3"});
  project.visuals = {banner:{name:"secret.png", file:audio},video:{name:"secret.mp4"}};
  project.bookmarks = [{name:"secret notes"}];
  project.exportPercent = 110;
  const shared = await createShare(project);
  const files = unzipSync(shared);
  assert.deepEqual(Object.keys(files).sort(),["chart.ssc","share.json"]);
  for (const entry of Object.values(files))
    assert.doesNotMatch(strFromU8(entry), /secret|private|Users|file:|#BANNER|#BACKGROUND|#BGCHANGES|110%/);
  const restored = readShare(shared);
  assert.equal(restored.audio, undefined);
  assert.equal(restored.sha256,sha256);
  assert.equal(restored.score.rating,"modern");
  assert.deepEqual(restored.score.timing,score.timing);
  assert.deepEqual(events(restored.score.charts), events(score.charts));
  const withAudio = readShare(await createShare(project,audio));
  assert.deepEqual(withAudio.audio,data);
  await assert.rejects(()=>createShare(project,new File(["wrong"],"secret.mp3")),/original/);
  for (const extra of [{"share.json":strToU8("{}")},{"music.wav":data},{"../hidden":data}])
    assert.throws(()=>readShare(zipSync({...files,...extra})),/sharing file/);
});

test("moving an imported triplet hold keeps its duration to the exact SSC row", () => {
  const rows = ["0000","2000","0000","3000", ...Array(8).fill("0000")];
  const score = readScore(sm.slice(0,sm.indexOf(" 0000")) + rows.join(" ") + ";");
  const p = importProject({score,scale:"classic"},source);
  const chart = p.accepted.charts[0];
  const { notes } = changeNotes(chart.notes,score.timing,16,chart.notes[0],{beat:2,lane:2});
  const result = readScore(serializeSSC([{...chart,notes}]));
  assert.deepEqual(result.charts[0].notes,[{beat:2,lane:2,endBeat:8/3}]);
});
