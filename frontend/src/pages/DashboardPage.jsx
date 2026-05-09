import { useEffect, useMemo, useState } from "react";
import {
  AppstoreOutlined,
  BellOutlined,
  DeleteOutlined,
  EditOutlined,
  FireOutlined,
  LogoutOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyOutlined,
  SettingOutlined,
  SoundOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Form,
  Image,
  Input,
  Layout,
  List,
  Menu,
  Modal,
  Progress,
  Row,
  Select,
  Skeleton,
  Space,
  Spin,
  Statistic,
  Table,
  Tag,
  Typography,
  Upload,
  message,
} from "antd";
import api from "../api";
import { clearAuth } from "../auth";
import DeleteConfirmModal from "../components/DeleteConfirmModal";

const statusColorMap = {
  待处理: "gold",
  处理中: "blue",
  已处理: "green",
  已关闭: "default",
};

const statusOptions = ["待处理", "处理中", "已处理", "已关闭"];
const alarmTypeOptions = ["火灾", "急救", "治安", "自然灾害", "设备故障", "其他"];
const sourceOptions = ["Web", "移动端", "物联按钮", "短信"];
const roleOptions = [
  { label: "普通用户", value: "user" },
  { label: "管理员", value: "admin" },
];

function formatTime(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function StatusTag({ value }) {
  return <Tag color={statusColorMap[value] || "default"}>{value}</Tag>;
}

export default function DashboardPage({ user, onAuthChange }) {
  const [activeKey, setActiveKey] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [alarms, setAlarms] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [users, setUsers] = useState([]);
  const [alarmPagination, setAlarmPagination] = useState({ page: 1, page_size: 10, total: 0 });
  const [alarmFilters, setAlarmFilters] = useState({
    keyword: "",
    status: undefined,
    alarm_type: undefined,
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userDrawerOpen, setUserDrawerOpen] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [alarmDeleteTarget, setAlarmDeleteTarget] = useState(null);
  const [userDeleteTarget, setUserDeleteTarget] = useState(null);
  const [submittingAlarm, setSubmittingAlarm] = useState(false);
  const [submittingUser, setSubmittingUser] = useState(false);
  const [statusSavingId, setStatusSavingId] = useState(null);
  const [alarmDeleteLoading, setAlarmDeleteLoading] = useState(false);
  const [userDeleteLoading, setUserDeleteLoading] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [alarmForm] = Form.useForm();
  const [userForm] = Form.useForm();

  const isAdmin = user?.role === "admin";

  const menuItems = useMemo(() => {
    const items = [
      { key: "overview", icon: <AppstoreOutlined />, label: "总览看板" },
      { key: "alarms", icon: <FireOutlined />, label: "报警管理" },
      { key: "notifications", icon: <BellOutlined />, label: "通知中心" },
    ];
    if (isAdmin) {
      items.push({ key: "users", icon: <UserOutlined />, label: "用户管理" });
    }
    return items;
  }, [isAdmin]);

  const loadData = async (page = alarmPagination.page, pageSize = alarmPagination.page_size, nextFilters = alarmFilters) => {
    setLoading(true);
    try {
      const alarmParams = {
        page,
        page_size: pageSize,
      };
      if (nextFilters.keyword) alarmParams.keyword = nextFilters.keyword;
      if (nextFilters.status) alarmParams.status = nextFilters.status;
      if (nextFilters.alarm_type) alarmParams.alarm_type = nextFilters.alarm_type;

      const requests = [
        api.get("/stats/overview"),
        api.get("/alarms", { params: alarmParams }),
        api.get("/notifications", { params: { limit: 20 } }),
      ];
      if (isAdmin) {
        requests.push(api.get("/admin/users"));
      }

      const [statsRes, alarmRes, notificationRes, usersRes] = await Promise.all(requests);
      setStats(statsRes.data);
      setAlarms(alarmRes.data.items);
      setAlarmPagination({
        page,
        page_size: pageSize,
        total: alarmRes.data.total,
      });
      setNotifications(notificationRes.data);
      if (isAdmin && usersRes) {
        setUsers(usersRes.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData().catch(() => {});
    const handleAuthChange = () => onAuthChange?.();
    window.addEventListener("alarm:auth-change", handleAuthChange);
    return () => window.removeEventListener("alarm:auth-change", handleAuthChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const overviewCards = useMemo(() => {
    if (!stats) return [];
    const closedRate = stats.total ? Math.round((stats.closed / stats.total) * 100) : 0;
    return [
      { title: "报警总数", value: stats.total, icon: <FireOutlined /> },
      { title: "待处理", value: stats.pending, icon: <SafetyOutlined /> },
      { title: "处理中", value: stats.processing, icon: <SoundOutlined /> },
      { title: "已闭环", value: stats.closed, icon: <AppstoreOutlined /> },
      { title: "闭环率", value: `${closedRate}%`, icon: <SettingOutlined /> },
    ];
  }, [stats]);

  const refreshCurrent = async () => {
    await loadData(alarmPagination.page, alarmPagination.page_size, alarmFilters);
  };

  const showAlarmDetail = (record) => {
    Modal.info({
      title: "报警详情",
      width: 720,
      okText: "知道了",
      content: (
        <Descriptions column={1} bordered size="small" style={{ marginTop: 16 }}>
          <Descriptions.Item label="标题">{record.title}</Descriptions.Item>
          <Descriptions.Item label="类型">{record.alarm_type}</Descriptions.Item>
          <Descriptions.Item label="来源终端">{record.source_terminal}</Descriptions.Item>
          <Descriptions.Item label="位置">{record.location}</Descriptions.Item>
          <Descriptions.Item label="状态">
            <StatusTag value={record.status} />
          </Descriptions.Item>
          <Descriptions.Item label="报警人">{record.reporter_name}</Descriptions.Item>
          <Descriptions.Item label="联系电话">{record.reporter_phone || "未填写"}</Descriptions.Item>
          <Descriptions.Item label="描述">{record.description}</Descriptions.Item>
          <Descriptions.Item label="图片">{record.image_path ? <Image width={160} src={record.image_path} /> : "未上传"}</Descriptions.Item>
        </Descriptions>
      ),
    });
  };

  const handleCreateAlarm = async (values) => {
    const formData = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        formData.append(key, value);
      }
    });
    if (uploadFile) {
      formData.append("file", uploadFile);
    }
    setSubmittingAlarm(true);
    try {
      await api.post("/alarms", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      message.success("报警已成功提交");
      alarmForm.resetFields();
      setUploadFile(null);
      setDrawerOpen(false);
      await refreshCurrent();
    } finally {
      setSubmittingAlarm(false);
    }
  };

  const handleStatusChange = async (alarmId, status) => {
    setStatusSavingId(alarmId);
    try {
      await api.patch(`/alarms/${alarmId}/status`, { status });
      message.success("报警状态已更新");
      await refreshCurrent();
    } finally {
      setStatusSavingId(null);
    }
  };

  const handleDeleteAlarm = async () => {
    if (!alarmDeleteTarget) return;
    setAlarmDeleteLoading(true);
    try {
      await api.delete(`/alarms/${alarmDeleteTarget.id}`);
      message.success("报警已删除");
      setAlarmDeleteTarget(null);
      await refreshCurrent();
    } finally {
      setAlarmDeleteLoading(false);
    }
  };

  const openCreateUser = () => {
    setEditUser(null);
    userForm.resetFields();
    userForm.setFieldsValue({ role: "user" });
    setUserDrawerOpen(true);
  };

  const openEditUser = (record) => {
    setEditUser(record);
    userForm.setFieldsValue({
      username: record.username,
      full_name: record.full_name,
      phone: record.phone,
      role: record.role,
      password: "",
    });
    setUserDrawerOpen(true);
  };

  const handleSaveUser = async (values) => {
    setSubmittingUser(true);
    try {
      if (editUser) {
        const payload = {
          full_name: values.full_name,
          phone: values.phone || "",
          role: values.role,
        };
        if (values.password) {
          payload.password = values.password;
        }
        await api.patch(`/admin/users/${editUser.id}`, payload);
        message.success("用户信息已更新");
      } else {
        await api.post("/admin/users", {
          username: values.username,
          password: values.password,
          full_name: values.full_name,
          phone: values.phone || "",
          role: values.role,
        });
        message.success("用户已创建");
      }
      setUserDrawerOpen(false);
      setEditUser(null);
      userForm.resetFields();
      await loadData(alarmPagination.page, alarmPagination.page_size, alarmFilters);
    } finally {
      setSubmittingUser(false);
    }
  };

  const handleResetPassword = (record) => {
    Modal.confirm({
      title: "重置密码",
      content: `确认将用户「${record.full_name}」的密码重置为 123456 吗？`,
      okText: "确认重置",
      cancelText: "取消",
      centered: true,
      onOk: async () => {
        await api.patch(`/admin/users/${record.id}`, {
          full_name: record.full_name,
          phone: record.phone || "",
          role: record.role,
          password: "123456",
        });
        message.success("密码已重置为 123456");
        await loadData(alarmPagination.page, alarmPagination.page_size, alarmFilters);
      },
    });
  };

  const handleDeleteUser = (record) => {
    Modal.confirm({
      title: "删除用户",
      content: `删除后用户「${record.full_name}」将无法继续登录，且该操作不可恢复。`,
      okText: "确认删除",
      cancelText: "取消",
      okButtonProps: { danger: true },
      centered: true,
      onOk: async () => {
        setUserDeleteLoading(true);
        try {
          await api.delete(`/admin/users/${record.id}`);
          message.success("用户已删除");
          await loadData(alarmPagination.page, alarmPagination.page_size, alarmFilters);
        } finally {
          setUserDeleteLoading(false);
        }
      },
    });
  };

  const alarmColumns = [
    {
      title: "报警标题",
      dataIndex: "title",
      render: (value, record) => (
        <Space direction="vertical" size={2}>
          <Typography.Text strong>{value}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.alarm_type} · {record.source_terminal}
          </Typography.Text>
        </Space>
      ),
    },
    { title: "地点", dataIndex: "location" },
    {
      title: "状态",
      dataIndex: "status",
      render: (value, record) =>
        isAdmin ? (
          <Select
            value={value}
            style={{ width: 120 }}
            size="small"
            options={statusOptions.map((item) => ({ label: item, value: item }))}
            onChange={(next) => handleStatusChange(record.id, next)}
            loading={statusSavingId === record.id}
          />
        ) : (
          <StatusTag value={value} />
        ),
    },
    {
      title: "报警人",
      dataIndex: "reporter_name",
      render: (value, record) => (
        <Space direction="vertical" size={2}>
          <span>{value}</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.reporter_phone || "未填写"}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "时间",
      dataIndex: "created_at",
      render: (value) => formatTime(value),
    },
    {
      title: "操作",
      render: (_, record) => (
        <Space>
          <Button size="small" onClick={() => showAlarmDetail(record)}>
            查看
          </Button>
          {isAdmin ? (
            <Button danger size="small" icon={<DeleteOutlined />} onClick={() => setAlarmDeleteTarget(record)}>
              删除
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  const userColumns = [
    {
      title: "用户名",
      dataIndex: "username",
    },
    {
      title: "姓名",
      dataIndex: "full_name",
    },
    {
      title: "手机号",
      dataIndex: "phone",
      render: (value) => value || "未填写",
    },
    {
      title: "角色",
      dataIndex: "role",
      render: (value) => <Tag color={value === "admin" ? "red" : "blue"}>{value === "admin" ? "管理员" : "普通用户"}</Tag>,
    },
    {
      title: "报警数量",
      dataIndex: "alarm_count",
    },
    {
      title: "创建时间",
      dataIndex: "created_at",
      render: (value) => formatTime(value),
    },
    {
      title: "操作",
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEditUser(record)}>
            编辑
          </Button>
          <Button size="small" onClick={() => handleResetPassword(record)}>
            重置密码
          </Button>
          {record.username !== "admin" ? (
            <Button danger size="small" icon={<DeleteOutlined />} onClick={() => handleDeleteUser(record)} loading={userDeleteLoading}>
              删除
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  const renderOverview = () => (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <div className="hero-card">
        <div>
          <Typography.Text className="eyebrow">城市应急协同中心</Typography.Text>
          <Typography.Title level={2} style={{ marginTop: 8 }}>
            报警从提交到处理，所有流转都可追踪
          </Typography.Title>
          <Typography.Paragraph style={{ maxWidth: 760, marginBottom: 0 }}>
            这里展示报警闭环的真实数据。管理员可以切换到对应版块做用户维护、报警处理和通知跟进，普通用户则可以直接发起新的报警。
          </Typography.Paragraph>
        </div>
        <div className="hero-badge">
          <SafetyOutlined />
          <span>{isAdmin ? "管理员模式" : "用户模式"}</span>
        </div>
      </div>

      <Row gutter={[16, 16]}>
        {loading && !stats
          ? Array.from({ length: 5 }).map((_, index) => (
              <Col xs={24} sm={12} lg={8} xl={4} key={index}>
                <Card>
                  <Skeleton active paragraph={false} />
                </Card>
              </Col>
            ))
          : overviewCards.map((item) => (
              <Col xs={24} sm={12} lg={8} xl={4} key={item.title}>
                <Card className="stat-card" bordered={false}>
                  <Statistic title={item.title} value={item.value} prefix={item.icon} />
                </Card>
              </Col>
            ))}
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title="近 7 日报警走势" bordered={false} className="panel-card">
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              {stats?.daily?.map((item) => (
                <div key={item.date}>
                  <Space style={{ width: "100%", justifyContent: "space-between" }}>
                    <Typography.Text>{item.date}</Typography.Text>
                    <Typography.Text strong>{item.count} 起</Typography.Text>
                  </Space>
                  <Progress percent={Math.min(item.count * 20, 100)} showInfo={false} size="small" />
                </div>
              ))}
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="最近通知" bordered={false} className="panel-card">
            {loading ? (
              <Spin />
            ) : (
              <List
                dataSource={notifications.slice(0, 5)}
                renderItem={(item) => (
                  <List.Item>
                    <List.Item.Meta
                      avatar={<Avatar style={{ background: item.level === "warning" ? "#faad14" : "#1677ff" }} />}
                      title={item.title}
                      description={formatTime(item.created_at)}
                    />
                  </List.Item>
                )}
              />
            )}
          </Card>
        </Col>
      </Row>
    </Space>
  );

  const renderAlarms = () => (
    <Card
      title="报警管理"
      extra={
        <Space>
          <Tag color="blue">真实数据库数据</Tag>
          <Button icon={<ReloadOutlined />} onClick={refreshCurrent}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setDrawerOpen(true)}>
            发起报警
          </Button>
        </Space>
      }
      bordered={false}
      className="panel-card"
    >
      <Space wrap className="filter-bar" style={{ marginBottom: 16 }}>
        <Input
          placeholder="按标题、位置、报警人搜索"
          allowClear
          value={alarmFilters.keyword}
          onChange={(e) => setAlarmFilters((prev) => ({ ...prev, keyword: e.target.value }))}
          onPressEnter={() => loadData(1, alarmPagination.page_size, alarmFilters)}
          style={{ width: 260 }}
        />
        <Select
          allowClear
          placeholder="报警状态"
          style={{ width: 160 }}
          value={alarmFilters.status}
          options={statusOptions.map((item) => ({ label: item, value: item }))}
          onChange={(value) => setAlarmFilters((prev) => ({ ...prev, status: value }))}
        />
        <Select
          allowClear
          placeholder="报警类型"
          style={{ width: 160 }}
          value={alarmFilters.alarm_type}
          options={alarmTypeOptions.map((item) => ({ label: item, value: item }))}
          onChange={(value) => setAlarmFilters((prev) => ({ ...prev, alarm_type: value }))}
        />
        <Button type="primary" onClick={() => loadData(1, alarmPagination.page_size, alarmFilters)}>
          筛选
        </Button>
      </Space>
      <Table
        rowKey="id"
        columns={alarmColumns}
        dataSource={alarms}
        loading={loading}
        scroll={{ x: 1100 }}
        pagination={{
          current: alarmPagination.page,
          pageSize: alarmPagination.page_size,
          total: alarmPagination.total,
          showSizeChanger: true,
          onChange: (page, pageSize) => loadData(page, pageSize, alarmFilters),
        }}
      />
    </Card>
  );

  const renderNotifications = () => (
    <Card
      title="通知中心"
      extra={<Button icon={<ReloadOutlined />} onClick={refreshCurrent}>刷新</Button>}
      bordered={false}
      className="panel-card"
    >
      {loading ? (
        <Spin />
      ) : (
        <List
          itemLayout="vertical"
          dataSource={notifications}
          renderItem={(item) => (
            <List.Item
              key={item.id}
              className={item.is_read ? "notify-item read" : "notify-item unread"}
              actions={[
                item.is_read ? (
                  <span key="read">已读</span>
                ) : (
                  <Button
                    key="mark"
                    type="link"
                    onClick={async () => {
                      await api.patch(`/notifications/${item.id}/read`);
                      message.success("通知已标记为已读");
                      await refreshCurrent();
                    }}
                  >
                    标记已读
                  </Button>
                ),
              ]}
            >
              <List.Item.Meta
                avatar={<Avatar style={{ background: item.level === "warning" ? "#faad14" : "#1677ff" }} />}
                title={item.title}
                description={formatTime(item.created_at)}
              />
              <Typography.Paragraph style={{ marginBottom: 0 }}>{item.content}</Typography.Paragraph>
            </List.Item>
          )}
        />
      )}
    </Card>
  );

  const renderUsers = () => (
    <Card
      title="用户管理"
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={refreshCurrent}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateUser}>
            新增用户
          </Button>
        </Space>
      }
      bordered={false}
      className="panel-card"
    >
      <Table rowKey="id" columns={userColumns} dataSource={users} loading={loading} pagination={false} scroll={{ x: 1000 }} />
    </Card>
  );

  return (
    <Layout className="app-layout">
      <Layout.Sider breakpoint="lg" collapsedWidth="0" className="app-sider">
        <div className="brand-block">
          <div className="brand-logo">云警</div>
          <div>
            <Typography.Title level={4} style={{ margin: 0, color: "#fff" }}>
              公共安全多终端报警云协同系统
            </Typography.Title>
            <Typography.Text style={{ color: "rgba(255,255,255,0.7)" }}>统一调度 · 快速闭环</Typography.Text>
          </div>
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[activeKey]} items={menuItems} onClick={(info) => setActiveKey(info.key)} />
        <div className="sider-footer">
          <Typography.Text style={{ color: "rgba(255,255,255,0.7)" }}>当前账号</Typography.Text>
          <div className="current-user">
            <Avatar>{user?.full_name?.slice(0, 1) || "用"}</Avatar>
            <div>
              <Typography.Text strong style={{ color: "#fff" }}>
                {user?.full_name}
              </Typography.Text>
              <div style={{ color: "rgba(255,255,255,0.6)" }}>{isAdmin ? "管理员" : "普通用户"}</div>
            </div>
          </div>
          <Button block icon={<LogoutOutlined />} onClick={clearAuth} style={{ marginTop: 16 }}>
            退出登录
          </Button>
        </div>
      </Layout.Sider>

      <Layout className="app-main">
        <Layout.Header className="app-header">
          <Space size={12}>
            <Badge count={notifications.filter((item) => !item.is_read).length} size="small">
              <Button shape="circle" icon={<BellOutlined />} />
            </Badge>
            <div>
              <Typography.Text type="secondary">欢迎回来</Typography.Text>
              <div className="header-title">公共安全多终端报警云协同系统</div>
            </div>
          </Space>
          <Space>
            <Button icon={<ReloadOutlined />} onClick={refreshCurrent}>
              刷新数据
            </Button>
            {activeKey === "overview" || activeKey === "alarms" ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setDrawerOpen(true)}>
                发起报警
              </Button>
            ) : null}
          </Space>
        </Layout.Header>

        <Layout.Content className="app-content">
          {activeKey === "overview" ? renderOverview() : null}
          {activeKey === "alarms" ? renderAlarms() : null}
          {activeKey === "notifications" ? renderNotifications() : null}
          {activeKey === "users" && isAdmin ? renderUsers() : null}
        </Layout.Content>
      </Layout>

      <Drawer title="发起报警" open={drawerOpen} onClose={() => setDrawerOpen(false)} width={520} destroyOnClose>
        <Form
          form={alarmForm}
          layout="vertical"
          onFinish={handleCreateAlarm}
          initialValues={{ source_terminal: "Web" }}
          requiredMark={false}
        >
          <Form.Item label="报警标题" name="title" rules={[{ required: true, message: "请输入报警标题" }]}>
            <Input placeholder="请输入报警标题" />
          </Form.Item>
          <Form.Item label="报警类型" name="alarm_type" rules={[{ required: true, message: "请选择报警类型" }]}>
            <Select placeholder="请选择报警类型" options={alarmTypeOptions.map((item) => ({ label: item, value: item }))} />
          </Form.Item>
          <Form.Item label="来源终端" name="source_terminal">
            <Select options={sourceOptions.map((item) => ({ label: item, value: item }))} />
          </Form.Item>
          <Form.Item label="位置" name="location" rules={[{ required: true, message: "请输入位置" }]}>
            <Input placeholder="请输入报警位置" />
          </Form.Item>
          <Form.Item label="报警人" name="reporter_name" rules={[{ required: true, message: "请输入报警人" }]}>
            <Input placeholder="请输入报警人" />
          </Form.Item>
          <Form.Item label="联系电话" name="reporter_phone">
            <Input placeholder="请输入联系电话" />
          </Form.Item>
          <Form.Item label="现场描述" name="description" rules={[{ required: true, message: "请输入现场描述" }]}>
            <Input.TextArea rows={4} placeholder="请描述报警现场情况" />
          </Form.Item>
          <Form.Item label="现场图片">
            <Upload
              beforeUpload={(file) => {
                setUploadFile(file);
                return false;
              }}
              maxCount={1}
              showUploadList={false}
            >
              <Button>选择图片</Button>
            </Upload>
            <div style={{ marginTop: 8 }}>
              <Typography.Text type={uploadFile ? "success" : "secondary"}>
                {uploadFile ? `已选择：${uploadFile.name}` : "未选择图片，报警也可以正常提交"}
              </Typography.Text>
            </div>
          </Form.Item>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={() => setDrawerOpen(false)}>取消</Button>
            <Button type="primary" htmlType="submit" loading={submittingAlarm}>
              提交报警
            </Button>
          </Space>
        </Form>
      </Drawer>

      <Drawer
        title={editUser ? "编辑用户" : "新增用户"}
        open={userDrawerOpen}
        onClose={() => setUserDrawerOpen(false)}
        width={520}
        destroyOnClose
      >
        <Form
          form={userForm}
          layout="vertical"
          onFinish={handleSaveUser}
          initialValues={{ role: "user" }}
          requiredMark={false}
        >
          <Form.Item
            label="用户名"
            name="username"
            rules={[{ required: true, message: "请输入用户名" }]}
          >
            <Input placeholder="请输入用户名" disabled={Boolean(editUser)} />
          </Form.Item>
          <Form.Item
            label="姓名"
            name="full_name"
            rules={[{ required: true, message: "请输入姓名" }]}
          >
            <Input placeholder="请输入姓名" />
          </Form.Item>
          <Form.Item label="手机号" name="phone">
            <Input placeholder="请输入手机号" />
          </Form.Item>
          <Form.Item label="角色" name="role" rules={[{ required: true, message: "请选择角色" }]}>
            <Select options={roleOptions} />
          </Form.Item>
          <Form.Item
            label={editUser ? "重置密码" : "初始密码"}
            name="password"
            rules={
              editUser
                ? []
                : [{ required: true, message: "请输入初始密码" }]
            }
          >
            <Input.Password placeholder={editUser ? "留空则不修改密码" : "请输入初始密码"} />
          </Form.Item>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={() => setUserDrawerOpen(false)}>取消</Button>
            <Button type="primary" htmlType="submit" loading={submittingUser}>
              保存用户
            </Button>
          </Space>
        </Form>
      </Drawer>

      <DeleteConfirmModal
        open={Boolean(alarmDeleteTarget)}
        alarm={alarmDeleteTarget}
        onCancel={() => setAlarmDeleteTarget(null)}
        onConfirm={handleDeleteAlarm}
        loading={alarmDeleteLoading}
      />
    </Layout>
  );
}
