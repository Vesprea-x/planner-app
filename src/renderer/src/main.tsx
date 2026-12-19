import React from 'react'
import { createRoot } from 'react-dom/client'
import { App as AntdApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { HashRouter } from 'react-router-dom'
import { App } from './App'
import './styles.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('找不到应用挂载节点')
}

createRoot(rootElement).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#5B8C85',
          colorInfo: '#5B8C85',
          colorSuccess: '#5B8C85',
          colorBgLayout: '#F7F7F5',
          colorBgContainer: '#FFFFFF',
          colorText: '#2C2C2C',
          colorTextSecondary: '#8A8A8A',
          borderRadius: 12,
          fontFamily: '"PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif'
        }
      }}
    >
      <AntdApp>
        <HashRouter>
          <App />
        </HashRouter>
      </AntdApp>
    </ConfigProvider>
  </React.StrictMode>
)
