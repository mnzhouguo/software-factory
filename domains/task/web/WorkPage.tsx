import {useCallback,useEffect,useState} from 'react';
import {Button,Card,Drawer,Empty,Form,Input,InputNumber,Modal,Select,Space,Statistic,Table,Tag,Typography,Alert} from 'antd';
import {PrimaryPageShell} from '@/components/PrimaryPageShell';
import {apiRequest} from '@/api/http';
import {useWorkspace} from '@/workspace/WorkspaceContext';

type Entry={at:number,action:string,text:string};
type Task={id:string,title:string,criteria:string,agent:string,assignee:string,due:string,status:string,mode:string,rev:number,versions:Entry[],events:Entry[],depends:string[]};
type Project={id:string,title:string,owner:string,goal:string,members:string[],tasks:Task[],nodes:Record<string,number>};
type Snapshot={me:string,projects:Project[],agents:{id:string,role:string}[]};
const labels:Record<string,string>={queued:'待领取',pending:'待处理',running:'执行中',help:'等待协助',failed:'执行失败',paused:'已暂停',review:'待验收',done:'已完成'};
function identity(id:number){
  const name='work.identity.'+id;
  let value=localStorage.getItem(name);
  if(!value){value=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem(name,value);}
  return value;
}
export default function WorkPage(){const {current}=useWorkspace();return current?<Board key={current.id} space={current.id}/>:null;}
function Board({space}:{space:number}){
  const [data,set]=useState<Snapshot>({me:'',projects:[],agents:[]});
  const [pid,choose]=useState(''),[tid,open]=useState(''),[operation,edit]=useState('');
  const [error,fail]=useState(''),[saving,save]=useState(false);
  const request=useCallback((op:string,args:object={})=>apiRequest<Snapshot>('/api/work',{method:'POST',headers:{'x-workspace-id':String(space)},body:JSON.stringify({...args,op,key:identity(space)})}),[space]);
  const refresh=useCallback(()=>request('list').then(set).catch(e=>fail(String(e))),[request]);
  useEffect(()=>{void refresh();const timer=setInterval(refresh,10000);return()=>clearInterval(timer);},[refresh]);
  const p=data.projects.find(x=>x.id===pid)??data.projects[0];
  const t=p?.tasks.find(x=>x.id===tid);
  const owner=p?.owner===data.me;
  const all=data.projects.flatMap(x=>x.tasks);
  const late=(a:Task)=>a.status!=='done'&&Date.parse(a.due)<Date.now();
  const options=(p?.members??[]).map(value=>({value,label:value===data.me?'我':value.slice(0,12)}));
  const names:Record<string,string>={create:'新建项目',invite:'邀请成员',add:'派发任务',message:'补充要求',submit:'提交成果',return:'退回修改',accept:'确认验收',pause:'暂停任务',start:'进入队列',assign:'重新指派'};
  async function submit(v:Record<string,string>){
    save(true);fail('');
    try{
      await request(operation,{project:p?.id,id:t?.id,rev:t?.rev,...v,...(v.due?{due:new Date(v.due).toISOString()}:{})});
      edit('');await refresh();
    }catch(e){fail(String(e));}finally{save(false);}
  }
  const action=(op:string)=><Button key={op} type={['add','create','accept'].includes(op)?'primary':'default'} onClick={()=>{fail('');edit(op);}}>{names[op]}</Button>;
  const required=[{required:true}];
  return <PrimaryPageShell title="项目与任务" className="page">
    <Space direction="vertical" size="middle" style={{width:'100%'}}>
    {error&&<Alert type="error" message={error} closable onClose={()=>fail('')}/>}
    <Card><Space wrap size={44}>{[['我的项目',data.projects.length],['执行中',all.filter(a=>a.status==='running').length],['待验收',all.filter(a=>a.status==='review').length],['已逾期',all.filter(late).length],['已完成',all.filter(a=>a.status==='done').length]].map(([title,value])=><Statistic key={title} title={title} value={value}/>)}</Space></Card>
    <Card title={<Select placeholder="选择项目" style={{width:260}} value={p?.id} options={data.projects.map(x=>({label:x.title,value:x.id}))} onChange={id=>{choose(id);open('');}}/>} extra={<Space wrap>{owner&&action('invite')}{owner&&action('add')}{action('create')}</Space>}>
    {p?<><Typography.Paragraph>{p.goal}</Typography.Paragraph><Space wrap><Tag>{p.members.length} 位成员</Tag><Tag>{Object.keys(p.nodes).length} 台在线节点</Tag><Typography.Text type="secondary">成员编号</Typography.Text>{p.members.map(id=><Typography.Text key={id} copyable={{text:id}}>{id===data.me?'我':id.slice(0,12)}</Typography.Text>)}</Space>
    <Table<Task> style={{marginTop:18}} rowKey="id" dataSource={p.tasks} scroll={{x:680}} columns={[
      {title:'任务',render:(_,r)=><Button type="link" onClick={()=>open(r.id)}>{r.title}</Button>},
      {title:'执行岗位',render:(_,r)=>data.agents.find(a=>a.id===r.agent)?.role},
      {title:'责任人',render:(_,r)=>r.assignee===data.me?'我':r.assignee.slice(0,12)},
      {title:'状态',render:(_,r)=><Tag color={r.status==='review'?'blue':r.status==='done'?'green':'default'}>{r.depends.some(id=>p.tasks.find(a=>a.id===id)?.status!=='done')?'等待前置验收':labels[r.status]}</Tag>},
      {title:'截止时间',render:(_,r)=><Typography.Text type={late(r)?'danger':undefined}>{new Date(r.due).toLocaleString()}</Typography.Text>}
    ]}/></>:<Empty description="新建项目后，添加客户端成员并派发任务"/>}
    <Typography.Text copyable={{text:data.me}}>我的公开编号 {data.me.slice(0,12)}</Typography.Text>
    </Card></Space>
    <Drawer width={560} open={!!t} title={t?.title} onClose={()=>open('')}>{t&&<>
      <Typography.Paragraph>{t.criteria}</Typography.Paragraph><Space wrap>{action('message')}{owner&&t.status==='review'&&['accept','return'].map(action)}{t.assignee===data.me&&t.mode==='manual'&&t.status==='pending'&&action('submit')}{owner&&!['done','review'].includes(t.status)&&action('assign')}{(owner||t.assignee===data.me)&&t.mode!=='manual'&&!['done','review'].includes(t.status)&&action(['queued','running'].includes(t.status)?'pause':'start')}</Space>
      {t.versions.map((v,i)=><Card key={v.at} title={'成果 v'+(i+1)} style={{marginTop:16}}><Typography.Paragraph copyable style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{v.text}</Typography.Paragraph></Card>)}
      <h3>任务会话与执行记录</h3>{t.events.map((e,i)=><p key={i}>{new Date(e.at).toLocaleString()} · {names[e.action]??e.action} {e.text}</p>)}
    </>}</Drawer>
    <Modal key={operation} open={!!operation} title={names[operation]} onCancel={()=>edit('')} footer={null}>
    <Form layout="vertical" onFinish={submit} initialValues={{mode:'auto',skill:'digest',repeatDays:0}}>
    {['create','add'].includes(operation)&&<Form.Item label="名称" name="title" rules={required}><Input maxLength={120}/></Form.Item>}
    {operation==='create'&&<><Form.Item label="项目目标" name="goal" rules={required}><Input.TextArea/></Form.Item><Form.Item label="项目资料 · 政策核验请粘贴证据 JSON 数组" name="knowledge"><Input.TextArea rows={6}/></Form.Item></>}
    {operation==='invite'&&<Form.Item label="客户端成员公开编号" name="member" rules={[{required:true,pattern:/^[a-f0-9]{64}$/}]}><Input/></Form.Item>}
    {['assign','add'].includes(operation)&&<Form.Item label="责任人" name={operation==='assign'?'member':'assignee'} rules={required}><Select options={options}/></Form.Item>}
    {operation==='add'&&<><Form.Item label="岗位" name="agent" rules={required}><Select options={data.agents.map(a=>({label:a.role,value:a.id}))}/></Form.Item>
    <Form.Item label="执行方式" name="mode"><Select options={[{label:'自动领取',value:'auto'},{label:'人工启动',value:'guided'},{label:'人工提交',value:'manual'}]}/></Form.Item>
    <Form.Item label="处理能力" name="skill"><Select options={[{label:'资料摘编',value:'digest'},{label:'鸿蒙政策核验 · 需岗位已发布 Skill',value:'harmony-policy'}]}/></Form.Item>
    <Form.Item label="依赖" name="depends"><Select mode="multiple" options={p?.tasks.map(a=>({value:a.id,label:a.title}))}/></Form.Item>
    <Form.Item label="截止时间" name="due" rules={required}><Input type="datetime-local"/></Form.Item>
    <Form.Item label="重复间隔（天，0 为单次）" name="repeatDays"><InputNumber min={0} max={365} precision={0}/></Form.Item>
    <Form.Item label="交付与验收标准" name="criteria" rules={required}><Input.TextArea rows={3}/></Form.Item></>}
    {['message','return','submit'].includes(operation)&&<Form.Item label="内容" name="text" rules={required}><Input.TextArea rows={6}/></Form.Item>}
    {error&&<Alert type="error" message={error}/>}<Button type="primary" loading={saving} htmlType="submit">{names[operation]}</Button></Form></Modal>
  </PrimaryPageShell>;
}
