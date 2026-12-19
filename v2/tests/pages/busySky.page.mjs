// Matched launches through the same menu. Keep tours live in the control.
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const q = 'seed=1&quality=high&attract=0&fv=1&once=0&chatter=0&mute=1&stage=off&cinema=0&heli=1';
// Measure the normal chase lens without a film pose. A projected span is
// an upper bound for a banking wing. Inspect terrain and HUD in the stills.
async function sightline(t, kind, span, height) {
  return t.page.evaluate(({ kind, span, height }) => {
    const { heli, camera: { eye, fwd, fov } } = window.__velia;
    const p = heli.locations().find(row => row.kind === kind);
    if (!p) return null;
    const x = p.x - eye[0], y = p.y + height - eye[1], z = p.z - eye[2];
    const d = x*fwd[0] + y*fwd[1] + z*fwd[2];
    if (d <= 0) return null;
    const focal = 360 / Math.tan(fov * Math.PI / 360);
    const flat = Math.hypot(fwd[0], fwd[2]);
    const right = (z*fwd[0] - x*fwd[2]) / flat;
    const up = (y - d*fwd[1]) / flat;
    return { x: 640 + right*focal/d, y: 360 - up*focal/d, pixels: span*focal/d };
  }, { kind, span, height });
}
async function checkView(t, hero) {
  const wing = hero === 'glider';
  const p = wing ? await sightline(t, 'glider', 9.9, 0) : await sightline(t, 'balloon', 18.7, 18.6);
  h.check(p && p.x > 180 && p.x < 1080 && p.y > 48 && p.y < 550 && p.pixels > (wing ? 36 : 48),
    hero + ' opening view ' + JSON.stringify(p));
}

try {
  for (const air of [true,false]) {
    const route = air ? '&birth=fannette&hour=15&wind=2' : '&birth=ski-run&hour=6.3&windspeed=1.5&winddir=235';
    for (const enabled of [false,true]) {
      const t = await h.boot({viewport:[1280,720],query:q+route,person:true,// The 9.9 m sightline is for the hang glider in chase. gliderLaunchDefault checks the sailplane cockpit.
        settings:{...SEEN,glider:'hang',launchRun:false,gliderCourse:''},
        ready:()=>document.getElementById('lk-load')?.dataset.state==='home'});
      const p=t.page;
      await t.pause(1000);
      if (!enabled) await p.evaluate(()=>{
        const h=window.__velia.heli;
        h.traffic.setEnabled(false);
      });
      if (air) { await p.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400); }
      await p.click('#lk-load .lk-links .lk-go');
      await t.until(()=>document.getElementById('lk-load')?.dataset.state==='gone',null,{what:'menu closed',within:100,alsoWall:true,step:.25});
      if (air) {
        await t.until(()=>window.__velia.played.get('glider')?.stats().active && !window.__velia.airLoading?.()?.shown,null,
          {what:'air loaded',within:120,alsoWall:true,step:.25});
        await p.evaluate(()=>window.__velia.played.get('glider').runNow());
      }
      await t.sailFor(6);
      if (air) {
        const lens = await p.evaluate(() => {
          const { craftId, view } = window.__velia.played.get('glider').stats();
          return [craftId, view].join('/');
        });
        h.check(lens === 'hang/chase', 'companion sightline uses hang/chase (' + lens + ')');
      }
      if (enabled) await checkView(t, air ? 'glider' : 'sail');
      if (enabled && process.env.SKY_SHOTS) await p.screenshot({path:'renders/sky/'+(air?'hill-final':'boat-final')+'.png'});
      const sample=await p.evaluate(async()=>{
        const v=window.__velia, g=v.played.get('glider'), gpu=[];
        v.resetCounters();
        for (let i=0;i<30;i++) {
          await v.advance(.2);
          const s=v.stats();
          if (s.gpuMs!=null) gpu.push(s.gpuMs);
        }
        const {cpuMs,frames}=v.stats(), r=v.heli.stats().traffic;
        return {frames,cpuMs,gpuMedian:gpu.sort((a,b)=>a-b)[gpu.length>>1]??null,
          calls:r.calls,dropped:r.dropped,bytes:r.bytes,triangles:r.triangles,phase:r.balloon,pilots:r.peers.length,
          errors:[...r.errors,...v.errors],state:g?.stats()?.state};
      });
      console.log(air?'Fannette':'Ski Run',enabled?'on':'off',JSON.stringify(sample));
      h.check(!t.errors.length && !sample.errors.length && !sample.dropped,'no page, GPU or asset errors');
      h.check(enabled ? sample.calls>0 && sample.calls<=4 && sample.bytes<12*1024*1024 : sample.calls===0 && !sample.bytes,'sky work within limits');
      if (enabled) h.check(air ? sample.pilots===2 && sample.state==='aloft' : sample.phase==='climb','encounter at a normal start');
      if (air && enabled) {
        await p.evaluate(()=>window.__velia.played.get('glider').back({cut:true}));
        await t.sailFor(.5);
        h.check(await p.evaluate(()=>window.__velia.heli.stats().traffic.bytes===0),'wing buffers released after flight');
      }
      await t.close();
    }
  }
  const t = await h.boot({
    viewport: [1280,720], query: q + '&birth=ski-run&hour=6.3&windspeed=1.5&winddir=235',
    person: true, settings: SEEN, ready: () => document.getElementById('lk-load')?.dataset.state === 'home',
  });
  await t.pause(1000);
  await t.page.click('#lk-load .lk-ledger [data-vb=tessie]');
  await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.as === 'tessie' && document.getElementById('lk-load')?.dataset.state === 'gone',
    null, { what: 'Tessie on the surface', within: 100, alsoWall: true, step: .25 });
  await t.sailFor(6);
  await checkView(t, 'tessie');
  if (process.env.SKY_SHOTS) await t.page.screenshot({ path: 'renders/sky/tessie-final.png' });
  h.check(!t.errors.length && await t.page.evaluate(() => !window.__velia.errors.length), 'surface view without errors');
  await t.close();
} finally { await h.done(); }
