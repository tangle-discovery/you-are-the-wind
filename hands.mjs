// How often do simulated hands put the rocket in the sea? node hands.mjs 5000
import { readFileSync } from 'node:fs'
const here=new URL('.',import.meta.url).pathname
const {fly,step}=new Function(readFileSync(here+'src/rocket.js','utf8')+';return rules')()
const H=new Function(readFileSync(here+'src/hand.js','utf8')+';return {windWith,sky}')()
const N=+(process.argv[2]||3000)
let seed=7;const R=()=>(seed=seed*48271%2147483647)/2147483647,U=(a,b)=>a+(b-a)*R()
const side=()=>R()<.5?-1:1
export function play(strokes){ // strokes:[{at,over,speed,length,side}] over = share of the rocket's height at that moment
 let wind=[];for(const s of strokes){const {path}=fly(wind),i=Math.min(path.length-1,Math.floor(s.at/step));if(s.at/step>=path.length)break
  wind=H.windWith({...s,height:s.height??path[i][1]*s.over},path,step,s.at,wind)??wind}
 return{wind,...fly(wind)}}
const T=()=>fly([]).path.length*step
export const hands={
 'nobody':()=>[],
 'random':t=>Array.from({length:1+Math.floor(U(0,3))},()=>({at:U(.5,t-.5),over:U(0,1.2),speed:U(.3,3),length:U(.15,1),side:side()})).sort((a,b)=>a.at-b.at),
 'one random':t=>[{at:U(.5,t-.5),over:U(0,1.2),speed:U(.3,3),length:U(.15,1),side:side()}],
 'early strong':t=>[{at:U(1,t*.45),over:U(.4,1.1),speed:U(2,3),length:U(.4,1),side:side()}],
 'late weak':t=>[{at:t-U(1.5,4.5),over:U(.15,1),speed:U(.35,.9),length:U(.15,.6),side:side()}],
 'late strong':t=>[{at:t-U(1.5,4.5),over:U(.15,1),speed:U(1.8,3),length:U(.4,1),side:side()}],
 'last second':t=>[{at:t-U(.2,1.2),over:U(.1,1),speed:U(1.8,3),length:U(.4,1),side:side()}],
 'two against':t=>{const s=side(),a=t-U(4,6.5);return[{at:a,over:U(.4,1),speed:U(1.8,3),length:U(.4,.9),side:s},{at:a+U(1.6,2.6),over:U(.3,1),speed:U(1.8,3),length:U(.4,.9),side:-s}]},
 'scribble':t=>{let a=U(.3,1.2),s=side();const o=[];while(a<t){o.push({at:a,over:U(.2,1.1),speed:U(1.2,3),length:U(.3,.9),side:s});s=-s;a+=U(.4,.9)}return o},
}
if(process.argv[1].endsWith('hands.mjs')){
const t=T(),calm=fly([]);console.log('still air: lands',calm.lands,'after',t.toFixed(2),'s  last',calm.path.at(-1).join())
for(const[k,h]of Object.entries(hands)){let sunk=0;const how={side:0,tilt:0,slide:0,hard:0,edge:0};for(let i=0;i<N;i++){const r=play(h(t));if(!r.lands){sunk++;const e=r.path.at(-1);const x=Math.abs(e[0]);x>=26?how.side++:x>=14?how.edge++:Math.abs(e[2])>=.12?how.tilt++:how.slide++}}
 console.log(k.padEnd(14),(100*sunk/N).toFixed(0).padStart(3)+'%',Object.entries(how).filter(e=>e[1]).map(([a,b])=>a+' '+(100*b/N).toFixed(0)).join('  '))}
// a person who learns: the first try is random; after each landing the next is a bit later and a bit harder
let wins=[0,0,0,0,0,0],none=0,total=0;for(let p=0;p<N;p++){let skill=0,won=0;for(let k=1;k<=5;k++){const late=U(0,1)<skill;const s=[{at:late?t-U(1.2,5):U(.5,t-.5),over:U(.1,1.1),speed:late?U(1+skill,3):U(.4,2.6),length:U(.2,1),side:side()}];if(R()<.35)s.unshift({...s[0],at:Math.max(.3,s[0].at-U(1,4)),side:side()});if(!play(s).lands){won++;total++;if(won===1)wins[k]++}skill=Math.min(1,skill+.25)}if(!won)none++}
let c=0;console.log('a learner first sinks it by try',wins.slice(1).map(w=>(100*(c+=w)/N).toFixed(0)+'%').join(' '),'| all tries',(100*total/N/5).toFixed(0)+'%')
}
