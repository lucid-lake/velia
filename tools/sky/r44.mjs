// Keep the inspection scene on exactly the production geometry.
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
execFileSync(process.execPath,['tools/helicopter/build.mjs','--check','--tmp','renders/sky/tmp/r44'],{stdio:'inherit'});
for (const [folder,name] of [['a','r44'],['b','repeat']]) copyFileSync(`renders/sky/tmp/r44/${folder}/r44.glb`,`renders/sky/${name}.glb`);
