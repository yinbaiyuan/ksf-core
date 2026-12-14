/* Explicit, opt-in migration of Lawis' installed “任务设置” automation. */
OF.organizationProfile = {
    id: "task-settings", version: "1.3.0", name: "任务设置",
    defaults: {nextActionProjectName: "无需项目", somedayProjectName: "一周后也许"},
    sourceIdentifier: "com.yinbaiyuan.setting_task",
    sourceSHA256: "53e9b5e464fcbb5c86327adb4e5cf4067d6f1d130587c65fb0e2e1e0609b9e25",
    actionability: ["无用垃圾", "将来也许", "参考资料", "需要行动"],
    actionTypes: ["2分钟做完", "下一步行动", "安排为项目", "指派给他人", "日程表任务"],
    withWhom: ["自己", "和团队", "和家人"],
    energyDepth: ["碎片", "专注", "心流-工作", "心流-成长"],
    periods: {"上午": [8, 0, 19, 0], "下午": [13, 30, 19, 0], "晚上": [19, 0, 23, 59]},
    shortcutName: "OmniFocus 添加日历事件"
};
OF.organizationPeriod = function (who, depth, date) {
    var weekend = date.getDay() === 0 || date.getDay() === 6;
    if (who === "和团队") return "上午";
    if (who === "和家人") return weekend ? "上午" : "晚上";
    if (who === "自己") {
        if (depth === "心流-成长") return "晚上";
        if (weekend || depth === "碎片") return "上午";
        if (depth === "专注" || depth === "心流-工作") return "下午";
    }
    return null;
};
OF.organizationDate = function (text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
    if (!m) OF.error("INVALID_INPUT", "Use local calendar date YYYY-MM-DD");
    var d = new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0, 0);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3])
        OF.error("INVALID_INPUT", "Invalid local calendar date");
    return d;
};
OF.organizationCanonical = function (v) {
    if (Array.isArray(v)) return v.map(OF.organizationCanonical);
    if (v && typeof v === "object") {
        var out = {}; Object.keys(v).sort().forEach(function (k) { out[k] = OF.organizationCanonical(v[k]); });
        return out;
    }
    return v;
};
OF.organizationOptions = function () {
    return {profile: OF.clone(OF.organizationProfile),
        tags: flattenedTags.filter(function (g) {
            return ["可行动吗", "如何行动", "和谁做", "精力深度", "指派给"].indexOf(g.name) >= 0 && !g.parent;
        }).map(OF.tag),
        children: flattenedTags.filter(function (g) {
            return g.parent && !g.parent.parent &&
                ["可行动吗", "如何行动", "和谁做", "精力深度", "指派给"].indexOf(g.parent.name) >= 0;
        }).map(OF.tag),
        projects: flattenedProjects.filter(function (p) {
            return OF.enum(p.status) === "Active" || p.name === "等待反馈" || p.tags.some(function (g) {
                return g.name === "安排为项目" || g.name === "将来也许";
            });
        }).map(function (p) { return {id: OF.id(p), name: p.name, status: OF.enum(p.status), tagIds: p.tags.map(OF.id)}; })};
};
OF.organizationPlan = function (a) {
    var t = OF.task(a.id), d = a.decision, profile = OF.organizationProfile;
    var preserve = d.preserveExisting === true;
    OF.checkModified(t, a);
    if (t.project || t.completed || t.effectiveCompletionDate || t.effectiveCompletedDate || t.effectiveDropDate)
        OF.error("INVALID_STATE", "Organize an unfinished task, not a project root or a finished item");
    var plan = {id: a.id, profile: {id: profile.id, version: profile.version},
        before: OF.taskData(t), branch: d.actionability, ready: true, missing: [], warnings: [],
        patch: {tagIds: [], deferDate: null, plannedDate: null, dueDate: null},
        destinationProjectId: null, lifecycle: null, planningTask: null, externalAction: null};
    if (preserve) {
        delete plan.patch.deferDate; delete plan.patch.plannedDate; delete plan.patch.dueDate;
    }
    var context = [], selections = d.tagSelections || [];
    selections.forEach(function (id) { OF.get("tags", id); });
    function missing(field, reason, candidates) {
        plan.missing.push({field: field, reason: reason, candidates: candidates || []});
        return null;
    }
    function tag(parentName, name) {
        var candidates = flattenedTags.filter(function (g) {
            return g.parent && !g.parent.parent && g.parent.name === parentName &&
                g.name.replace(/\s/g, "") === name.replace(/\s/g, "");
        });
        var chosen = candidates.filter(function (g) { return selections.indexOf(OF.id(g)) >= 0; });
        if (chosen.length === 1) candidates = chosen;
        if (candidates.length !== 1) return missing("tag:" + parentName + "/" + name,
            candidates.length ? "标签重名，请通过 decision.tagSelections 指定 ID" : "缺少所需标签；不会自动创建", candidates.map(OF.tag));
        var g = candidates[0]; context.push(OF.tag(g));
        if (!g.effectiveActive) plan.warnings.push("标签当前非活动：" + OF.path(g));
        return OF.id(g);
    }
    function addTag(patch, parentName, name) {
        var id = tag(parentName, name); if (id && patch.tagIds.indexOf(id) < 0) patch.tagIds.push(id);
    }
    function destination(candidates, id) {
        var selected = id ? candidates.filter(function (p) { return OF.id(p) === id; }) : candidates;
        if (selected.length !== 1) return missing("projectId",
            id ? "所选项目不符合此分支的项目状态或标签" : "需要选择符合条件的项目",
            candidates.map(function (p) { return {id: OF.id(p), name: p.name, status: OF.enum(p.status)}; }));
        var p = selected[0];
        // Also protect against moves into the task's own descendants.
        OF.taskLocation({projectId: OF.id(p)}, t);
        context.push({projectId: OF.id(p), name: p.name, status: OF.enum(p.status),
            folderId: OF.id(p.parentFolder), modified: OF.iso(p.task.modified), tagIds: p.tags.map(OF.id)});
        return OF.id(p);
    }
    function scheduled(patch, choices, prefix) {
        ["withWhom", "energyDepth", "estimatedMinutes", "date"].forEach(function (field) {
            if (choices[field] === undefined || choices[field] === null) missing(prefix + field, "需要明确此项业务信息");
        });
        if (choices.withWhom) addTag(patch, "和谁做", choices.withWhom);
        if (choices.energyDepth) addTag(patch, "精力深度", choices.energyDepth);
        if (choices.estimatedMinutes) patch.estimatedMinutes = choices.estimatedMinutes;
        if (!choices.date) return;
        var date = OF.organizationDate(choices.date);
        var automatic = OF.organizationPeriod(choices.withWhom, choices.energyDepth, date);
        var period = choices.period || automatic;
        if (!period) { missing(prefix + "period", "无法自动确定时间段"); return; }
        if (choices.period && automatic && choices.period !== automatic)
            plan.warnings.push("本次显式时间段覆盖自动值：" + automatic + " → " + choices.period);
        var hours = profile.periods[period], due = new Date(date);
        date.setHours(hours[0], hours[1], 0, 0); due.setHours(hours[2], hours[3], 0, 0);
        patch.deferDate = OF.iso(date); patch.dueDate = OF.iso(due); patch.plannedDate = null;
        plan.localTime = {date: choices.date, period: period, utcOffsetMinutes: -date.getTimezoneOffset()};
    }
    var allowed = ["actionability", "tagSelections", "allowChildren", "preserveExisting"];
    if (d.actionability === "无用垃圾") plan.lifecycle = "drop";
    else if (d.actionability === "将来也许") {
        allowed.push("projectId");
        var somedayProjects = flattenedProjects.filter(function (p) {
            return OF.enum(p.status) === "OnHold" && p.tags.some(function (g) { return g.name === "将来也许"; });
        });
        if (preserve && !d.projectId) somedayProjects = somedayProjects.filter(function (p) {
            return p.name === profile.defaults.somedayProjectName;
        });
        plan.destinationProjectId = destination(somedayProjects, d.projectId);
    } else if (d.actionability === "参考资料") {
        allowed.push("referencePath"); plan.lifecycle = "complete";
        if (!d.referencePath) missing("referencePath", "需要明确 Markdown 文件的绝对路径");
        plan.externalAction = {type: "reference", path: d.referencePath || null, content: t.note || ""};
    } else if (d.actionability === "需要行动") {
        allowed.push("actionType");
        if (!d.actionType) missing("actionType", "需要选择如何行动");
        if (d.actionType) { plan.branch = d.actionType; addTag(plan.patch, "如何行动", d.actionType); }
        if (d.actionType === "2分钟做完") {
            allowed.push("done"); plan.lifecycle = "complete";
            if (d.done !== true) missing("done", "实际完成后才能标记完成；两分钟分类不代表已经做完");
        } else if (d.actionType === "下一步行动") {
            allowed = allowed.concat(["withWhom", "energyDepth", "estimatedMinutes", "date", "period", "projectId"]);
            scheduled(plan.patch, d, "");
            var returnFromSomeday = preserve && t.containingProject &&
                OF.enum(t.containingProject.status) === "OnHold" && t.containingProject.tags.some(function (g) { return g.name === "将来也许"; });
            if (d.projectId || (preserve ? (!t.containingProject || returnFromSomeday) : (!t.containingProject && !t.assignedContainer))) {
                var actionProjects = flattenedProjects.filter(function (p) {
                    return OF.enum(p.status) === "Active" && (preserve || p.tags.some(function (g) { return g.name === "安排为项目"; }));
                });
                if (preserve && !d.projectId) actionProjects = actionProjects.filter(function (p) {
                    return p.name === profile.defaults.nextActionProjectName;
                });
                plan.destinationProjectId = destination(actionProjects, d.projectId);
            }
        } else if (d.actionType === "指派给他人") {
            allowed = allowed.concat(["assigneeTagId", "assigneeName", "projectId", "date", "period"]);
            if (preserve) allowed = allowed.concat(["withWhom", "energyDepth", "estimatedMinutes"]);
            plan.destinationProjectId = destination(flattenedProjects.filter(function (p) {
                return p.name === "等待反馈" && OF.enum(p.status) === "Active";
            }), d.projectId);
            var assignee = d.assigneeTagId ? OF.get("tags", d.assigneeTagId) : null;
            var candidates = flattenedTags.filter(function (g) { return g.parent && !g.parent.parent && g.parent.name === "指派给"; });
            if (!assignee) missing("assigneeTagId", "需要选择指派对象", candidates.map(OF.tag));
            else if (!candidates.some(function (g) { return OF.id(g) === OF.id(assignee); }))
                OF.error("INVALID_INPUT", "Assignee must be a direct child of 指派给");
            if (assignee) {
                context.push(OF.tag(assignee)); plan.patch.tagIds.push(OF.id(assignee));
                var name = assignee.name === "其他人" ? d.assigneeName : assignee.name;
                if (!name || !name.trim()) missing("assigneeName", "其他人需要明确姓名");
                else plan.patch.name = "【" + name.trim() + "】" + t.name.replace(/^【[^】]+】\s*/, "");
                if (preserve) scheduled(plan.patch, d, "");
                else scheduled(plan.patch, {withWhom: assignee.name.toLowerCase().indexOf("family") >= 0 ? "和家人" : "和团队",
                    energyDepth: "碎片", estimatedMinutes: 5, date: d.date, period: d.period}, "");
            }
        } else if (d.actionType === "安排为项目") {
            allowed.push("planning"); plan.lifecycle = "project";
            plan.planningTask = {name: "【计划】" + t.name,
                patch: {tagIds: [], deferDate: null, plannedDate: null, dueDate: null}};
            if (preserve) {
                delete plan.planningTask.patch.deferDate;
                delete plan.planningTask.patch.plannedDate;
                delete plan.planningTask.patch.dueDate;
            }
            addTag(plan.planningTask.patch, "可行动吗", "需要行动");
            addTag(plan.planningTask.patch, "如何行动", "下一步行动");
            scheduled(plan.planningTask.patch, d.planning || {}, "planning.");
        } else if (d.actionType === "日程表任务") {
            allowed.push("calendar"); plan.lifecycle = "complete";
            if (!d.calendar) missing("calendar", "需要日历、开始时间和持续分钟数");
            else {
                if (!d.calendar.startDate) missing("calendar.startDate", "开始时间不能为空");
                else {
                    var start = OF.date(d.calendar.startDate), end = new Date(start.getTime() + d.calendar.durationMinutes * 60000);
                    var taskURL = "omnifocus:///task/" + a.id;
                    plan.externalAction = {type: "calendar", shortcutName: profile.shortcutName,
                        payload: {title: t.name, startDate: OF.iso(start), endDate: OF.iso(end),
                            notes: "OmniFocus: " + taskURL + (t.note ? "\n\n" + t.note : ""),
                            url: taskURL, calendarName: d.calendar.calendarName, calendar: d.calendar.calendarName}};
                }
            }
        }
    }
    addTag(plan.patch, "可行动吗", d.actionability);
    // Even terminal Inbox items receive a project before lifecycle processing.
    // Missing/ambiguous someday or delegation targets must never be hidden by fallback.
    if (preserve && !t.containingProject && !plan.destinationProjectId &&
        plan.lifecycle && plan.lifecycle !== "project" &&
        d.actionability !== "将来也许" && d.actionType !== "指派给他人") {
        plan.destinationProjectId = destination(flattenedProjects.filter(function (p) {
            return OF.enum(p.status) === "Active" && p.name === profile.defaults.nextActionProjectName;
        }), null);
    }
    Object.keys(d).forEach(function (key) {
        if (allowed.indexOf(key) < 0) OF.error("INVALID_INPUT", "Field does not apply to this branch: " + key);
    });
    if (plan.lifecycle && plan.lifecycle !== "project" && t.hasChildren && d.allowChildren !== true)
        missing("allowChildren", "此操作会影响子任务，请先核对后代范围");
    if (preserve) {
        var groups = ["可行动吗", "如何行动", "和谁做", "精力深度", "指派给"];
        t.tags.forEach(function (g) {
            var managed = groups.indexOf(g.name) >= 0 && !g.parent ||
                g.parent && !g.parent.parent && groups.indexOf(g.parent.name) >= 0;
            if (!managed && plan.patch.tagIds.indexOf(OF.id(g)) < 0) plan.patch.tagIds.push(OF.id(g));
        });
        plan.warnings.push("保留非整理分类标签；执行行动须明确日期、预计时长并按原脚本生成开始与结束时间，未排期事项归将来也许");
    }
    OF.applyTags(t, plan.patch.tagIds, "replace", true);
    if (plan.planningTask) OF.applyTags({tags: []}, plan.planningTask.patch.tagIds, "replace", true);
    if (!preserve && t.tags.length) plan.warnings.push("按原流程替换全部原有标签");
    if (!preserve && (t.deferDate || t.plannedDate || t.dueDate)) plan.warnings.push("按原流程重置原有三类日期");
    plan.ready = plan.missing.length === 0;
    // Read-back state, decisions, native destinations and profile all participate. Receipts do not.
    plan.planToken = OF.fingerprint(JSON.stringify(OF.organizationCanonical({profile: profile, before: plan.before,
        decision: d, context: context, patch: plan.patch, destination: plan.destinationProjectId,
        planning: plan.planningTask, external: plan.externalAction})));
    return plan;
};
OF.organizationPreflight = function (a) {
    var p = OF.organizationPlan(a);
    if (!p.ready) OF.error("NEEDS_INPUT", "Organization needs business decisions; no changes made", {plan: p});
    if (a.planToken !== p.planToken) OF.error("CONFLICT", "Plan context changed; read a fresh preview", {plan: p});
    if (p.externalAction && p.externalAction.type === "calendar") {
        var r = a.calendarReceipt, desired = p.externalAction.payload;
        if (!r) OF.error("EXTERNAL_ACTION_REQUIRED", "Create and verify the calendar event before completing the task", {plan: p});
        if (["title", "calendarName"].some(function (k) { return r[k] !== desired[k]; }) ||
            ["startDate", "endDate"].some(function (k) { return !r[k] || OF.iso(OF.date(r[k])) !== desired[k]; }))
            OF.error("INVALID_CALENDAR_RECEIPT", "Calendar receipt differs from the planned event");
    } else if (a.calendarReceipt) OF.error("INVALID_INPUT", "Calendar receipt only applies to calendar tasks");
    return p;
};
OF.organization = function (op, a) {
    if (op === "organization.options") return OF.organizationOptions();
    if (op === "organization.preview") return OF.organizationPlan(a);
    var p = OF.organizationPreflight(a), t = OF.task(a.id), completed = null, project = null, created = [];
    if (p.externalAction && p.externalAction.type === "reference" &&
        (!a._referenceReceipt || a._referenceReceipt.planToken !== p.planToken || a._referenceReceipt.id !== a.id))
        OF.error("EXTERNAL_ACTION_REQUIRED", "Reference file must be saved and verified by the local CLI before task completion");
    try {
        OF.applyPatch("tasks", t, p.patch); OF.verifyPatch("tasks", t, p.patch);
        if (p.destinationProjectId) {
            moveTasks([t], OF.get("projects", p.destinationProjectId).ending);
            if (OF.id(t.containingProject) !== p.destinationProjectId)
                OF.error("VERIFICATION_FAILED", "Organization destination differs");
        }
        if (p.lifecycle === "project") {
            var converted = convertTasksToProjects([t], library.ending);
            project = converted && converted[0];
            if (!project) OF.error("OUTCOME_UNKNOWN", "No project returned after conversion");
            created.push({kind: "projects", id: OF.id(project)}); project.containsSingletonActions = true;
            var next = new Task(p.planningTask.name, project.ending);
            created.push({kind: "tasks", id: OF.id(next)});
            OF.applyPatch("tasks", next, p.planningTask.patch); OF.verifyPatch("tasks", next, p.planningTask.patch);
            p.createdPlanningTask = OF.taskData(next);
        } else if (p.lifecycle === "complete") completed = OF.objects("tasks.complete", {id: a.id});
        else if (p.lifecycle === "drop") completed = OF.objects("tasks.drop", {id: a.id, allOccurrences: false});
        return {id: a.id, applied: true, branch: p.branch, planToken: p.planToken,
            task: OF.taskData(OF.task(a.id)), project: project ? OF.data("projects", project) : null,
            planningTask: p.createdPlanningTask || null, completion: completed,
            externalReceipt: a._referenceReceipt || a.calendarReceipt || null, created: created, atomic: false};
    } catch (e) {
        e.details = Object.assign({}, e.details || {}, {id: a.id, created: created,
            mayHaveApplied: true, atomic: false}); throw e;
    }
};
