import { useId, type CSSProperties, type ReactNode } from 'react';
import './motion-icon.css';
import { motionMaterials } from './motion-materials';
export { motionMaterials };
export type MotionIconName = keyof typeof motionIcons;
export const motionIcons = {
  create: ['新建任务', '蓝笔落下，勾选最后一项后抬起', '新增 计划 待办 时间管理'],
  capture: ['快速收集', '纸飞机滑入收件托盘，托盘轻沉', '收集 收件箱 时间管理'],
  undo: ['撤销', '弯箭头轻转，釉面掠过高光', '撤回 时间管理'],
  redo: ['重做', '弯箭头轻转，釉面掠过高光', '恢复 时间管理'],
  projects: ['全部项目', '内页上移，封面轻落', '目录 文件夹 项目'],
  flag: ['标旗项目', '旗杆微倾，旗面映光', '标记 旗帜 项目'],
  archive: ['归档项目', '盒盖轻抬，随后合拢', '归档 收纳 项目'],
  restore: ['恢复项目', '盒盖抬起，取出标记上移', '归档 恢复 项目'],
  blocks: ['组件浏览', '顶部的蓝色模块抬起，沿棱线归位', '组件库 模块 网格'],
  design: ['设计规范', '笔尖贴着纸面划出高亮', '绘制 设计 组件库'],
  measure: ['尺寸实测', '笔尖沿刻度尺滑动，刻度边缘闪过反光', '尺子 测量 组件库'],
  guide: ['AI 指南', '右页绕书脊翻到左侧，页影随之移动', '手册 文档 组件库'],
  directory: ['左侧边栏', '侧栏向内收起，正文横线平移', '目录 面板 项目结构 列表'],
  inspector: ['检查器', '右栏向右收起，内容随之展开', '右侧栏 时间管理'],
  back: ['后退', '整支箭头向左轻移，釉面映光', '返回 上一步'],
  forward: ['前进', '整支箭头向右轻移，釉面映光', '下一步'],
  more: ['更多操作', '三个圆点依次跃起', '菜单 溢出'],
  search: ['搜索', '镜柄轻转，高光扫过', '查找 检索'],
  help: ['帮助', '问号弧面亮起，圆点随之映光', '说明 图例'],
  filter: ['筛选', '两枚圆点落入漏斗', '过滤 能力'],
  monitor: ['跟随系统', '亮光扫过山景，机身微倾', '外观 主题 组件库'],
  expand: ['展开菜单', '折角下移，釉面映光', '更多 下拉'],
  orbit: ['自动环绕', '卫星绕行，经过星球背面时隐去', '轨道 行星 3D'],
  sun: ['浅色图谱', '云层滑开，日轮升起', '太阳 白天 亮色 主题'],
  moon: ['深色图谱', '月牙浮起，星光依次闪烁', '月亮 夜晚 暗色 主题'],
  labels: ['更多名称', '薄荷绿字卡与杏色瓷板交错展开', '标签 字体 文字'],
  pause: ['暂停动效', '两枚瓷面键依次轻抬，釉面映光', '停止 播放'],
  play: ['继续动效', '三角向前轻移，亮光掠过釉面', '播放 恢复 运行'],
  refresh: ['刷新', '上方蓝箭向右、下方橙箭向左同时错开，顺时针转一圈后归位', '重载 同步 更新'],
  save: ['保存', '写保护滑片合拢，指示灯亮起', '存盘 文件 磁盘 写入'],
  copy: ['复制', '两页文稿沿对角线分开后叠回', '副本 拷贝 复制文本 文件'],
  paste: ['粘贴', '纸页推入夹板，压夹落下', '剪贴板 贴入 插入'],
  cut: ['剪切', '两片刀刃绕铰钉合拢，手柄随后复位', '剪刀 裁剪 剪贴板'],
  delete: ['删除', '桶盖绕左侧掀开，提手随盖回落', '垃圾桶 移除 清空 回收站'],
  print: ['打印', '输入纸张下送，印好的页面从出纸口滑出', '打印机 输出 文档'],
  download: ['下载', '箭头落入托盘，托盘轻沉', '文件 传输 导入 接收 本地'],
  upload: ['上传', '箭头从托盘升起，状态灯响应', '文件 传输 导出 发送 云端'],
  share: ['分享', '信号沿两条连线依次传到端点', '转发 分发 共享 节点'],
  link: ['链接', '两枚链环相向扣紧，连接段映光', '超链接 网址 地址 关联'],
  lock: ['锁定', '锁梁抬起后扣回锁体', '权限 安全 密码 加锁 保护'],
  unlock: ['解锁', '开口锁梁向左轻移，锁芯映光', '权限 安全 密码 开放'],
  home: ['首页', '门扇打开一条缝，窗灯亮起', '主页 住宅 返回 起始页'],
  settings: ['设置', '齿轮绕固定轴心转过一个齿位', '偏好 配置 参数 齿轮 管理'],
  bell: ['通知', '铃身轻摆，铃舌反向敲击', '提醒 铃铛 消息 提示'],
  calendar: ['日历', '上层日期页上滑露出下页，装订环保持固定', '日期 月历 日程 今天'],
  clock: ['时钟', '分针快进一刻，时针跟随', '时间 历史 最近 时长'],
  alarm: ['闹钟', '两侧铃盖交替摆动，敲锤左右轻敲', '定时 提醒 叫醒 倒计时'],
  favorite: ['收藏', '星面保持稳定，两处釉光先后闪过', '星标 喜欢 关注 加星'],
  bookmark: ['书签', '书签沿封面下滑，折角靠近页边', '稍后阅读 标记 阅读 书本'],
  mail: ['邮件', '信纸露出信封，封口处的邮戳映光', '收件 信封 邮箱 发信'],
  chat: ['对话', '前后气泡错开，输入圆点依次跳动', '聊天 消息 会话 评论 回复'],
  contacts: ['联系人', '成员从两侧靠近，主头像轻轻点头', '用户 团队 成员 伙伴 搭档 人员'],
  chart: ['统计', '柱形依次升高，趋势线端点亮起', '数据 分析 报表 柱状图 趋势'],
  camera: ['相机', '快门按下，镜头对焦，闪光灯亮起', '拍照 摄影 截图 快照'],
  image: ['图片', '日轮从山后升起，近景与远景错动', '相册 照片 图像 插图'],
  location: ['定位', '图钉升起后落回地图，地图上的目标点亮起', '位置 地图 导航 地点 坐标'],
  calculator: ['计算器', '数字键依次按下，结果屏亮起', '计算 金额 财务 算术'],
  microphone: ['麦克风', '收音头轻倾，拾音指示灯亮起', '录音 语音 话筒 声音'],
  volume: ['音量', '三道声波由内向外依次亮起', '声音 扬声器 喇叭 音频 播放'],
  notebook: ['笔记本', '内页上滑，书签随后垂落', '记录 笔记 手帐 记事本'],
  compass: ['指南针', '双色磁针绕轴偏转，再回到原方向', '方向 导航 探索 罗盘'],
  attachment: ['附件', '回形针沿纸角斜向滑入，纸面轻移', '回形针 添加附件 文件 附加'],
  document: ['文档', '纸面保持平整，三行文字先后向右错开', '文件 文本 阅读 详情'],
  folderPlus: ['新建文件夹', '新文件露出，右下角加号点亮', '目录 新增文件夹 文件 收纳'],
  rename: ['重命名', '插入光标移到下一个字符，选区跟随', '文件名 编辑文字 改名 文本'],
  tag: ['标签', '吊牌绕挂孔轻摆，挂绳留在原处', '分类 标注 标记 吊牌'],
  pin: ['置顶', '图钉沿针尖方向落入便签，纸角轻沉', '固定 钉住 取消置顶 图钉'],
  history: ['历史记录', '表针逆向回拨，左上回溯箭头映光', '时间线 版本 最近 浏览记录'],
  table: ['表格', '表格保持不动，选中行和交叉单元格依次亮起', '电子表格 行列 数据 视图'],
  kanban: ['看板', '待办卡片移入下一列，后续卡片上移', '任务 流程 状态 项目 视图'],
  list: ['列表', '三行条目依次滑入对齐', '清单 条目 行 列表视图'],
  grid: ['网格', '四块瓷砖沿对角线分开再合拢', '宫格 卡片 平铺 视图'],
  timeline: ['时间线', '时间游标划过三个任务条，节点依次响应', '甘特图 排期 进度 时间轴 视图'],
  layers: ['图层', '上下图层分离，露出中间的青色层', '叠放 分层 层级 图纸'],
  sort: ['排序', '长短两行交换位置，方向箭头下移', '顺序 升序 降序 排列'],
  sliders: ['参数调节', '三枚滑钮在各自的轨道上错时滑动', '调节 设置 控制 选项 滑杆'],
  zoomIn: ['放大', '镜内加号向中心聚焦，镜片映光', '缩放 比例 放大镜 拉近'],
  zoomOut: ['缩小', '减号随焦点左移，镜片映光', '缩放 比例 放大镜 拉远'],
  fullscreen: ['全屏', '四角向外展开，中心画面留在原位', '最大化 展示 放映 窗口'],
  crop: ['裁剪', '两道取景边框向内扣合，保留中心区域', '裁切 截取 图片修剪'],
  palette: ['调色板', '颜色依次点亮，调色孔保持通透', '色彩 配色 主题 画板'],
  brush: ['画笔', '笔尖沿蓝色笔触划过，末端映光', '绘制 绘画 美术 上色'],
  eraser: ['橡皮擦', '橡皮沿线滑动，末端的笔迹淡去', '擦除 清理 清除 格式'],
  code: ['代码', '两侧括号向外分开，斜杠轻转', '开发 源码 编程 脚本'],
  terminal: ['终端', '命令提示符前移，输入光标闪烁', '控制台 命令行 脚本 执行'],
  database: ['数据库', '顶层盘片抬起，底层读写灯亮起', '存储 数据源 数据包 数据管理'],
  cloud: ['云端', '前后云层错开，云端状态灯亮起', '云盘 云存储 在线 云服务'],
  wifi: ['无线网络', '信号从圆点向外逐层亮起', '网络 连接 无线 信号 Wi-Fi'],
  battery: ['电量', '三个电芯依次亮起，显示充电方向', '电池 续航 电源 充电'],
  phone: ['手机', '两条新消息从屏幕边缘滑入', '移动设备 移动端 智能手机'],
  laptop: ['电脑', '应用窗口在屏幕内上移，键盘指示灯亮起', '笔记本电脑 桌面端 设备 计算机'],
  keyboard: ['键盘', '字符键和空格键依次按下', '输入 快捷键 打字'],
  headphones: ['耳机', '两侧耳罩向内收拢，头梁保持稳定', '耳麦 音乐 听音 音频'],
  music: ['音乐', '音符沿谱线错落跳动，节拍点回应', '歌曲 播放列表 声音 音频'],
  video: ['视频', '场记板上沿打开，播放键映光', '影片 电影 剪辑 录像'],
  send: ['发送', '纸飞机沿折痕方向飞出，尾迹逐行亮起', '提交 发出 传送 消息'],
  inbox: ['收件箱', '新信落进托盘，未读标记亮起', '接收 收件 待处理 邮箱'],
  robot: ['智能助手', '双眼平移，天线和状态灯依次亮起', 'AI Agent 搭档 机器人 对话'],
  bulb: ['灵感', '灯丝亮起，外侧光线随后向外散开', '想法 灯泡 提示 创意'],
  target: ['目标', '飞镖沿对角线落到靶心，中心亮起', '目标管理 达成 命中 专注 OKR'],
} as const;

// Decorative: the owner supplies the accessible label. Remount with play set to replay.
export function MotionIcon({
  name,
  size,
  play = false,
}: {
  name: MotionIconName;
  size?: number;
  play?: boolean;
}) {
  const uid = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className="ksf-motion-icon"
      width={size ?? 35}
      height={size ?? 35}
      data-motion-icon={name}
      data-play={play || undefined}
      fill="none"
    >
      <ObjectArt name={name} uid={uid} />
    </svg>
  );
}
// Each moving piece has one intact silhouette. Use its alpha to keep
// the passing reflection on the ceramic, including the curved arrow tip.
const porcelain = {
  play: [7, 3.5, 37, 41, 'triangle'],
  back: [2.5, 8, 43, 32, 'tool-nudge'],
  undo: [3, 4, 42, 39, 'curl'],
  expand: [2.5, 9.5, 43, 30, 'tool-tray'],
  pause: [6.5, 4, 15.5, 40, 'bar-left'],
  pauseRight: [26, 4, 15.5, 40, 'bar-right'],
} as const;

function PorcelainControl({
  kind,
  uid,
  mirror,
}: {
  kind: keyof typeof porcelain;
  uid: string;
  mirror: boolean;
}) {
  function piece(key: keyof typeof porcelain, delay = 0) {
    const [x, y, width, height, motion] = porcelain[key],
      id = uid + '-' + key;
    const art = (
      <image
        href={motionMaterials[key]}
        x={x}
        y={y}
        width={width}
        height={height}
        preserveAspectRatio="none"
      />
    );
    return (
      <g className={'ksf-mi-' + motion} style={{ animationDelay: delay + 'ms' }}>
        <defs>
          <mask
            id={id}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="48"
            height="48"
            style={{ maskType: 'alpha' }}
          >
            {art}
          </mask>
        </defs>
        {art}
        <g mask={'url(#' + id + ')'}>
          <path
            className="ksf-mi-gleam"
            style={{ animationDelay: delay + 'ms' }}
            opacity="0"
            d="M-15 50L5 0H15L-5 50Z"
            fill={'url(#' + uid + '-sheen)'}
          />
        </g>
      </g>
    );
  }
  return (
    <g transform={mirror ? 'translate(48 0) scale(-1 1)' : undefined}>
      <defs>
        <linearGradient
          id={uid + '-sheen'}
          gradientUnits="userSpaceOnUse"
          x1="-5"
          y1="25"
          x2="3.62"
          y2="28.45"
        >
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".48" stopColor="white" stopOpacity=".55" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      {piece(kind)}
      {kind === 'pause' && piece('pauseRight', 95)}
    </g>
  );
}

// Draw complete objects in painter's order. No moving part shares pixels
// with its backing, even when the animation is interrupted.
type DeskItem = 'create' | 'blocks' | 'projects' | 'archive' | 'restore' | 'design';
function DeskArt({ name, uid }: { name: DeskItem; uid: string }) {
  const colors = {
    blue: ['#b2deff', '#548ff4', '#2363d5', '#1549a4'],
    aqua: ['#b5f6fb', '#54cfdf', '#18a6c3', '#08779d'],
    honey: ['#fff0bc', '#ffc45d', '#ff9d2c', '#e66a0e'],
    paper: ['#fff', '#f9fbff', '#dde8f6', '#9cb0c8'],
  };
  type Tone = keyof typeof colors;
  const paint = (id: string) => 'url(#' + uid + '-' + id + ')';
  const tile = (d: string, t: Tone) => (
    <g strokeLinejoin="round">
      <path d={d} transform="translate(0 .68)" stroke={colors[t][3]} strokeWidth="1.1" fill={colors[t][3]} />
      <path d={d} fill={paint(t)} stroke={colors[t][2]} strokeWidth=".85" />
      <path d={d} fill={paint('shine')} />
      <path d={d} stroke={paint('rim')} strokeWidth=".72" />
    </g>
  );
  function cube(x: number, y: number, t: 'blue' | 'aqua' | 'honey') {
    const material = {
      blue: motionMaterials.cobaltCube,
      aqua: motionMaterials.aquaCube,
      honey: motionMaterials.amberCube,
    }[t];
    return (
      <image href={material} x={x - 11.4} y={y - 0.4} width="22.8" height="25.1" preserveAspectRatio="none" />
    );
  }
  function item() {
    switch (name) {
      case 'blocks':
        return (
          <>
            {cube(13, 21, 'aqua')}
            {cube(35, 21, 'honey')}
            <path
              className="ksf-mi-contact"
              fill="#17468a"
              opacity=".1"
              d="M13 26L15 25 24 29.4 33 25 35 26 24 31.8Z"
            />
            <g className="ksf-mi-block">{cube(24, 3.4, 'blue')}</g>
          </>
        );
      case 'projects':
        return (
          <>
            {tile('M4 10Q4 6 8 6H18Q20 6 22 8L24 10H40Q44 10 44 14V37H4Z', 'blue')}
            <g className="ksf-mi-sheets">
              {tile('M8 16Q8 13 11 13H39Q42 13 42 16V32H8Z', 'paper')}
              <path stroke="#4c93ef" strokeLinecap="round" strokeWidth="1.2" d="M12 16H21" />
              {tile('M6 22Q6 19 9 19H22L25 16.7H38Q41 16.7 41 20V33H6Z', 'aqua')}
            </g>
            <g className="ksf-mi-folder">
              <image
                href={motionMaterials.flap}
                x="1"
                y="20"
                width="46"
                height="23.5"
                preserveAspectRatio="none"
              />
              <path stroke="#5783a5" strokeWidth=".68" strokeLinecap="round" d="M7 24.7h8M7 26.1h5" />
            </g>
          </>
        );
      case 'archive':
      case 'restore':
        return (
          <>
            <image
              href={motionMaterials.chest}
              x="3"
              y="13"
              width="42"
              height="31"
              preserveAspectRatio="none"
            />
            {name === 'archive' ? (
              <path d="M17 34.9H31M17 37.2H27" stroke="#5580a3" strokeWidth=".94" strokeLinecap="round" />
            ) : (
              <path
                className="ksf-mi-return"
                d="M24 38.6V33.5m-2.6 2.6 2.6-2.6 2.6 2.6"
                stroke="#1c62bc"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            <g className={name === 'archive' ? 'ksf-mi-close-box' : 'ksf-mi-open-box'}>
              <image
                href={motionMaterials.lid}
                x="1.7"
                y="5.3"
                width="44.6"
                height="17.5"
                preserveAspectRatio="none"
              />
              <path d="M4 17.3H44" pathLength="1" stroke="#fff" opacity="0" className="ksf-mi-trace" />
            </g>
          </>
        );
      case 'create':
        return (
          <>
            <image href={motionMaterials.memo} x="1.6" y="6.2" width="38.2" height="38.2" />
            <path stroke="#fff" strokeLinecap="round" strokeWidth=".95" d="M7 12.5H17M30 12.5h3" />
            <g strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 21.5l2 2 4-4M8 28l2 2 4-4" stroke="#195aca" strokeWidth="2.1" />
              <path d="M18 21.5h13M18 28h10M18 35h14" stroke="#7096ba" strokeWidth="1.45" />
              <rect x="7.4" y="32.4" width="6" height="6" rx="1" stroke="#ee881b" strokeWidth="1.4" />
              <path
                className="ksf-mi-tick"
                opacity="0"
                d="M8.5 35L10.5 37L15 32.5"
                pathLength="1"
                stroke="#165fc4"
                strokeWidth="1.7"
              />
            </g>
            <g className="ksf-mi-nib">
              <g transform="translate(24 43) rotate(31)">
                <image
                  href={motionMaterials.bluePen}
                  x="-3.65"
                  y="-37.6"
                  width="7.3"
                  height="37.6"
                  preserveAspectRatio="none"
                />
              </g>
            </g>
          </>
        );
      case 'design':
        return (
          <>
            {tile('M2 12Q2 8 6 8H35Q40 8 40 13V40Q40 45 35 45H7Q2 45 2 40Z', 'blue')}
            {tile('M3 13Q3 9 7 9H35Q39 9 39 13V40Q39 44 35 44H7Q3 44 3 40Z', 'paper')}
            {tile('M4 9Q4 5 8 5H35Q39 5 39 9V37Q39 41 35 41H8Q4 41 4 37Z', 'paper')}
            <path
              stroke="#799aba"
              opacity=".22"
              strokeWidth=".45"
              d="M9 7V39M15 7V39M21 7V39M27 7V39M33 7V39M6 11H37M6 17H37M6 23H37M6 29H37M6 35H37"
            />
            <g strokeLinecap="round" strokeWidth="3.5">
              <path d="M10 12H31" stroke="#2266d7" />
              <path d="M10 19H26" stroke="#12acc7" />
              <path d="M10 26H20" stroke="#ff9626" />
            </g>
            <g stroke="#4d7daa" strokeWidth=".65">
              <path d="M9 34H24M9 32V36M12 33V35M15 33V35M18 32V36M21 33V35M24 32V36" />
            </g>
            <path
              className="ksf-mi-ink"
              pathLength="1"
              d="M21 26H28"
              stroke="#ff9626"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0"
            />
            <g className="ksf-mi-marker">
              <g transform="translate(21 26) rotate(38)">
                <image
                  href={motionMaterials.orangeNib}
                  x="-3.85"
                  y="-25"
                  width="7.7"
                  height="25"
                  preserveAspectRatio="none"
                />
              </g>
            </g>
          </>
        );
    }
  }
  return (
    <>
      <defs>
        {(Object.keys(colors) as Tone[]).map((t) => {
          const [light, mid, base] = colors[t];
          return (
            <g key={t}>
              <linearGradient id={uid + '-' + t} x2=".1" y2="1">
                <stop stopColor={light} />
                <stop offset=".16" stopColor={mid} />
                <stop offset=".8" stopColor={base} />
                <stop offset="1" stopColor={mid} />
              </linearGradient>
            </g>
          );
        })}
        <radialGradient id={uid + '-shine'} cx=".22" cy=".06" r=".68">
          <stop stopColor="#fff" stopOpacity=".65" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={uid + '-rim'} x2=".12" y2="1">
          <stop stopColor="#fff" stopOpacity=".95" />
          <stop offset=".63" stopColor="#fff" stopOpacity=".13" />
          <stop offset="1" stopColor="#fff" stopOpacity=".54" />
        </linearGradient>
      </defs>
      <g className="ksf-mi-porcelain">{item()}</g>
    </>
  );
}

// The near arc is above the globe. The far half of the same path is
// occluded by the planet, including the fraction of the satellite at its limb.
function OrbitalGlobe({ uid }: { uid: string }) {
  const ring = 'M46 24A22 7 0 1 1 2 24A22 7 0 1 1 46 24Z';
  return (
    <>
      <defs>
        <clipPath id={uid + '-limb'}>
          <path clipRule="evenodd" d="M-5-5H53V53H-5Z M6.7 24A17.3 17.3 0 0 1 41.3 24Z" />
        </clipPath>
        <radialGradient id={uid + '-pearl'} cx="29%" cy="21%" r="83%">
          <stop stopColor="#fff" />
          <stop offset=".22" stopColor="#8ff5f2" />
          <stop offset=".6" stopColor="#04a9b7" />
          <stop offset="1" stopColor="#03617e" />
        </radialGradient>
        <linearGradient id={uid + '-band'} x2=".18" y2="1">
          <stop stopColor="#b6d9fc" />
          <stop offset=".3" stopColor="#f8fbff" />
          <stop offset=".78" stopColor="#fff" />
          <stop offset="1" stopColor="#9ec3df" />
        </linearGradient>
      </defs>
      <image
        className="ksf-mi-globe"
        href={motionMaterials.globe}
        x="6.38"
        y="6.38"
        width="35.24"
        height="35.24"
      />
      <g transform="rotate(-26 24 24)">
        <g clipPath={'url(#' + uid + '-limb)'}>
          <path d={ring} stroke="#245397" strokeWidth="2.65" />
          <path d={ring} stroke={'url(#' + uid + '-band)'} strokeWidth="1.94" />
          <circle
            r="3.1"
            className="ksf-mi-bead"
            fill={'url(#' + uid + '-pearl)'}
            stroke="#097897"
            strokeWidth=".32"
            style={{ offsetPath: 'path("' + ring + '")', offsetAnchor: '0px 0px', offsetRotate: '0deg' }}
          />
        </g>
      </g>
    </>
  );
}

// Each layer is a complete transparent ceramic part in the same 48-unit frame.
type UtilityLayer = {
  art: keyof typeof motionMaterials;
  action?: 'move' | 'pulse';
  origin?: string;
  to?: string;
  delay?: number;
};
const utilityLayers = {
  save: [
    { art: 'uSaveCase' },
    { art: 'uSaveSlide', action: 'move', delay: 0, to: 'translate(4px,0px)' },
    { art: 'uSaveLight', action: 'pulse', delay: 160 },
  ],
  copy: [
    { art: 'uCopyBack', action: 'move', delay: 0, to: 'translate(-2px,-2px)' },
    { art: 'uCopyFront', action: 'move', delay: 60, to: 'translate(3px,2px)' },
  ],
  paste: [
    { art: 'uPasteBoard' },
    { art: 'uPasteNote', action: 'move', delay: 0, to: 'translate(0px,4px)' },
    { art: 'uPasteClip', action: 'move', delay: 50, to: 'translate(0px,-2px)' },
  ],
  cut: [
    { art: 'uCutLeft', action: 'move', delay: 0, origin: '24px 25px', to: 'rotate(13deg)' },
    { art: 'uCutRight', action: 'move', delay: 0, origin: '24px 25px', to: 'rotate(-13deg)' },
    { art: 'uCutHub' },
  ],
  delete: [
    { art: 'uDeleteBin' },
    { art: 'uDeleteLid', action: 'move', delay: 0, origin: '7px 14px', to: 'rotate(-15deg)' },
  ],
  print: [
    { art: 'uPrintInput', action: 'move', delay: 0, to: 'translate(0px,6px)' },
    { art: 'uPrintMachine' },
    { art: 'uPrintLamp', action: 'pulse', delay: 0 },
    { art: 'uPrintOutput', action: 'move', delay: 115, to: 'translate(0px,4px)' },
    { art: 'uPrintSlot' },
  ],
  download: [
    { art: 'uDownloadTray', action: 'move', delay: 135, to: 'translate(0px,2px)' },
    { art: 'uDownloadArrow', action: 'move', delay: 0, to: 'translate(0px,4px)' },
  ],
  upload: [
    { art: 'uUploadTray', action: 'move', delay: 135, to: 'translate(0px,-1px)' },
    { art: 'uUploadArrow', action: 'move', delay: 0, to: 'translate(0px,-4px)' },
  ],
  share: [
    { art: 'uShareBranch' },
    { art: 'uShareBeamA', action: 'move', delay: 0, to: 'translate(21px,-12px)' },
    { art: 'uShareBeamB', action: 'move', delay: 190, to: 'translate(21px,12px)' },
  ],
  link: [
    { art: 'uLinkA', action: 'move', delay: 0, to: 'translate(3px,-3px)' },
    { art: 'uLinkB', action: 'move', delay: 0, to: 'translate(-3px,3px)' },
    { art: 'uLinkJoin', action: 'pulse', delay: 100 },
  ],
  lock: [
    { art: 'uLockShackle', action: 'move', delay: 0, to: 'translate(0px,-3px)' },
    { art: 'uLockCase' },
    { art: 'uLockPin', action: 'pulse', delay: 100 },
  ],
  unlock: [
    { art: 'uUnlockShackle', action: 'move', delay: 0, to: 'translate(-2px,-0.5px)' },
    { art: 'uUnlockCase' },
    { art: 'uUnlockPin', action: 'pulse', delay: 100 },
  ],
  home: [
    { art: 'uHomeHouse' },
    { art: 'uHomeDoor', action: 'move', delay: 0, to: 'translate(-5px,0px)' },
    { art: 'uHomeWindow', action: 'pulse', delay: 90 },
  ],
  settings: [
    { art: 'uSettingsGear', action: 'move', delay: 0, origin: '24px 24px', to: 'rotate(45deg)' },
    { art: 'uSettingsBearing' },
  ],
  bell: [
    { art: 'uBellTongue', action: 'move', delay: 65, origin: '24px 12px', to: 'rotate(-5deg)' },
    { art: 'uBellBell', action: 'move', delay: 0, origin: '24px 5px', to: 'rotate(7deg)' },
    { art: 'uBellBadge', action: 'pulse', delay: 95 },
  ],
  calendar: [
    { art: 'uCalendarBase' },
    { art: 'uCalendarDay', action: 'move', delay: 0, to: 'translate(0px,-4px)' },
    { art: 'uCalendarRings' },
  ],
  clock: [
    { art: 'uClockDial' },
    { art: 'uClockHour', action: 'move', delay: 0, origin: '24px 24px', to: 'rotate(7.5deg)' },
    { art: 'uClockMinute', action: 'move', delay: 0, origin: '24px 24px', to: 'rotate(90deg)' },
    { art: 'uClockCenter' },
  ],
  alarm: [
    { art: 'uAlarmFace' },
    { art: 'uAlarmLeft', action: 'move', delay: 0, origin: '13px 13px', to: 'rotate(-16deg)' },
    { art: 'uAlarmRight', action: 'move', delay: 130, origin: '35px 13px', to: 'rotate(16deg)' },
    { art: 'uAlarmHammer', action: 'move', delay: 45, origin: '24px 10px', to: 'rotate(22deg)' },
  ],
  favorite: [
    { art: 'uFavoriteStar' },
    { art: 'uFavoriteSpark', action: 'move', delay: 0, to: 'translate(4px,-3px)' },
    { art: 'uFavoriteLight', action: 'pulse', delay: 190 },
  ],
  bookmark: [
    { art: 'uBookmarkBook' },
    { art: 'uBookmarkRibbon', action: 'move', delay: 0, to: 'translate(0px,6px)' },
  ],
  mail: [
    { art: 'uMailBack' },
    { art: 'uMailLetter', action: 'move', delay: 0, to: 'translate(0px,-6px)' },
    { art: 'uMailEnvelope' },
    { art: 'uMailSeal', action: 'pulse', delay: 140 },
  ],
  chat: [
    { art: 'uChatReply', action: 'move', delay: 0, to: 'translate(2px,2px)' },
    { art: 'uChatBubble' },
    { art: 'uChatDot0', action: 'move', delay: 0, to: 'translate(0px,-4px)' },
    { art: 'uChatDot1', action: 'move', delay: 90, to: 'translate(0px,-4px)' },
    { art: 'uChatDot2', action: 'move', delay: 180, to: 'translate(0px,-4px)' },
  ],
  contacts: [
    { art: 'uContactsLeft', action: 'move', delay: 0, to: 'translate(3px,-1px)' },
    { art: 'uContactsRight', action: 'move', delay: 100, to: 'translate(-3px,-1px)' },
    { art: 'uContactsBody' },
    { art: 'uContactsHead', action: 'move', delay: 160, to: 'translate(0px,2px)' },
  ],
  chart: [
    { art: 'uChartBar0', action: 'move', delay: 0, to: 'translate(0px,-4px)' },
    { art: 'uChartBar1', action: 'move', delay: 85, to: 'translate(0px,-4px)' },
    { art: 'uChartBar2', action: 'move', delay: 170, to: 'translate(0px,-4px)' },
    { art: 'uChartBase' },
    { art: 'uChartPoint', action: 'pulse', delay: 215 },
  ],
  camera: [
    { art: 'uCameraButton', action: 'move', delay: 0, to: 'translate(0px,3px)' },
    { art: 'uCameraCase' },
    { art: 'uCameraLens', action: 'move', delay: 75, origin: '24px 26px', to: 'rotate(65deg)' },
    { art: 'uCameraFlash', action: 'pulse', delay: 120 },
  ],
  image: [
    { art: 'uImageSky' },
    { art: 'uImageSun', action: 'move', delay: 0, to: 'translate(0px,-5px)' },
    { art: 'uImageHills', action: 'move', delay: 45, to: 'translate(2px,0px)' },
    { art: 'uImageNear' },
  ],
  location: [
    { art: 'uLocationMap' },
    { art: 'uLocationPin', action: 'move', delay: 0, to: 'translate(0px,-3px)' },
    { art: 'uLocationTarget', action: 'pulse', delay: 160 },
  ],
  calculator: [
    { art: 'uCalculatorCase' },
    { art: 'uCalculatorKey1', action: 'move', delay: 0, to: 'translate(0px,1.4px)' },
    { art: 'uCalculatorKey6', action: 'move', delay: 146, to: 'translate(0px,1.4px)' },
    { art: 'uCalculatorKey8', action: 'move', delay: 292, to: 'translate(0px,1.4px)' },
    { art: 'uCalculatorResult', action: 'pulse', delay: 330 },
  ],
  microphone: [
    { art: 'uMicrophoneStand' },
    { art: 'uMicrophoneMic', action: 'move', delay: 0, origin: '24px 26px', to: 'rotate(-12deg)' },
    { art: 'uMicrophoneLight', action: 'pulse', delay: 85 },
  ],
  volume: [
    { art: 'uVolumeSpeaker' },
    { art: 'uVolumeWave0', action: 'pulse', delay: 0 },
    { art: 'uVolumeWave1', action: 'pulse', delay: 120 },
    { art: 'uVolumeWave2', action: 'pulse', delay: 240 },
  ],
  notebook: [
    { art: 'uNotebookCover' },
    { art: 'uNotebookPage', action: 'move', delay: 0, to: 'translate(0px,-3px)' },
    { art: 'uNotebookRings' },
    { art: 'uNotebookTab', action: 'move', delay: 130, to: 'translate(0px,4px)' },
  ],
  compass: [
    { art: 'uCompassDial' },
    { art: 'uCompassNeedle', action: 'move', delay: 0, origin: '24px 24px', to: 'rotate(-61deg)' },
    { art: 'uCompassAxle' },
  ],
  attachment: [
    { art: 'uAttachmentNote', action: 'move', delay: 110, to: 'translate(0px,2px)' },
    { art: 'uAttachmentClip', action: 'move', delay: 0, to: 'translate(-4px,4px)' },
  ],
  document: [
    { art: 'uDocumentSheet' },
    { art: 'uDocumentRow0', action: 'move', delay: 0, to: 'translate(3px,0px)' },
    { art: 'uDocumentRow1', action: 'move', delay: 90, to: 'translate(3px,0px)' },
    { art: 'uDocumentRow2', action: 'move', delay: 180, to: 'translate(3px,0px)' },
  ],
  folderPlus: [
    { art: 'uFolderPlusBack' },
    { art: 'uFolderPlusPage', action: 'move', delay: 0, to: 'translate(0px,-7px)' },
    { art: 'uFolderPlusCover' },
    { art: 'uFolderPlusPlus', action: 'pulse', delay: 160 },
  ],
  rename: [
    { art: 'uRenameField' },
    { art: 'uRenameLetters', action: 'move', delay: 0, to: 'translate(-2px,0px)' },
    { art: 'uRenameCaret', action: 'move', delay: 75, to: 'translate(4px,0px)' },
  ],
  tag: [
    { art: 'uTagTag', action: 'move', delay: 0, origin: '32px 15px', to: 'rotate(12deg)' },
    { art: 'uTagString' },
  ],
  pin: [
    { art: 'uPinPaper', action: 'move', delay: 145, to: 'translate(0px,1px)' },
    { art: 'uPinTack', action: 'move', delay: 0, to: 'translate(-4px,4px)' },
  ],
  history: [
    { art: 'uHistoryFace' },
    { art: 'uHistoryHand', action: 'move', delay: 0, origin: '25px 25px', to: 'rotate(-93deg)' },
    { art: 'uHistoryPivot' },
    { art: 'uHistoryArrow', action: 'pulse', delay: 110 },
  ],
  table: [
    { art: 'uTableBase' },
    { art: 'uTableSelection', action: 'pulse', delay: 0 },
    { art: 'uTableCell', action: 'pulse', delay: 140 },
  ],
  kanban: [
    { art: 'uKanbanBoard' },
    { art: 'uKanbanFollowing', action: 'move', delay: 120, to: 'translate(0px,-10px)' },
    { art: 'uKanbanCard', action: 'move', delay: 0, to: 'translate(12.4px,0px)' },
  ],
  list: [
    { art: 'uListLine0', action: 'move', delay: 0, to: 'translate(3px,0px)' },
    { art: 'uListLine1', action: 'move', delay: 95, to: 'translate(3px,0px)' },
    { art: 'uListLine2', action: 'move', delay: 190, to: 'translate(3px,0px)' },
  ],
  grid: [
    { art: 'uGridTile0', action: 'move', delay: 0, to: 'translate(-2px,-2px)' },
    { art: 'uGridTile1', action: 'move', delay: 60, to: 'translate(2px,-2px)' },
    { art: 'uGridTile2', action: 'move', delay: 120, to: 'translate(-2px,2px)' },
    { art: 'uGridTile3', action: 'move', delay: 180, to: 'translate(2px,2px)' },
  ],
  timeline: [
    { art: 'uTimelineBase' },
    { art: 'uTimelineCursor', action: 'move', delay: 0, to: 'translate(17px,0px)' },
    { art: 'uTimelineNode', action: 'pulse', delay: 95 },
  ],
  layers: [
    { art: 'uLayersSheet2', action: 'move', delay: 0, to: 'translate(0px,3px)' },
    { art: 'uLayersSheet1' },
    { art: 'uLayersSheet0', action: 'move', delay: 0, to: 'translate(0px,-3px)' },
  ],
  sort: [
    { art: 'uSortMiddle' },
    { art: 'uSortLong', action: 'move', delay: 0, to: 'translate(0px,22px)' },
    { art: 'uSortShort', action: 'move', delay: 0, to: 'translate(0px,-22px)' },
    { art: 'uSortDirection', action: 'move', delay: 145, to: 'translate(0px,4px)' },
  ],
  sliders: [
    { art: 'uSlidersTracks' },
    { art: 'uSlidersKnob0', action: 'move', delay: 0, to: 'translate(11px,0px)' },
    { art: 'uSlidersKnob1', action: 'move', delay: 85, to: 'translate(-14px,0px)' },
    { art: 'uSlidersKnob2', action: 'move', delay: 170, to: 'translate(8px,0px)' },
  ],
  zoomIn: [
    { art: 'uZoomInLens' },
    { art: 'uZoomInSymbol', action: 'move', delay: 0, to: 'translate(2px,0px)' },
    { art: 'uZoomInSheen', action: 'pulse', delay: 110 },
  ],
  zoomOut: [
    { art: 'uZoomOutLens' },
    { art: 'uZoomOutSymbol', action: 'move', delay: 0, to: 'translate(-2px,0px)' },
    { art: 'uZoomOutSheen', action: 'pulse', delay: 110 },
  ],
  fullscreen: [
    { art: 'uFullscreenDisplay' },
    { art: 'uFullscreenCorner0', action: 'move', delay: 0, to: 'translate(-3px,-3px)' },
    { art: 'uFullscreenCorner1', action: 'move', delay: 0, to: 'translate(3px,-3px)' },
    { art: 'uFullscreenCorner2', action: 'move', delay: 0, to: 'translate(3px,3px)' },
    { art: 'uFullscreenCorner3', action: 'move', delay: 0, to: 'translate(-3px,3px)' },
  ],
  crop: [
    { art: 'uCropCanvas' },
    { art: 'uCropFirst', action: 'move', delay: 0, to: 'translate(3px,-3px)' },
    { art: 'uCropSecond', action: 'move', delay: 70, to: 'translate(-3px,3px)' },
  ],
  palette: [
    { art: 'uPalettePlate' },
    { art: 'uPalettePaint0', action: 'pulse', delay: 0 },
    { art: 'uPalettePaint1', action: 'pulse', delay: 105 },
    { art: 'uPalettePaint2', action: 'pulse', delay: 210 },
    { art: 'uPalettePaint3', action: 'pulse', delay: 315 },
  ],
  brush: [
    { art: 'uBrushStroke' },
    { art: 'uBrushBrush', action: 'move', delay: 0, to: 'translate(9px,-1px)' },
    { art: 'uBrushInk', action: 'pulse', delay: 120 },
  ],
  eraser: [
    { art: 'uEraserInk' },
    { art: 'uEraserTrace', action: 'pulse', delay: 100 },
    { art: 'uEraserRubber', action: 'move', delay: 0, to: 'translate(6px,0px)' },
  ],
  code: [
    { art: 'uCodeLeft', action: 'move', delay: 0, to: 'translate(-2px,0px)' },
    { art: 'uCodeRight', action: 'move', delay: 0, to: 'translate(2px,0px)' },
    { art: 'uCodeSlash', action: 'move', delay: 95, origin: '24px 24px', to: 'rotate(-12deg)' },
  ],
  terminal: [
    { art: 'uTerminalShell' },
    { art: 'uTerminalPrompt', action: 'move', delay: 0, to: 'translate(4px,0px)' },
    { art: 'uTerminalCursor', action: 'pulse', delay: 170 },
  ],
  database: [
    { art: 'uDatabaseRack' },
    { art: 'uDatabaseTop', action: 'move', delay: 0, to: 'translate(0px,-3px)' },
    { art: 'uDatabaseLED', action: 'pulse', delay: 160 },
  ],
  cloud: [
    { art: 'uCloudFar', action: 'move', delay: 0, to: 'translate(2px,-3px)' },
    { art: 'uCloudNear', action: 'move', delay: 70, to: 'translate(-2px,1px)' },
    { art: 'uCloudLED', action: 'pulse', delay: 100 },
  ],
  wifi: [
    { art: 'uWifiSource' },
    { art: 'uWifiWave0', action: 'pulse', delay: 0 },
    { art: 'uWifiWave1', action: 'pulse', delay: 95 },
    { art: 'uWifiWave2', action: 'pulse', delay: 190 },
  ],
  battery: [
    { art: 'uBatteryCase' },
    { art: 'uBatteryCharge0', action: 'pulse', delay: 0 },
    { art: 'uBatteryCharge1', action: 'pulse', delay: 135 },
    { art: 'uBatteryCharge2', action: 'pulse', delay: 270 },
  ],
  phone: [
    { art: 'uPhoneBody' },
    { art: 'uPhoneNote', action: 'move', delay: 0, to: 'translate(3px,0px)' },
    { art: 'uPhoneReply', action: 'move', delay: 130, to: 'translate(-4px,0px)' },
  ],
  laptop: [
    { art: 'uLaptopBody' },
    { art: 'uLaptopWindow', action: 'move', delay: 0, to: 'translate(0px,-4px)' },
    { art: 'uLaptopSignal', action: 'pulse', delay: 100 },
  ],
  keyboard: [
    { art: 'uKeyboardBoard' },
    { art: 'uKeyboardA', action: 'move', delay: 0, to: 'translate(0px,1.45px)' },
    { art: 'uKeyboardB', action: 'move', delay: 145, to: 'translate(0px,1.45px)' },
    { art: 'uKeyboardSpace', action: 'move', delay: 280, to: 'translate(0px,1.5px)' },
  ],
  headphones: [
    { art: 'uHeadphonesBand' },
    { art: 'uHeadphonesLeft', action: 'move', delay: 0, to: 'translate(2px,-1px)' },
    { art: 'uHeadphonesRight', action: 'move', delay: 65, to: 'translate(-2px,-1px)' },
  ],
  music: [
    { art: 'uMusicStaff' },
    { art: 'uMusicPair', action: 'move', delay: 0, to: 'translate(0px,-3px)' },
    { art: 'uMusicBeat', action: 'move', delay: 100, to: 'translate(0px,3px)' },
  ],
  video: [
    { art: 'uVideoBoard' },
    { art: 'uVideoTop', action: 'move', delay: 0, origin: '6px 15px', to: 'rotate(-11deg)' },
    { art: 'uVideoPlay', action: 'pulse', delay: 160 },
  ],
  send: [
    { art: 'uSendWake', action: 'pulse', delay: 100 },
    { art: 'uSendPlane', action: 'move', delay: 0, to: 'translate(4px,-3px)' },
  ],
  inbox: [
    { art: 'uInboxTray' },
    { art: 'uInboxLetter', action: 'move', delay: 0, to: 'translate(0px,8px)' },
    { art: 'uInboxLip' },
    { art: 'uInboxUnread', action: 'pulse', delay: 200 },
  ],
  robot: [
    { art: 'uRobotShell' },
    { art: 'uRobotEyes', action: 'move', delay: 0, to: 'translate(3px,0px)' },
    { art: 'uRobotAntenna', action: 'pulse', delay: 65 },
    { art: 'uRobotStatus', action: 'pulse', delay: 165 },
  ],
  bulb: [
    { art: 'uBulbBulb' },
    { art: 'uBulbFilament', action: 'pulse', delay: 0 },
    { art: 'uBulbLeft', action: 'move', delay: 140, to: 'translate(-1.5px,-1px)' },
    { art: 'uBulbRight', action: 'move', delay: 140, to: 'translate(1.5px,-1px)' },
  ],
  target: [
    { art: 'uTargetBoard' },
    { art: 'uTargetCenter', action: 'pulse', delay: 165 },
    { art: 'uTargetDart', action: 'move', delay: 0, to: 'translate(3px,-3px)' },
  ],
} as const satisfies Record<string, readonly UtilityLayer[]>;

function isUtility(name: MotionIconName): name is keyof typeof utilityLayers {
  return Object.prototype.hasOwnProperty.call(utilityLayers, name);
}
function UtilityArt({ name }: { name: keyof typeof utilityLayers }) {
  const layers: readonly UtilityLayer[] = utilityLayers[name];
  return (
    <>
      {layers.map(({ art, action, origin, to, delay }) => {
        const style: CSSProperties & { '--ksf-utility-to'?: string } = {
          transformOrigin: origin,
          animationDelay: delay ? delay + 'ms' : undefined,
          '--ksf-utility-to': to,
        };
        return (
          <image
            key={art}
            width="48"
            height="48"
            href={motionMaterials[art]}
            className={action ? 'ksf-mi-utility-' + action : undefined}
            style={action ? style : undefined}
          />
        );
      })}
    </>
  );
}

// Each mask follows a physical seam. The material is decoded once per object.
// Clip in the object's coordinates, then animate the containing part.
function ObjectArt({ name, uid }: { name: MotionIconName; uid: string }) {
  if (isUtility(name)) return <UtilityArt name={name} />;
  if (
    name === 'create' ||
    name === 'blocks' ||
    name === 'projects' ||
    name === 'design' ||
    name === 'archive' ||
    name === 'restore'
  )
    return <DeskArt name={name} uid={uid} />;
  const key =
    name === 'redo' ? 'undo' : name === 'inspector' ? 'directory' : name === 'forward' ? 'back' : name;
  if (key === 'play' || key === 'pause' || key === 'expand' || key === 'undo' || key === 'back')
    return <PorcelainControl uid={uid} kind={key} mirror={name === 'forward' || name === 'redo'} />;
  if (key === 'orbit') return <OrbitalGlobe uid={uid} />;
  if (key === 'refresh') {
    const arrow = (side: 'north' | 'south', href: string, y: number) => {
      const maskId = uid + '-' + side;
      return (
        <g className={'ksf-mi-' + side}>
          <image href={href} y={y} width="48" height="24" />
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x="0"
            y={y}
            width="48"
            height="24"
            style={{ maskType: 'alpha' }}
          >
            <image href={href} y={y} width="48" height="24" />
          </mask>
          <g mask={'url(#' + maskId + ')'}>
            <g transform={side === 'south' ? 'rotate(180 24 24)' : undefined}>
              <circle className="ksf-mi-ripple" opacity="0" r="10" fill={'url(#' + uid + '-porcelain)'} />
            </g>
          </g>
        </g>
      );
    };
    return (
      <>
        <defs>
          <radialGradient id={uid + '-porcelain'}>
            <stop stopColor="white" stopOpacity=".86" />
            <stop offset=".38" stopColor="white" stopOpacity=".46" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
        {arrow('north', motionMaterials.refresh, 0)}
        {arrow('south', motionMaterials.refreshLower, 24)}
      </>
    );
  }
  const source = motionMaterials[key];
  // Glaze follows the moulded parts and travels with them. Preserve the
  // original luminance, edge highlights and transparent contact shadows.
  const finish = {
    filter: ['mist', 'blue', 'M0 0H48V10Q24 20 0 10Z M0 32H48V48H0Z'],
    directory: ['mist', 'blue', 'M0 0H19V48H0Z'],
  } as const;
  const trim = key in finish ? finish[key as keyof typeof finish] : undefined;
  const glaze = {
    blue: ['#102953', '#174698', '#3777c4', '#91c6ef', '#ffffff'],
    mist: ['#243c5e', '#547aa0', '#a6c6e2', '#d5e6ef', '#ffffff'],
  };
  const whole = 'M-1 -1H49V49H-1Z';
  function ceramicArt() {
    if (!trim)
      return (
        <image id={uid + '-art'} href={source} filter={'url(#' + uid + '-clean)'} width="48" height="48" />
      );
    return (
      <g id={uid + '-art'}>
        {[trim[0], trim[1]].map((color, i) => {
          const id = uid + '-' + color;
          const [r, g, b] = [1, 3, 5].map((offset) =>
            glaze[color]
              .map((hex) => (parseInt(hex.slice(offset, offset + 2), 16) / 255).toFixed(3))
              .join(' '),
          );
          return (
            <g key={color}>
              <filter id={id} colorInterpolationFilters="sRGB">
                <feColorMatrix
                  type="matrix"
                  values="0.27 0.48 0.25 0 0  0.27 0.48 0.25 0 0  0.27 0.48 0.25 0 0  0 0 0 1 0"
                />
                <feComponentTransfer>
                  <feFuncA type="table" tableValues="0 .035 .31 .73 1" />
                  <feFuncR type="table" tableValues={r} />
                  <feFuncG type="table" tableValues={g} />
                  <feFuncB type="table" tableValues={b} />
                </feComponentTransfer>
              </filter>
              <clipPath id={id + '-edge'}>
                <path clipRule="evenodd" d={(i ? '' : whole) + trim[2]} />
              </clipPath>
              <image
                href={source}
                width="48"
                height="48"
                clipPath={'url(#' + id + '-edge)'}
                filter={'url(#' + id + ')'}
              />
            </g>
          );
        })}
      </g>
    );
  }
  const face = <use href={'#' + uid + '-art'} />;
  const part = (id: string, path: string, motion?: string, delay = 0, reverse = false) => (
    <g className={motion ? 'ksf-mi-' + motion : undefined} style={{ animationDelay: delay + 'ms' }}>
      <clipPath id={uid + id}>
        <path clipRule="evenodd" d={(reverse ? whole : '') + path} />
      </clipPath>
      <g clipPath={'url(#' + uid + id + ')'}>{face}</g>
    </g>
  );
  const pair = (path: string, front: string, back?: string, under?: ReactNode) => (
    <>
      {part('base', path, back, 0, true)}
      {under}
      {part('move', path, front)}
    </>
  );
  const glint = (d: string, delay = 0) => (
    <path
      className="ksf-mi-trace"
      style={{ animationDelay: delay + 'ms' }}
      opacity="0"
      stroke="#fff"
      strokeLinecap="round"
      strokeWidth=".85"
      d={d}
      pathLength="1"
    />
  );
  function layers() {
    switch (name) {
      case 'directory':
      case 'inspector':
        return (
          <g transform={name === 'inspector' ? 'translate(48 0) scale(-1 1)' : undefined}>
            {pair(
              'M5.4 13.7H18.5V36.3H5.4Z',
              'tool-slide',
              undefined,
              <path fill="#f7f6fa" d="M5.4 13.7H19V36.3H5.4Z" />,
            )}
            <g
              className="ksf-mi-panel-marks"
              stroke="#ad5818"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path className="ksf-mi-tool-grow" d="M25 21h12m-12 8h9" />
              <path className="ksf-mi-tool-nudge" d="M34 19l-6 6 6 6" />
            </g>
          </g>
        );
      case 'more':
        return [0, 1, 2].map((i) => (
          <g key={i}>{part('key' + i, 'M' + (i * 15 + 1) + ' 16h15v19h-15Z', 'tool-rise', 90 * i)}</g>
        ));
      case 'search':
        return (
          <>
            <g className="ksf-mi-tool-lens">{face}</g>
            <path
              className="ksf-mi-tool-write"
              pathLength="1"
              d="M8 17Q9 9 17 7"
              opacity=".82"
              stroke="#fff"
              strokeWidth="1.45"
              strokeLinecap="round"
            />
          </>
        );
      case 'help':
        return (
          <>
            {face}
            <circle className="ksf-mi-tool-pop" cx="24" cy="35" r="2.6" opacity="0" fill="#73baff" />
            <path
              className="ksf-mi-tool-write"
              pathLength="1"
              d="M17.6 18C18 10 31 11 29 19Q28 21 24 24L23.5 27"
              stroke="#267dec"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </>
        );
      case 'filter':
        return (
          <>
            {face}
            <clipPath id={uid + 'mouth'}>
              <ellipse cx="24" cy="8.7" rx="18.7" ry="4.2" />
            </clipPath>
            <g clipPath={'url(#' + uid + 'mouth)'}>
              {[18, 29].map((x, i) => (
                <circle
                  key={x}
                  className="ksf-mi-tool-fall"
                  style={{ animationDelay: i * 120 + 'ms' }}
                  cx={x}
                  cy="8.7"
                  r="2.6"
                  fill={i ? '#fff' : '#ffb53e'}
                />
              ))}
            </g>
            {glint('M10 15L20 29', 180)}
          </>
        );
      case 'monitor':
        return (
          <>
            <g className="ksf-mi-tool-lens">{face}</g>
            <clipPath id={uid + 'screen'}>
              <rect x="4" y="8.6" width="41" height="25.4" />
            </clipPath>
            <g clipPath={'url(#' + uid + 'screen)'}>
              <path className="ksf-mi-gleam" fill="white" opacity="0" d="M2 35L19 6H27L10 35Z" />
            </g>
          </>
        );
      case 'capture':
        return (
          <>
            {pair(
              'M6 18.8L45 4 29.2 34.6 22.6 30 15.6 34.6 14.5 24Z',
              'insert',
              'tray',
              <path className="ksf-mi-fill" d="M14 21H36L30 34.5H15Z" fill="#075e5d" />,
            )}
            {glint('M4 35H44', 130)}
          </>
        );
      case 'flag':
        return (
          <>
            <g className="ksf-mi-silk">{face}</g>
            {glint('M13 9 Q19 8 24 12T40 15', 90)}
          </>
        );
      case 'measure':
        return (
          <>
            {pair('M0 48L48 4V48Z', 'pencil')}
            {glint('M7 37L37 7', 90)}
          </>
        );
      case 'guide':
        return (
          <>
            <defs>
              <linearGradient id={uid + '-cover'} x2=".08" y2="1">
                <stop stopColor="#83c0ff" />
                <stop offset=".22" stopColor="#245ccc" />
                <stop offset=".88" stopColor="#113f94" />
                <stop offset=".96" stopColor="#508be4" />
                <stop offset="1" stopColor="#15449c" />
              </linearGradient>
            </defs>
            <rect
              x=".7"
              y="8.4"
              width="46.6"
              height="35.15"
              rx="3.6"
              fill={'url(#' + uid + '-cover)'}
              stroke="#103e96"
              strokeWidth=".6"
            />
            {face}
            <path
              stroke="#caf1ff"
              opacity=".8"
              strokeWidth=".55"
              strokeLinecap="round"
              d="M1.6 18V12Q1.6 9.5 4 9.5M2 41.5Q2.5 42.6 5 42.6H20M27 42.6H43Q45 42.6 46 41"
            />

            <defs>
              <linearGradient id={uid + '-paper'}>
                <stop stopColor="#c1d4ea" />
                <stop offset=".23" stopColor="#f5faff" />
                <stop offset=".8" stopColor="#fff" />
                <stop offset="1" stopColor="#dfecff" />
              </linearGradient>
            </defs>
            <path
              className="ksf-mi-page-shadow"
              fill="#163870"
              opacity="0"
              d="M24 40 Q28 37 43 39V9Q31 5 24 11Z"
            />
            <g className="ksf-mi-leaf">
              <path
                fill={'url(#' + uid + '-paper)'}
                stroke="#84a8d9"
                strokeWidth=".42"
                d="M24 40 Q30 36 44 39V8Q32 5 24 10Z"
              />
              <path stroke="#279ab7" strokeWidth="2.4" d="M27 13Q32 11 38 11.5" />
              <path
                stroke="#88a6c8"
                strokeWidth=".65"
                d="M27 17Q32 15 41 16M27 19Q32 17 41 18M27 21Q32 19 37 20M27 29Q32 27 41 28M27 31Q32 29 41 30M27 33Q32 31 38 32"
              />
              <path stroke="#ff9e36" strokeWidth="1.4" d="M27 25Q30 24 34 24" />
            </g>
            {glint('M24 39Q30 36 41 38')}
          </>
        );
      case 'moon':
        return (
          <>
            <g className="ksf-mi-moon">
              <image href={source} x="1" y="2.5" width="38" height="43" />
            </g>
            <g className="ksf-mi-star">
              <image href={motionMaterials.glintStar} x="22.8" y="9.5" width="15" height="15" />
            </g>
            <g className="ksf-mi-star" style={{ animationDelay: '125ms' }}>
              <image href={motionMaterials.glintStar} x="35.5" y="21" width="10.8" height="10.8" />
            </g>
          </>
        );
      case 'sun':
        // Both layers are complete silhouettes. The cloud always occludes the
        // sun, including when playback is interrupted or motion is reduced.
        return (
          <>
            <g className="ksf-mi-daylight">
              <image href={source} x="5" y="2" width="39" height="39" />
            </g>
            <g className="ksf-mi-cloud-slide">
              <image href={motionMaterials.cloud} x="0" y="10" width="47" height="47" />
            </g>
          </>
        );
      case 'labels':
        return (
          <>
            {pair(
              'M4.8 17L8 13.4 48 12V48H4.8Z',
              'tag',
              'tag-back',
              <path className="ksf-mi-fill" fill="#e99a39" d="M5 11H39V35H5Z" />,
            )}
            {glint('M7 18Q7 13 12 13H30')}
          </>
        );
    }
  }
  return (
    <g>
      <defs>
        {!trim && name !== 'sun' && name !== 'moon' && (
          <filter id={uid + '-clean'} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncA type="table" tableValues="0 .035 .31 .73 1" />
              <feFuncR type="table" tableValues=".01 .26 .53 .78 1" />
              <feFuncG type="table" tableValues=".02 .27 .54 .8 1" />
              <feFuncB type="table" tableValues=".03 .28 .55 .82 1" />
            </feComponentTransfer>
          </filter>
        )}
        {name !== 'sun' && name !== 'moon' && ceramicArt()}
      </defs>
      {layers()}
    </g>
  );
}
