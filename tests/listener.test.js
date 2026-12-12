import test from "node:test";
import assert from "node:assert/strict";
import {
  checkpoint, clearHistory, listener, loadListener, preferences, resumeAt, saveListener, shelf,
} from "../src/listener.js";

function memory() {
  const entries = new Map();
  return { getItem: k => entries.get(k), setItem: (k,v) => entries.set(k,v) };
}
test("续播按账号隔离，保留旧档案，清除历史不动收藏", () => {
  const store = memory();
  store.setItem("airwaves.listener.A", JSON.stringify({first: 123, seconds: 90, items:["old"]}));
  loadListener("A",store);
  assert.equal(listener.seconds,90);
  checkpoint("a",7,12,false,true);
  listener.favorites.a = 9;
  preferences.muted = true;
  saveListener();
  for (const user of ["B",null]) {
    loadListener(user,store);
    assert.equal(resumeAt("a"),0);
    assert.deepEqual(listener.favorites,{});
    assert.equal(preferences.muted,false);
  }
  loadListener("A",store);
  assert.equal(resumeAt("a"),7);
  assert.equal(preferences.muted,true);
  preferences.resume = false;
  assert.equal(resumeAt("a"),0);
  clearHistory();
  loadListener("A",store);
  assert.deepEqual(listener.history,{});
  assert.equal(listener.first,123);
  assert.equal(listener.favorites.a,9);
  assert.equal(listener.seconds,0);
});
test("完成、续播与稍后再听独立筛选，收藏排序跳过已下架节目", () => {
  loadListener("A",memory());
  const items = ["a","b","c"].map((id,published)=>({id,published}));
  listener.favorites = {a:3,b:1,c:2,withdrawn:4};
  listener.later = {b:1};
  checkpoint("b",5,10);
  checkpoint("c",10,10,true);
  checkpoint(null,1,2);
  assert.equal(resumeAt("c"),0);
  assert.equal(resumeAt("b"),5);
  const ids = (tab, sort) => shelf(items,tab,sort).map(x=>x.id).join("");
  assert.equal(ids("favorites"),"acb");
  assert.equal(ids("favorites","status"),"bac");
  assert.equal(ids("favorites","published"),"cba");
  assert.equal(ids("done"),"c");
  assert.equal(ids("later"),"b");
  assert.equal(ids("continue"),"b");
  assert.equal(ids("recent").length,2);
});
