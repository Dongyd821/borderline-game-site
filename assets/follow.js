/* Smooth camera tracking for selected ground, air and naval units. */
let cameraFollow=true;
function setCameraFollow(enabled,announce=false){cameraFollow=enabled;const b=$('#followBtn');if(b){b.setAttribute?.('aria-pressed',String(enabled));b.innerHTML='<b>◎</b>跟随 '+(enabled?'开启':'关闭')+' F';b.style.borderColor=enabled?'#a5c584':'#46513f';b.style.background=enabled?'#35482e':'#252d25'}if(announce)say(enabled?'自动跟随已开启：选中部队后镜头随行':'已切换手动视角 · F 恢复自动跟随')}
function trackSelected(dt){if(!cameraFollow||!started||paused||ended||placing||nukeAim||drag||attackMode)return;const units=selected.filter(e=>e.hp>0&&!defs[e.type].w&&!e.carrierId);if(!units.length)return;let x=0,y=0;for(const e of units){let dx=0,dy=0;const destination=e.move||e.target;if(destination){const len=dist(e,destination);if(len>5){const ahead=Math.min(140,len)*.65;dx=(destination.x-e.x)/len*ahead;dy=(destination.y-e.y)/len*ahead}}x+=e.x+dx;y+=e.y+dy}x/=units.length;y/=units.length;const blend=1-Math.exp(-dt*3.5);cam.x+=(x-cam.x)*blend;cam.y+=(y-cam.y)*blend;clampCam()}
const followingUpdate=update;update=function(dt){followingUpdate(dt);trackSelected(dt)};
const followingInit=init;init=function(){followingInit();setCameraFollow(true)};
$('#followBtn').onclick=()=>setCameraFollow(!cameraFollow,true);
addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='KeyF')setCameraFollow(!cameraFollow,true);if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyH'].includes(e.code)&&cameraFollow)setCameraFollow(false)});
radar.addEventListener('pointerdown',()=>setCameraFollow(false));
$('#homeBtn').addEventListener('click',()=>setCameraFollow(false));
