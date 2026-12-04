import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Input } from "antd";
import { useState, type ReactNode } from "react";
import { navigateApp } from "../../app/router";
import { PlatformBrand } from "../../components/PlatformBrand";
import { loginWithMockAccount } from "../../features/auth/mockAuth";

interface LoginValues {
  username: string;
  password: string;
}

// 使用柱状图物料的初始数据绘制静态缩略图，登录页无需加载 ECharts。
const sales = [
  ["一月", 120], ["二月", 200], ["三月", 150],
  ["四月", 260], ["五月", 180], ["六月", 320],
] as const;

function CanvasIllustration(): ReactNode {
  return (
    <figure className="login-canvas" aria-label="画布中选中的月度销量柱状图">
      <div className="login-canvas__ruler" aria-hidden="true">
        {[0, 120, 240, 360, 480].map((tick) => <span key={tick}>{tick}</span>)}
      </div>
      <div className="login-canvas__selection">
        <div className="login-canvas__chart">
          <strong>月度销量</strong>
          <div className="login-canvas__plot">
            {sales.map(([month, value]) => (
              <div className="login-canvas__column" key={month}>
                <div className="login-canvas__bar" style={{ height: `${value / 4}%` }}><span>{value}</span></div>
                <span className="login-canvas__month">{month}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption><span>柱状图</span><span>480 × 300 px</span></figcaption>
    </figure>
  );
}

export function LoginPage(): ReactNode {
  const [error, setError] = useState<string | null>(null);
  const login = ({ username, password }: LoginValues): void => {
    try {
      loginWithMockAccount(username, password);
      navigateApp("/workspace", true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "登录失败，请重试");
    }
  };

  return (
    <main className="login-page">
      <section className="login-studio" aria-label="VisCraft 可视化页面编辑器">
        <PlatformBrand />
        <div className="login-studio__sheet">
          <h2>可视化页面编辑器</h2>
          <CanvasIllustration />
        </div>
      </section>
      <section className="login-form-area">
        <div className="login-form">
          <h1>登录工作台</h1>
          <Form<LoginValues> layout="vertical" onFinish={login} onValuesChange={() => setError(null)}
            requiredMark={false} initialValues={{ username: "admin", password: "123456" }}>
            <Form.Item name="username" label="账号" rules={[{ required: true, whitespace: true, message: "请输入账号" }]}>
              <Input prefix={<UserOutlined />} size="large" autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: "请输入密码" }]}>
              <Input.Password prefix={<LockOutlined />} size="large" autoComplete="current-password" />
            </Form.Item>
            {error && <Alert showIcon type="error" message={error} />}
            <Button aria-label="登录" block htmlType="submit" size="large" type="primary">登录</Button>
          </Form>
        </div>
      </section>
    </main>
  );
}
