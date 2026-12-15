import test from "node:test";
import assert from "node:assert/strict";
import {parseBookMetadata} from "../app/ja/kanri-demo/visual/batch/book-metadata-import.ts";

const record = (number, id = "MS-CS-001") => ({
  book_image: "IMG_" + number, cms_work_id_candidate: id,
  fruit_name_ja: "果物", fruit_name_en: "Fruit",
  cultivar_name_ja: "", cultivar_name_en: "",
  scientific_name_exactly_as_book: "Prunus armeniaca L.",
  scientific_name_typographic_runs: [
    {text:"Prunus",italic:true}, {text:" ",italic:false},
    {text:"armeniaca",italic:true}, {text:" L.",italic:false}
  ],
  caption_ja: "観察記録", caption_en: "Botanical observation.",
  no_image_changes: true, allow_publication:false,
  import_requires_owner_confirmation:true, owner_mapping_confirmed:false
});
const pack = (rows) => ({
  format:"fruits-botanica-cms-metadata-v2",
  record_count:rows.length, mapping_confirmation_received:false,
  public_release_approved:false, records:rows
});
test("nonpublic metadata with botanical font runs is accepted", () => {
  const pkg = parseBookMetadata(pack([record(4370)]));
  assert.equal(pkg.records.length,1);
  assert.equal(pkg.records[0].cultivar_name_ja,"");
});
test("unmatched items are kept for review", () => {
  const pkg = parseBookMetadata(pack([record(4370),record(4371,null)]));
  assert.equal(pkg.records.filter(r=>r.cms_work_id_candidate===null).length,1);
});
test("duplicate candidate IDs and duplicate source records are rejected", () => {
  assert.throws(()=>parseBookMetadata(pack([record(4370),record(4371)])),/作品ID/);
  assert.throws(()=>parseBookMetadata(pack([record(4370),record(4370,"MS-CS-002")])),/資料番号/);
});
test("typographic runs cannot diverge from the exact book name", () => {
  const p=pack([record(4370)]);
  p.records[0].scientific_name_typographic_runs[0].text="Pyrus";
  assert.throws(()=>parseBookMetadata(p),/学名/);
});
test("publication, image mutation, or prefilled approval are rejected", () => {
  for(const mutate of [
    p=>{p.public_release_approved=true},
    p=>{p.mapping_confirmation_received=true},
    p=>{p.records[0].allow_publication=true},
    p=>{p.records[0].no_image_changes=false},
    p=>{p.records[0].owner_mapping_confirmed=true},
  ]) {
    const p=pack([record(4370)]);
    mutate(p);
    assert.throws(()=>parseBookMetadata(p));
  }
});
