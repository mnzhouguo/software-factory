import { useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "@/api/http";
import { PrimaryPageShell } from "@/components/PrimaryPageShell";
import { Filter, Loading, Panel, Toolbar, useResource } from "@/components/ConsoleUI";
import { FactoryTable } from "@/components/FactoryTable";
import { agentApi } from "../api";

async function load() {
  const [agents, bases] = await Promise.all([
    agentApi.employees(),
    apiRequest<{ items: { agentId: string; name: string }[] }>("/api/agent/knowledge-bases"),
  ]);
  return agents.items.map((a) => ({ ...a, base: bases.items.find((b) => b.agentId === a.id)?.name }));
}
export default function KnowledgePage() {
  const source = useResource(load);
  const [q, search] = useState("");
  if (!source.data) return <Loading source={source} />;
  return (
    <PrimaryPageShell title="知识库">
      <Toolbar title="知识库" source={source}>
        <Filter hint="查找岗位或知识库" value={q} change={search} />
      </Toolbar>
      <Panel
        title="Agent 专有知识"
        action={<span className="console-note">项目文件在项目详情的资产中管理</span>}
      >
        <FactoryTable
          rowKey="id"
          dataSource={source.data.filter((a) => (a.role + (a.base || "")).includes(q.trim()))}
          columns={[
            { title: "岗位", dataIndex: "role" },
            { title: "知识库", render: (_, a) => a.base || "未创建" },
            { title: "职责", dataIndex: "responsibility" },
            {
              title: "操作",
              width: 120,
              render: (_, a) => (
                <Link to={"/agent/workers/" + encodeURIComponent(a.id) + "#knowledge"}>管理文档</Link>
              ),
            },
          ]}
        />
      </Panel>
    </PrimaryPageShell>
  );
}
