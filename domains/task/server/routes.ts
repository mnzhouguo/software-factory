import { Router } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { getPool } from '../../../server/src/db/pool.js';
import { requireWorkspace } from '../../workspace/server/middleware.js';
import { listEmployees } from '../../agent/server/employees.js';

export async function ensureWorkSchema() {
  await getPool().query('CREATE TABLE IF NOT EXISTS work_projects (workspace_id BIGINT NOT NULL, id CHAR(36) NOT NULL, body LONGTEXT NOT NULL, PRIMARY KEY(workspace_id,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}
const label = z.string().trim().min(1).max(120);
const note = z.string().trim().min(1).max(100000);
const user = z.string().regex(/^[a-f0-9]{64}$/);
const project = z.object({
  title: label,
  goal: note,
  members: z.array(user).max(100).default([]),
  knowledge: z.string().max(500000).default(''),
  template: z.string().trim().max(64).default(''),
});
const task = z.object({ title:label, criteria:note, agent:label, assignee:user, due:z.string().datetime(),
  mode:z.enum(['auto','guided','manual']), depends:z.array(z.string().uuid()).max(50).default([]),
  skill:z.enum(['harmony-policy','digest']).default('digest'), repeatDays:z.number().int().min(0).max(365).default(0) });
type Event = {at:number, actor:string, action:string, text:string};
type Task = z.infer<typeof task> & {id:string, status:string, events:Event[], versions:Event[], device?:string, lease?:string, until?:number, rev:number};
type Project = z.infer<typeof project> & {
  id: string;
  owner: string;
  tasks: Task[];
  nodes: Record<string, number>;
  createdAt: number;
  updatedAt: number;
  archived?: boolean;
};
const fresh = (input:z.infer<typeof task>):Task => ({...input,id:randomUUID(),status:input.mode==='auto'?'queued':'pending',events:[],versions:[],rev:1});
class Conflict extends Error {}
function check(ok:unknown, message='状态已变更，请刷新后重试'): asserts ok { if(!ok) throw new Conflict(message); }
function release(t:Task,status:string) {
  t.status=status; delete t.lease; delete t.until;
}
function ready(p:Project,t:Task) {return t.depends.every(id=>p.tasks.some(it=>it.id===id && it.status==='done'));}
function expire(p:Project, now:number) {
  for(const t of p.tasks) if(t.status==='running' && (t.until??0)<=now){
    release(t,'queued'); t.rev++; t.events.push({at:now,actor:'system',action:'expired',text:'节点离线，重新排队'});
  }
  for(const [id,at] of Object.entries(p.nodes)) if(now-at>60000) delete p.nodes[id];
}
export const workRouter=Router();
workRouter.use(requireWorkspace);
workRouter.post('/',async(req,res)=>{
  const workspace=req.workspaceId!;
  const b=req.body;
  if(Number(req.header('x-workspace-id'))!==workspace || !user.safeParse(b?.key).success) {res.status(401).json({error:'需要工作空间和设备身份'});return;}
  const me=createHash('sha256').update(b.key).digest('hex');
  const agents=listEmployees(workspace).map(({id,role})=>({id,role}));
  const db=await getPool().getConnection().catch(()=>null);
  if(!db){res.status(503).json({error:'暂时无法连接任务库'});return;}
  try {
    await db.beginTransaction();
    const now=Date.now();
    let result:unknown={};
    if(b.op==='list'){
      const [rows]=await db.query<RowDataPacket[]>('SELECT body FROM work_projects WHERE workspace_id=?',[workspace]);
      const projects:Project[]=rows.map(row=>{
        const p=JSON.parse(row.body) as Project;
        if(!p.createdAt) p.createdAt = 0;
        if(!p.updatedAt) p.updatedAt = p.createdAt;
        if(p.template === undefined) p.template = '';
        return p;
      }).filter(p=>p.members.includes(me) && !p.archived);
      for(const p of projects){expire(p,now); for(const t of p.tasks) delete t.lease;}
      result={me,projects,agents};
    }else if(b.op==='create'){
      const data=project.parse(b);
      const p:Project={
        ...data,
        id:randomUUID(),
        owner:me,
        members:[...new Set([me,...data.members])],
        tasks:[],
        nodes:{},
        createdAt:now,
        updatedAt:now,
        archived:false,
      };
      await db.query('INSERT INTO work_projects VALUES(?,?,?)',[workspace,p.id,JSON.stringify(p)]);
      result={id:p.id,createdAt:p.createdAt,template:p.template};
    }else{
      const [rows]=await db.query<RowDataPacket[]>('SELECT body FROM work_projects WHERE workspace_id=? AND id=? FOR UPDATE',[workspace,z.string().uuid().parse(b.project)]);
      const p:Project|undefined=rows.length?JSON.parse(rows[0].body):undefined;
      if(!p || !p.members.includes(me)){await db.rollback();res.status(404).json({error:'项目不存在或无权访问'});return;}
      if(!p.createdAt) p.createdAt = now;
      if(p.template === undefined) p.template = '';
      expire(p,now);
      const owner=p.owner===me;
      const allowed=(id:string)=>agents.some(a=>a.id===id);
      if(b.op==='archive'){
        check(owner); p.archived=true;
      }else if(b.op==='invite'){
        check(owner); const id=user.parse(b.member); if(!p.members.includes(id))p.members.push(id);
      }else if(b.op==='add'){
        check(owner);const data=task.parse(b);
        check(allowed(data.agent)&&p.members.includes(data.assignee),'请选择项目成员与有效岗位');
        check(data.depends.every(id=>p.tasks.some(t=>t.id===id)),'前置任务必须属于当前项目');
        const t=fresh(data);p.tasks.push(t);result={id:t.id};
      }else if(b.op==='claim'){
        const device=user.parse(b.device);p.nodes[device]=now;
        const enabled=z.array(label).parse(b.agents);
        const running=p.tasks.some(t=>t.status==='running' && t.device===device);
        const t=!running && p.tasks.find(t=>t.status==='queued'&&t.assignee===me&&ready(p,t)&&enabled.includes(t.agent)&&allowed(t.agent));
        if(t){
          const [skills]=await db.query<RowDataPacket[]>('SELECT published_content AS content,published_version AS version FROM agent_skills WHERE workspace_id=? AND agent_id=? AND action=? AND published_version IS NOT NULL',[workspace,t.agent,t.skill]);
          t.status='running'; t.device=device;t.lease=randomUUID();t.until=now+90000;t.rev++;
          t.events.push({at:now,actor:me,action:'claim',text:'领取任务 · '+t.skill+' v'+(skills[0]?.version??'内置')});
          result={task:t,skill:skills[0],knowledge:p.knowledge,inputs:p.tasks.filter(d=>t.depends.includes(d.id)).map(d=>d.versions.at(-1)?.text)};
        }
      }else{
        const t=p.tasks.find(t=>t.id===b.id);check(t,'任务不存在');
        const worker=t.assignee===me;
        const event={at:now,actor:me,action:label.parse(b.op),text:b.text===undefined?'':note.parse(b.text)};
        if(['renew','submit','fail','help'].includes(b.op) && !(b.op==='submit' && t.mode==='manual')){
          check(worker && t.status==='running' && t.lease && t.lease===b.lease && t.device===b.device,'租约失效');
        }else check(t.rev===b.rev);
        switch(b.op){
          case 'renew': t.until=now+90000;p.nodes[t.device!]=now;break;
          case 'message':check(event.text);break;
          case 'pause':check((owner||worker)&&['running','queued'].includes(t.status));release(t,'paused');break;
          case 'start':check((owner||worker)&&t.mode!=='manual'&&['pending','paused','help','failed'].includes(t.status));release(t,'queued');break;
          case 'assign':check(owner && p.members.includes(b.member)&&!['review','done'].includes(t.status));t.assignee=b.member;release(t,t.mode==='auto'?'queued':'pending');event.text=b.member;break;
          case 'help':case 'fail':check(event.text);release(t,b.op==='fail'?'failed':'help');break;
          case 'submit':
            if(t.mode==='manual')check(worker&&t.status==='pending'&&ready(p,t));
            check(event.text.length>=10,'成果过短，请补充依据');t.versions.push(event);release(t,'review');break;
          case 'return':check(owner&&t.status==='review'&&event.text);release(t,t.mode==='auto'?'queued':'pending');break;
          case 'accept':
            check(owner&&t.status==='review');release(t,'done');
            if(t.repeatDays){const next=task.parse(t);next.due=new Date(Date.parse(t.due)+86400000*t.repeatDays).toISOString();p.tasks.push(fresh(next));}
            break;
          default: throw new Conflict('不支持此操作');
        }
        if(b.op!=='renew'){t.rev++;t.events.push(b.op==='submit'?{...event,text:'提交 v'+t.versions.length}:event);}
      }
      p.updatedAt = now;
      await db.query('UPDATE work_projects SET body=? WHERE workspace_id=? AND id=?',[JSON.stringify(p),workspace,p.id]);
    }
    await db.commit();res.json(result);
  }catch(e){
    await db.rollback();
    if(e instanceof z.ZodError)res.status(400).json({error:'字段无效 · '+e.issues.map(i=>i.path.join('.')).join(', ')});
    else if(e instanceof Conflict)res.status(409).json({error:e.message});
    else res.status(500).json({error:'任务保存失败，请刷新后重试'});
  }finally{db.release();}
});

