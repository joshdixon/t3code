#!/usr/bin/env node
// Scripted ACP agent without steering: "CALL <tool> <json> END" calls that T3 tool, "HOLD-<name>" keeps the turn open.
import rl from 'node:readline';import fs from 'node:fs';import {spawn} from 'node:child_process';
const H=process.argv[2]+'/',out=o=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n'),log=x=>fs.appendFileSync(H+'agent.log',x+'\n');let mcp;
const sess=p=>{log('SERVERS '+JSON.stringify((p.mcpServers??[]).map(s=>({name:s.name,type:s.type,keys:Object.keys(s),command:s.command,args:s.args}))));mcp=(p.mcpServers??[]).find(s=>s.name==='t3-code')??mcp;return p.sessionId??'s-'+crypto.randomUUID()};
async function tool(name,args){const c=spawn(mcp.command,mcp.args,{env:{...process.env,...Object.fromEntries((mcp.env??[]).map(x=>[x.name,x.value]))},stdio:['pipe','pipe','ignore']});
 const w=new Map();rl.createInterface({input:c.stdout}).on('line',l=>{const m=JSON.parse(l);w.get(m.id)?.(m)});
 const put=o=>c.stdin.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n'),call=(id,method,params)=>new Promise(r=>{w.set(id,r);put({id,method,params})});
 await call(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'scripted',version:'1'}});put({method:'notifications/initialized'});
 const r=await call(2,'tools/call',{name,arguments:args});log(name+' '+JSON.stringify(r).slice(0,700));c.kill()}
let cancelled=false;
rl.createInterface({input:process.stdin}).on('line',async l=>{const m=JSON.parse(l),{id,method,params:p}=m;if(id===undefined){if(method==='session/cancel')cancelled=true;return}if(!method)return;
 if(method==='initialize')return out({id,result:{protocolVersion:1,agentCapabilities:{loadSession:true,mcpCapabilities:{http:true}},authMethods:[]}});
 if(method==='session/new')return out({id,result:{sessionId:sess(p)}});if(method==='session/load'){sess(p);return out({id,result:{}})}
 if(method==='session/prompt'){cancelled=false;const t=p.prompt.map(x=>x.text??'').join('\n'),c=[...t.matchAll(/CALL (\w+) (\{.*?\}) END/g)].at(-1);try{if(c)await tool(c[1],JSON.parse(c[2]))}catch(e){log('ERR '+e.stack)}
  const h=t.match(/HOLD-([\w-]+)/)?.[1];if(h)while(!fs.existsSync(H+'release-'+h)&&!cancelled)await new Promise(z=>setTimeout(z,50));
  out({method:'session/update',params:{sessionId:p.sessionId,update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'Done.'}}}});return out({id,result:{stopReason:cancelled?'cancelled':'end_turn'}})}
 out({id,error:{code:-32601,message:'no '+method}})});
