import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import assert from "node:assert/strict"
const files=JSON.parse(readFileSync("checksums.json","utf8"))
assert.ok(files["dist/index.html"])
for(const [path,sha] of Object.entries(files)){
  assert.equal(createHash("sha256").update(readFileSync(path)).digest("hex"),sha,path)
}
