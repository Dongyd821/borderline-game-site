/* Specialized base and mobile air defense. */
Object.assign(defs,{
 flak:{name:'高射炮',hp:1000,w:54,h:54,power:-30,cost:850,range:375,damage:65,rate:.7,aa:true,airOnly:true},
 aaInfantry:{name:'防空步兵',hp:140,r:8,speed:55,cost:280,time:5,range:285,damage:38,rate:.85,requires:'barracks',aa:true,airOnly:true}
});
const airDefenseTarget=canTarget;canTarget=function(e,t){if(defs[e.type].airOnly&&!defs[t.type].air)return false;return airDefenseTarget(e,t)};
const priorInfantry=isInfantry;isInfantry=e=>e.type==='aaInfantry'||priorInfantry(e);
const airDefenseFire=fire;fire=function(e,t){if(e.type==='flak'&&!e.team&&!power().ok)return;const count=bullets.length;airDefenseFire(e,t);if(bullets.length>count&&defs[e.type].airOnly){const b=bullets[bullets.length-1];b.flak=true;b.alt=e.type==='flak'?40:20;b.launchAlt=b.alt;b.targetAlt=defs[t.type].alt||70;b.initialDistance=dist(e,t);b.life=5;b.speed=430}};
const airDefenseUpdate=update;update=function(dt){const shells=bullets.filter(b=>b.flak);airDefenseUpdate(dt);for(const b of bullets.filter(b=>b.flak)){const progress=clamp(1-dist({x:b.x,y:b.y},{x:b.tx,y:b.ty})/Math.max(1,b.initialDistance),0,1);b.alt=b.launchAlt+(b.targetAlt-b.launchAlt)*progress}for(const b of shells)if(b.life<=0){for(let i=0;i<7;i++)particles.push({x:b.tx+rand(-10,10),y:b.ty+rand(-10,10),height:b.targetAlt+rand(-9,9),life:.5,max:.5,r:rand(2,6),color:i%2?'#353b35':'#f4c876'})}};
const airDefenseUI=updateUI;updateUI=function(){airDefenseUI();if(selected.length===1&&defs[selected[0].type].airOnly){const e=selected[0];$('#selInfo').textContent=e.type==='flak'?'专职防空 · 射程 375 · 需要电力 · 不攻击地面':'专职防空 · 兵营生产 · 可编队、运输和入院治疗'}};
