# 四类模拟图示

本例仅用于检验表达和渲染，不代表实际审批系统或KSF设计。四图共享术语，但分别表达目标、业务流程、逻辑关系和技术结构，不互相推导未给出的事实。

## 用例：申请目标与系统边界

模拟输入：申请人提交申请，审批人审批申请。提交必定检查必填项；驳回是审批时的条件扩展，扩展点为审批决定。

```plantuml
@startuml
!pragma layout smetana
left to right direction
title 用例：申请目标（模拟）
actor "申请人" as Applicant
actor "审批人" as Reviewer
rectangle "申请系统" {
  usecase "提交申请" as Submit
  usecase "检查必填项" as Validate
  usecase "审批申请\n扩展点：审批决定" as Review
  usecase "驳回申请" as Reject
}
Applicant -- Submit
Reviewer -- Review
Submit ..> Validate : <<include>>
Reject ..> Review : <<extend>>
note bottom of Reject
条件：审批人决定驳回
end note
@enduml
```

检查：include指向检查必填项，extend指向审批申请，参与线不表示执行顺序。

## 活动：提交、退回修改与取消

模拟输入：必填完整后提交并结束；不完整时提示修改，申请人可继续编辑或取消。本图只覆盖提交，不把后续审批混入。

```plantuml
@startuml
!pragma layout smetana
title 活动：提交申请与取消（模拟）
start
:编辑申请;
while (必填项完整？) is (否)
  :提示缺失字段及修改位置;
  if (继续编辑？) then (是)
    :修改申请;
  else (否)
    :取消提交;
    stop
  endif
endwhile (是)
:提交申请;
:显示提交成功;
stop
@enduml
```

检查：必填不完整时不会到提交；取消有结束；继续编辑后重新检查必填项，无并行含义。

## ER：申请人与申请的逻辑关系

模拟输入：每个申请恰属一个申请人；一个申请人可有零至多个申请。ID由专业输入明确给出。本图为逻辑模型，不定义数据库类型、索引或事务。实线仅表示已给出的业务关联，不声明标识关系。

```plantuml
@startuml
!pragma layout smetana
title ER：申请归属（逻辑模型，模拟）
entity "申请人" as Applicant {
  * 申请人ID <<PK>>
  --
  姓名
}
entity "申请" as Application {
  * 申请ID <<PK>>
  --
  * 申请人ID <<FK>>
  标题
}
Applicant ||--o{ Application : 提交
@enduml
```

检查：两端数量与正文相同；不能从本例推定其他业务实体也必须有这些字段。

## 分层组件：申请提交的静态依赖

模拟技术输入：界面依赖申请服务；申请服务依赖仓储接口；存储适配器实现该接口。分层为交互、应用、基础设施；图中依赖不表示数据流或执行时序。

```plantuml
@startuml
!pragma layout smetana
title 分层组件：申请提交（静态依赖，模拟）
package "交互层" {
  component "申请界面" as UI
}
package "应用层" {
  component "申请服务" as Service
  interface "申请仓储" as Repository
}
package "基础设施层" {
  component "存储适配器" as Adapter
}
UI ..> Service : 调用
Service ..> Repository : 依赖
Adapter ..|> Repository : 实现
legend bottom
虚线箭头：使用方依赖被依赖方
空心三角：适配器实现接口
分组：职责层，不表示运行次序
endlegend
@enduml
```

检查：服务依赖抽象接口；没有凭空加UI到存储的直连或用箭头表示返回值。
