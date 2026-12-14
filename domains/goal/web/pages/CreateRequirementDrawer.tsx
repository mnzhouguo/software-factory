import {
  CheckCircleOutlined,
  CloudSyncOutlined,
  InboxOutlined,
  ReloadOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Radio,
  Select,
  Space,
  Spin,
  Steps,
  Tag,
  Typography,
  Upload,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { requirementsApi, type SourceType } from "../api/requirements";
import {
  DEFAULT_REQUIREMENT_MODULES,
  buildModuleSelectOptions,
  type RequirementModule,
} from "../domain/requirementModules";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (requirementId: number) => void;
  modules?: RequirementModule[];
  preferredModuleKey?: string;
};

type Mode = "wecom" | "paste";

type WecomAccount = {
  id: string;
  label: string;
  keyStatus: string;
  ready: boolean;
  lastActivity: string | null;
};

type WecomSession = {
  id: string;
  name: string;
  remark: string | null;
  lastMessageTime: string | null;
  kind: "group" | "direct" | "other";
};

export default function CreateRequirementDrawer({
  open,
  onClose,
  onCreated,
  modules = DEFAULT_REQUIREMENT_MODULES,
  preferredModuleKey,
}: Props) {
  const { message } = App.useApp();
  const [mode, setMode] = useState<Mode>("wecom");
  const [bootLoading, setBootLoading] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingGenerate, setLoadingGenerate] = useState(false);
  const [connected, setConnected] = useState(false);
  const [bootWarning, setBootWarning] = useState<string>();
  const [accounts, setAccounts] = useState<WecomAccount[]>([]);
  const [sessions, setSessions] = useState<WecomSession[]>([]);
  const [previewMeta, setPreviewMeta] = useState<{
    conv: string;
    count: number;
  } | null>(null);

  const moduleOptions = useMemo(() => buildModuleSelectOptions(modules), [modules]);

  const [form] = Form.useForm<{
    sourceType: SourceType;
    title: string;
    content: string;
    account: string;
    conv: string;
    limit: number;
    moduleKey: string;
  }>();

  const account = Form.useWatch("account", form);
  const conv = Form.useWatch("conv", form);
  const content = Form.useWatch("content", form);

  const wecomStep = useMemo(() => {
    if (!connected) return 0;
    if (!conv) return 1;
    if (!previewMeta && !(content || "").trim()) return 2;
    return 3;
  }, [connected, conv, previewMeta, content]);

  const loadSessions = useCallback(
    async (accountId: string, preferredConv?: string) => {
      if (!accountId) return;
      setSessionLoading(true);
      try {
        const res = await requirementsApi.wecomSessions({
          account: accountId,
          limit: 100,
          groupsOnly: true,
        });
        setSessions(res.items);
        const preferred =
          preferredConv && res.items.some((s) => s.name === preferredConv)
            ? preferredConv
            : form.getFieldValue("conv");
        if (preferred && res.items.some((s) => s.name === preferred)) {
          form.setFieldsValue({ conv: preferred });
        } else if (!form.getFieldValue("conv") && res.items[0]) {
          form.setFieldsValue({ conv: res.items[0].name });
        }
      } catch (err) {
        setSessions([]);
        message.error(String(err));
      } finally {
        setSessionLoading(false);
      }
    },
    [form, message],
  );

  const bootstrap = useCallback(async () => {
    setBootLoading(true);
    setBootWarning(undefined);
    try {
      const data = await requirementsApi.wecomBootstrap();
      setConnected(data.connected && data.ok);
      setBootWarning(data.warning);
      setAccounts(data.accounts);
      form.setFieldsValue({
        account: data.defaults.account,
        conv: data.defaults.conv,
        limit: 50,
        title: `${data.defaults.conv} · 需求草稿`,
        sourceType: "wechat_chat",
        content: undefined,
        moduleKey: preferredModuleKey || "uncategorized",
      });
      setPreviewMeta(null);
      if (data.defaults.account) {
        await loadSessions(data.defaults.account, data.defaults.conv);
      }
      if (!data.ok) {
        message.warning(data.warning || "企微尚未就绪，请确认 PC 企业微信已登录");
      }
    } catch (err) {
      setConnected(false);
      setAccounts([]);
      setSessions([]);
      setBootWarning(String(err));
      message.error(String(err));
    } finally {
      setBootLoading(false);
    }
  }, [form, loadSessions, message]);

  useEffect(() => {
    if (!open) return;
    setMode("wecom");
    form.setFieldsValue({
      moduleKey: preferredModuleKey || "uncategorized",
    });
    void bootstrap();
  }, [open, bootstrap, form, preferredModuleKey]);

  useEffect(() => {
    if (!open || mode !== "wecom" || !account) return;
    void loadSessions(account);
  }, [account]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!conv) return;
    const currentTitle = form.getFieldValue("title") as string | undefined;
    if (!currentTitle || currentTitle.endsWith("· 需求草稿") || currentTitle === "未命名需求") {
      form.setFieldsValue({ title: `${conv} · 需求草稿` });
    }
  }, [conv, form]);

  const syncPreview = async (refresh = false) => {
    try {
      setLoadingPreview(true);
      const values = await form.validateFields(["account", "conv", "limit"]);
      const res = await requirementsApi.wecomHistory({
        account: values.account,
        conv: values.conv,
        limit: values.limit,
        refresh,
      });
      form.setFieldsValue({
        content: res.content,
        sourceType: "wechat_chat",
        title: form.getFieldValue("title") || `${res.conv} · 需求草稿`,
      });
      setPreviewMeta({ conv: res.conv, count: res.count });
      message.success(`已同步「${res.conv}」最近 ${res.count} 条`);
    } catch (err) {
      if (err && typeof err === "object" && "errorFields" in err) return;
      message.error(String(err));
    } finally {
      setLoadingPreview(false);
    }
  };

  const startGenerate = async () => {
    try {
      setLoadingGenerate(true);
      if (mode === "wecom") {
        const values = await form.validateFields([
          "account",
          "conv",
          "limit",
          "title",
          "moduleKey",
        ]);
        const previewContent = (form.getFieldValue("content") as string | undefined)?.trim();
        if (!previewContent) {
          message.warning("请先同步群消息并确认内容");
          return;
        }
        const res = await requirementsApi.wecomGenerate({
          account: values.account,
          conv: values.conv,
          limit: values.limit,
          title: values.title,
          content: previewContent,
          moduleKey: values.moduleKey,
        });
        message.success(res.message || "已创建，需求 Agent 正在生成…");
        form.resetFields();
        setPreviewMeta(null);
        onCreated(res.requirementId);
        onClose();
        return;
      }

      const values = await form.validateFields([
        "sourceType",
        "title",
        "content",
        "moduleKey",
      ]);
      const res = await requirementsApi.generate({
        sourceType: values.sourceType,
        title: values.title,
        content: values.content,
        moduleKey: values.moduleKey,
      });
      message.success("已创建，需求 Agent 正在生成…");
      form.resetFields();
      onCreated(res.requirementId);
      onClose();
    } catch (err) {
      if (err && typeof err === "object" && "errorFields" in err) return;
      message.error(String(err));
    } finally {
      setLoadingGenerate(false);
    }
  };

  const sessionOptions = useMemo(
    () =>
      sessions.map((s) => ({
        value: s.name,
        label: s.name,
        searchText: `${s.name} ${s.remark || ""} ${s.id}`,
      })),
    [sessions],
  );

  return (
    <Drawer
      title="创建需求"
      placement="right"
      width={680}
      open={open}
      onClose={onClose}
      destroyOnClose
      className="tc-create-drawer"
      extra={
        <Space>
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" loading={loadingGenerate} onClick={() => void startGenerate()}>
            生成需求文档
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" className="tc-description">
        从本机企业微信群同步聊天，整理后交给需求 Agent；也可粘贴会议纪要等材料。
      </Typography.Paragraph>

      <Radio.Group
        optionType="button"
        buttonStyle="solid"
        value={mode}
        onChange={(e) => setMode(e.target.value as Mode)}
        options={[
          { label: "企微群同步", value: "wecom" },
          { label: "粘贴 / 上传", value: "paste" },
        ]}
        style={{ marginBottom: 16 }}
      />

      <Form
        form={form}
        layout="vertical"
        initialValues={{
          sourceType: "wechat_chat",
          title: "未命名需求",
          limit: 50,
          moduleKey: preferredModuleKey || "uncategorized",
        }}
      >
        <Form.Item
          name="title"
          label="需求标题"
          rules={[{ required: true, message: "请输入标题" }]}
        >
          <Input placeholder="例如：平板断触与语音收音问题整理" />
        </Form.Item>

        <Form.Item
          name="moduleKey"
          label="功能模块"
          rules={[{ required: true, message: "请选择功能模块" }]}
          extra="按操作系统能力归属，便于左侧按模块导航"
        >
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="选择功能模块"
            options={moduleOptions}
          />
        </Form.Item>

        {mode === "wecom" ? (
          <>
            <Steps
              size="small"
              current={wecomStep}
              style={{ marginBottom: 16 }}
              items={[
                { title: "连接企微" },
                { title: "选择群" },
                { title: "同步消息" },
                { title: "生成文档" },
              ]}
            />

            <Spin spinning={bootLoading}>
              <Alert
                type={connected ? "success" : "warning"}
                showIcon
                icon={connected ? <CheckCircleOutlined /> : <WarningOutlined />}
                style={{ marginBottom: 16 }}
                message={
                  connected
                    ? "已连接本机企业微信（open-wechat-cli）"
                    : "尚未连上本机企业微信"
                }
                description={
                  bootWarning ? (
                    <Typography.Text type="secondary">{bootWarning}</Typography.Text>
                  ) : (
                    "请保持 PC 企业微信已登录；群列表来自本地会话，无需手填目录 ID。"
                  )
                }
                action={
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    onClick={() => void bootstrap()}
                  >
                    重新检测
                  </Button>
                }
              />
            </Spin>

            <Form.Item
              name="account"
              label="企微账号"
              rules={[{ required: true, message: "请选择账号" }]}
              hidden={accounts.length <= 1}
            >
              <Select
                placeholder="选择账号"
                options={accounts.map((a) => ({
                  value: a.id,
                  label: (
                    <Space>
                      <span>{a.label}</span>
                      <Tag color={a.ready ? "success" : "default"}>
                        {a.ready ? "可用" : a.keyStatus}
                      </Tag>
                    </Space>
                  ),
                }))}
              />
            </Form.Item>

            <Form.Item
              name="conv"
              label="沟通群"
              rules={[{ required: true, message: "请选择群" }]}
              extra={
                sessionLoading
                  ? "正在加载群列表…"
                  : `共 ${sessions.length} 个群，可搜索群名`
              }
            >
              <Select
                showSearch
                loading={sessionLoading}
                placeholder="搜索并选择企微群"
                options={sessionOptions}
                filterOption={(input, option) =>
                  String(option?.searchText || option?.label || "")
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
                notFoundContent={sessionLoading ? <Spin size="small" /> : "没有匹配的群"}
              />
            </Form.Item>

            <Form.Item
              name="limit"
              label="最近消息条数"
              rules={[{ required: true, message: "请填写条数" }]}
            >
              <InputNumber min={10} max={200} style={{ width: "100%" }} />
            </Form.Item>

            <Space wrap style={{ marginBottom: 12 }}>
              <Button
                type="primary"
                ghost
                icon={<CloudSyncOutlined />}
                loading={loadingPreview}
                disabled={!connected || !conv}
                onClick={() => void syncPreview(false)}
              >
                同步群消息
              </Button>
              <Button
                loading={loadingPreview}
                disabled={!connected || !conv}
                onClick={() => void syncPreview(true)}
              >
                强制刷新
              </Button>
              {previewMeta ? (
                <Tag color="blue">
                  已同步「{previewMeta.conv}」{previewMeta.count} 条
                </Tag>
              ) : null}
            </Space>

            <Form.Item
              name="content"
              label="消息预览（可编辑后再生成）"
              rules={[{ required: true, min: 10, message: "请先同步群消息" }]}
            >
              <Input.TextArea
                rows={12}
                showCount
                placeholder="选择群后点击「同步群消息」，预览内容可直接删改…"
              />
            </Form.Item>
          </>
        ) : (
          <>
            <Form.Item
              name="sourceType"
              label="材料来源"
              rules={[{ required: true, message: "请选择来源" }]}
            >
              <Radio.Group
                options={[
                  { label: "企业微信群聊", value: "wechat_chat" },
                  { label: "会议录音/头脑风暴纪要", value: "meeting_transcript" },
                  { label: "手工材料", value: "manual" },
                ]}
              />
            </Form.Item>
            <Form.Item
              name="content"
              label="原始内容"
              rules={[{ required: true, min: 10, message: "内容太短" }]}
            >
              <Input.TextArea rows={14} showCount placeholder="粘贴群聊记录或会议转写文本…" />
            </Form.Item>
            <Divider />
            <Upload.Dragger
              multiple={false}
              accept=".txt,.md,.markdown"
              beforeUpload={async (file) => {
                const text = await file.text();
                const titleFromFile = file.name.replace(/\.(txt|md|markdown)$/i, "");
                const currentTitle = form.getFieldValue("title");
                form.setFieldsValue({
                  content: text,
                  title: currentTitle === "未命名需求" ? titleFromFile : currentTitle,
                  sourceType: "meeting_transcript",
                });
                message.success(`已读取文件：${file.name}`);
                return false;
              }}
              showUploadList={false}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">也可拖拽 .txt / .md 会议纪要到此处</p>
            </Upload.Dragger>
          </>
        )}
      </Form>
    </Drawer>
  );
}
