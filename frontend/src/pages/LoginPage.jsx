import { useState } from "react";
import { LockOutlined, PhoneOutlined, SafetyCertificateOutlined, UserOutlined } from "@ant-design/icons";
import { Button, Card, Col, Form, Input, Row, Tabs, Typography, message } from "antd";
import { z } from "zod";
import api from "../api";
import { saveAuth } from "../auth";

const loginSchema = z.object({
  username: z.string().min(3, "用户名至少 3 个字符"),
  password: z.string().min(6, "密码至少 6 位"),
});

const registerSchema = z.object({
  username: z.string().min(3, "用户名至少 3 个字符"),
  full_name: z.string().min(1, "请输入姓名"),
  phone: z.string().optional(),
  password: z.string().min(6, "密码至少 6 位"),
});

const demoTips = [
  "管理员账号可直接处理报警状态并删除记录。",
  "普通用户可发起报警并查看自己提交的记录。",
  "系统已内置演示数据，打开页面即可看到内容。",
];

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [loginForm] = Form.useForm();
  const [registerForm] = Form.useForm();

  const handleLogin = async (values) => {
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      message.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", parsed.data);
      saveAuth(data.access_token, data.user);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (values) => {
    const parsed = registerSchema.safeParse(values);
    if (!parsed.success) {
      message.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/auth/register", parsed.data);
      saveAuth(data.access_token, data.user);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-glow auth-glow-left" />
      <div className="auth-glow auth-glow-right" />
      <Row align="middle" justify="center" className="auth-grid">
        <Col xs={24} lg={11}>
          <div className="auth-copy">
            <Typography.Text className="eyebrow">公共安全多终端报警云协同系统</Typography.Text>
            <Typography.Title className="auth-title">
              报警、通知、响应，全部在一个闭环里完成
            </Typography.Title>
            <Typography.Paragraph className="auth-subtitle">
              这是一个真实可运行的公共安全多终端报警云协同系统，支持用户登录、发起报警、状态流转、通知中心和统计概览。
            </Typography.Paragraph>
            <div className="auth-tip-list">
              {demoTips.map((tip) => (
                <div className="auth-tip-item" key={tip}>
                  <SafetyCertificateOutlined />
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>
        </Col>
        <Col xs={24} lg={10}>
          <Card className="auth-card" bordered={false}>
            <Tabs
              defaultActiveKey="login"
              items={[
                {
                  key: "login",
                  label: "登录",
                  children: (
                    <Form form={loginForm} layout="vertical" onFinish={handleLogin} requiredMark={false}>
                      <Form.Item
                        label="用户名"
                        name="username"
                        rules={[{ required: true, message: "请输入用户名" }]}
                      >
                        <Input prefix={<UserOutlined />} placeholder="请输入用户名" />
                      </Form.Item>
                      <Form.Item
                        label="密码"
                        name="password"
                        rules={[{ required: true, message: "请输入密码" }]}
                      >
                        <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
                      </Form.Item>
                      <Button type="primary" htmlType="submit" block loading={loading}>
                        立即登录
                      </Button>
                    </Form>
                  ),
                },
                {
                  key: "register",
                  label: "注册",
                  children: (
                    <Form form={registerForm} layout="vertical" onFinish={handleRegister} requiredMark={false}>
                      <Form.Item
                        label="用户名"
                        name="username"
                        rules={[{ required: true, message: "请输入用户名" }]}
                      >
                        <Input prefix={<UserOutlined />} placeholder="请输入用户名" />
                      </Form.Item>
                      <Form.Item
                        label="姓名"
                        name="full_name"
                        rules={[{ required: true, message: "请输入姓名" }]}
                      >
                        <Input placeholder="请输入姓名" />
                      </Form.Item>
                      <Form.Item label="手机号" name="phone">
                        <Input prefix={<PhoneOutlined />} placeholder="请输入手机号" />
                      </Form.Item>
                      <Form.Item
                        label="密码"
                        name="password"
                        rules={[{ required: true, message: "请输入密码" }]}
                      >
                        <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
                      </Form.Item>
                      <Button type="primary" htmlType="submit" block loading={loading}>
                        创建账号
                      </Button>
                    </Form>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
