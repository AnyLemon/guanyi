'use strict';
// Run the same user journeys against both distributions, then the tests that
// have their own servers, isolated browser profiles or custom fixtures.
const {spawnSync}=require('node:child_process');
const {resolve}=require('node:path');
function run(name,...args) {
  const child=spawnSync(process.execPath,[`tests/${name}.cjs`,...args],{
    cwd:resolve(__dirname,'..'),stdio:'inherit'
  });
  if(child.error)throw child.error;
  if(child.status!==0)process.exit(child.status??1);
}
for(const file of ['dist/index.html','观易-离线体验.html']){
  for(const test of ['browser','features','study-browser','stable-browser','lookup-browser'])run(test,file);
}
for(const test of ['journal-browser','backup-browser','portable','offline-browser','local-reader-browser','review-browser'])run(test);
