export const categories=[
 {id:'instance',name:'通用',group:'工作台',description:'实例名称、启动与协作偏好',keywords:'存储 空间 构建 清理 安装包 恢复 开机 登录 启动 自动启动 后台 自启动 个人 用户 Agent USER.md BOT.md 称呼'},
 {id:'appearance',name:'外观',group:'工作台',description:'更改立即生效并自动保存',keywords:'桌面背景 AI生成背景图 AI 生成背景图 壁纸 本地图片 雪山晨光 默认背景 书山初照 风起书页 一页行舟 釉白玉兰 游墨 织光 星仪 青瓷回响 绯色折光 月下星轨 浅色 深色 主题 动效'},
 {id:'desktop',name:'桌面',group:'工作台',description:'Dock 大小与桌面管理',keywords:'程序坞 图标大小 排序 新增桌面'},
 {id:'ai',name:'AI 服务',group:'连接与隐私',description:'连接与调用方案',keywords:'执行端 Codex CLI App Server 模型配置 推理 并发 API Key 密钥 OpenAI 生图'},
 {id:'communication',name:'内网通信',group:'连接与隐私',description:'本机名称、网络与接收权限',keywords:'设备名称 发现 节点 配对 允许 消息 授权 在线 下线'},
 {id:'privacy',name:'数据与隐私',group:'连接与隐私',description:'管理本机的对话与操作记录',keywords:'对话正文 归档 记录 Agent 路由 采集'},
] as const;

// Dedicated entry points from apps and the taskbar, outside the settings catalogue.
export const supportPages=[
 {id:'diagnostics',name:'服务诊断',description:'检查任务归档与服务状态'},
 {id:'runtime',name:'运行与后台',description:'检查后台服务与应用'},
] as const;
export type SettingsTab=typeof categories[number]['id']|typeof supportPages[number]['id'];

export function matchingCategories(query:string) {
  const terms=query.normalize('NFKC').toLowerCase().trim().split(/\s+/);
  return categories.filter(({name,description,keywords,group})=>{
    const words=[name,description,keywords,group].join(' ').toLowerCase();
    return terms.every(term=>words.includes(term));
  });
}
