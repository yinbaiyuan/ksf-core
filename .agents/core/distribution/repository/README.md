<p align="center">
  <img src=".agents/core/docs/assets/readme/ksf.svg" alt="KSF" width="188">
</p>

<h4 align="center">让 Agent 成为你的十倍速工作搭档</h4>

<p align="center">
  把经验变成能力，把能力变成成果。
</p>

<p align="center">
  <a href="#快速开始"><strong>快速开始</strong></a> · <a href="#试一试">试一试</a> · <a href="#工作台与能力">工作台与能力</a> · <a href="https://ksfos.cn/">官网</a> · <a href=".agents/core/docs/README.md">文档</a> · <a href="https://github.com/yinbaiyuan/ksf-core/releases">下载</a>
</p>

![KSF 工作台，当前任务和工作统计位于左侧，常用应用位于右侧，底部是程序坞](.agents/core/docs/assets/readme/workbench.jpg)

<p align="center"><sub>「青山既白」主题 · 开发实例实拍，统计为示例，发行版界面可能不同。</sub></p>

**KSF 是面向个人与团队的 AI 工作框架**，既是知识库框架，也是工作流框架。你在工作台里改计划、看进度、验收成果。Agent 通过命令行和应用接口读写同一份本地数据。

- **推进项目**　从任务记录找回目标、决定和下一步，直接在上次的成果上修改。
- **积累知识**　把判断、依据和适用条件一起保存。遇到新证据，能追溯原文、修正结论。
- **共享能力**　把验证过的方法和验收标准打包。同事安装后，可以直接用自己的数据工作。

## 快速开始

在 Codex、WorkBuddy 等能读写本地文件、运行终端命令的 Agent 客户端里，发送下面这段话。

```text
帮我打开 KSF 工作台。
若本机没有 KSF，请按 GitHub 仓库
yinbaiyuan/ksf-core 的发行说明
安装并初始化，带我完成首次设置。
```

[下载发行包](https://github.com/yinbaiyuan/ksf-core/releases/latest)（macOS Apple 芯片 / Windows x64） · [手动安装](.agents/core/docs/distribution.md#文件夹) · [Linux 与 WSL2](.agents/core/docs/runtime/linux.md)

<details>
<summary><strong>用 GitHub 模板创建自己的私有工作空间</strong></summary>

1. [从 KSF Core 创建仓库](https://github.com/yinbaiyuan/ksf-core/generate)，仅复制默认分支，选择 **Private**。
2. 克隆自己的仓库，用 Agent 打开根目录。初始化前保持模板文件原样。
3. 请 Agent 按根目录的 `AGENTS.md` 执行首次初始化，重新读取入口，完成首次设置并打开工作台。

首次初始化会联网核对来源，保留模板分支 `core-main`，创建并切换到个人分支 `main`。[查看命令与恢复步骤](.agents/core/docs/distribution.md#私有仓库)

</details>

## 试一试

**第一次对话**　在 KSF 根目录打开 Agent，让它帮你选 API 套餐。所有数据都在下面，无需准备文件。

```text
新建「API 选型」项目。
按量版每千次 5 元。
包月版 120 元含 4 万次，
超出部分每千次 3 元。
每月用 2 万次，哪个省钱？
把报价、月费和推荐理由存成比价表。
请给我项目里的文件路径。
```

**第二次对话**　等比价表保存后，在同一目录新开对话，只告诉它用量变了。

```text
继续「API 选型」。每月涨到 6 万次，
还选原套餐吗？把新结果追加到原表。
```

打开项目里的**同一份比价表**，你应该能看到两次选择和改选的理由。

| 每月用量 | 按量版 | 包月版 |
| --- | ---: | ---: |
| 2 万次 | **100 元** | 120 元 |
| 6 万次 | 300 元 | **180 元** |

第二次对话里没有单价，也没有提到超额费。要算出 **180 元**，Agent 得从项目里找回原始报价，用 120 元的月费加上 2 万次的超额费。

## 把经验变成团队能力

**用量涨到多少就该换套餐？** 每月 2.4 万次时，两种套餐都是 120 元。再多用，包月就更便宜。

换一家供应商，临界点就变了。你可以让 Agent 把找临界点的方法留下来。

> 把比价方法做成一项 KSF 基本功。比较套餐时，列出不同用量下的总价。如果有临界点，在两侧分别验算。用虚构数据测试，不带入项目里的报价。

验证通过后，把这项基本功发布到团队的[私有能力源](.agents/core/docs/sources.md)。同事从[能力商店](.agents/core/docs/cli/ability-store.md)安装后，比较云存储或短信套餐时也能用。要每天跟踪用量，还可以用 [KSF SDK](.agents/core/docs/app-development/cards.md) 做一张桌面卡片，显示离临界点还有多远。

## 工作台与能力

<table>
  <tr>
    <td width="50%" align="center">
      <strong>KSF 时间管理</strong><br>
      <sub>安排日程，查看到期任务</sub><br><br>
      <a href=".agents/core/docs/assets/readme/time-management.jpg"><img src=".agents/core/docs/assets/readme/time-management.jpg" alt="KSF 时间管理，预测视图中的日程时间轴与比价任务截止提醒"></a>
    </td>
    <td width="50%" align="center">
      <strong>KSF 项目</strong><br>
      <sub>对照报价，跟进比价任务</sub><br><br>
      <a href=".agents/core/docs/assets/readme/projects.jpg"><img src=".agents/core/docs/assets/readme/projects.jpg" alt="KSF 项目，API 选型的里程碑、相关文件、两档用量的费用和下一步"></a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>KSF 能力</strong><br>
      <sub>查看搭档引用的基本功</sub><br><br>
      <a href=".agents/core/docs/assets/readme/abilities.jpg"><img src=".agents/core/docs/assets/readme/abilities.jpg" alt="KSF 能力，系统内置能力的引用关系，项目管理搭档连接四项基本功"></a>
    </td>
    <td width="50%" align="center">
      <strong>KSF 组件库</strong><br>
      <sub>试用滑块、表格和日历</sub><br><br>
      <a href=".agents/core/docs/assets/readme/components.jpg"><img src=".agents/core/docs/assets/readme/components.jpg" alt="KSF 组件库，组件总览中的交互示例，包括滑块、评分、表格和日历"></a>
    </td>
  </tr>
</table>

<p align="center"><sub>实例实拍 · 示例数据 · 点击查看原图</sub></p>

[项目窗口](.agents/core/docs/handbook/task-execution.md)里，比价表旁写着下一步要验算的临界点。在[能力图谱](.agents/core/docs/handbook/abilities.md)左上角，[项目管理搭档](.agents/core/abilities/partners/project-manager/partner.md)连着四项基本功，分别用来[定方案](.agents/core/abilities/competencies/project-definition/competency.md)、[拆计划](.agents/core/abilities/competencies/project-planning/competency.md)、[推进执行](.agents/core/abilities/competencies/project-control/competency.md)和[核对验收证据](.agents/core/abilities/competencies/project-acceptance/competency.md)。

KSF 用[四类能力](.agents/core/docs/objects/overview.md)定义工作。这些定义保存在文件里，由你正在使用的 Agent 读取和执行。一个 Agent 可以承担多项职责。

- **助理**（Assistant）协调多个搭档，安排分工、交接和复核。
- **搭档**（Partner）持续负责一类工作，按进展选择合适的基本功。
- **基本功**（Competency）写明操作步骤、判断依据和验收标准。
- **数据包**（DataPackage）组织一组参考资料，说明来源和使用条件。

<details>
<summary><strong>KSF 的名字与设计理念</strong></summary>

**Key Success Factors（关键成功要素）** 提醒我们在复盘时追问，究竟是哪一步改变了结果？

**Knowledge · Skill · Flywheel（知识、技能、飞轮）** 描述经验如何积累。把判断和依据留下来，把有效的做法教给 Agent，再用下一次交付检验和改进它。

我们的目标是让 Agent 成为你的「十倍速工作搭档」，让个人经验变成团队共同的能力，帮助团队逐步成长为 AI 原生团队。[了解「立」字模型](.agents/core/docs/handbook/overview.md#立字模型)

</details>

## 文档与贡献

- **使用 KSF**　[首次使用与排障](.agents/core/docs/handbook/getting-started.md) · [知识与档案](.agents/core/docs/handbook/assets.md) · [工作台与应用](.agents/core/docs/handbook/workbench.md)
- **扩展 KSF**　[应用开发](.agents/core/docs/app-development/README.md) · [能力分发](.agents/core/docs/ability-distribution.md) · [CLI 参考](.agents/core/docs/cli/index.md)
- **参与开发**　[系统架构](.agents/core/docs/handbook/architecture.md) · [贡献指南](.agents/core/docs/cli/contribute.md) · [提交问题](https://github.com/yinbaiyuan/ksf-core/issues)
