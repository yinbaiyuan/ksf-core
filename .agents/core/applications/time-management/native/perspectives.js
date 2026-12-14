OF.perspective = function (id, allowBuiltin) {
    if (id.startsWith("builtin:")) {
        var key = id.slice(8), builtIn = Perspective.BuiltIn[key];
        if (!builtIn || (Perspective.BuiltIn.all || []).indexOf(builtIn) < 0) OF.error("NOT_FOUND", "Built-in perspective not found");
        if (!allowBuiltin) OF.error("UNSUPPORTED_CAPABILITY", "Built-in perspective rules are not editable/exposed");
        return builtIn;
    }
    var custom = Perspective.Custom.byIdentifier(id);
    if (!custom) OF.error("NOT_FOUND", "Custom perspective ID not found", {id: id});
    return custom;
};
OF.perspectiveData = function (p) {
    return {id: OF.id(p), name: p.name, aggregation: p.archivedTopLevelFilterAggregation,
        rules: OF.clone(p.archivedFilterRules || [])};
};
OF.rule = function (rule, task) {
    var keys = Object.keys(rule), result = null, reason = "", children;
    if (OF.has(rule, "disabledRule"))
        return {result: null, disabled: true, reason: "Rule is disabled", raw: OF.clone(rule)};
    if (Array.isArray(rule.aggregateRules)) {
        children = rule.aggregateRules.map(function (r) { return OF.rule(r, task); });
        result = OF.aggregate(rule.aggregateType || "all", children);
        return {result: result, aggregation: rule.aggregateType || "all", children: children};
    }
    if (keys.length !== 1) return {result: null, reason: "Unknown rule shape", raw: OF.clone(rule)};
    var key = keys[0], v = rule[key], assigned = [];
    if (task) task.tags.forEach(function (g) { assigned = assigned.concat(OF.ancestorIds(g)); });
    var known = ["actionAvailability", "actionIsLeaf", "actionHasDeferDate", "actionHasDueDate",
        "actionHasPlannedDate", "actionHasDuration", "actionHasAnyOfTags", "actionHasAllOfTags", "actionHasNoProject", "actionIsFlagged"];
    if (known.indexOf(key) < 0) return {result: null, reason: "Unknown rule; preserved verbatim", raw: OF.clone(rule)};
    if (!task) return {result: null, key: key, value: v};
    if (key === "actionAvailability") {
        var status = OF.enum(task.taskStatus);
        if (v === "available") result = OF.available(task);
        else if (v === "remaining") result = !task.effectiveCompletionDate && !task.effectiveCompletedDate && !task.effectiveDropDate;
        else if (v === "completed") result = !!(task.effectiveCompletionDate || task.effectiveCompletedDate);
        else if (v === "dropped") result = !!task.effectiveDropDate;
        else if (v === "firstAvailable") {
            if (!OF.available(task)) result = false;
            else if (status === "Next") result = true;
            else if (task.containingProject && task.containingProject.containsSingletonActions) result = true;
            else if (task.containingProject && task.parent === task.containingProject.task)
                result = OF.id(task.containingProject.nextTask) === OF.id(task);
            else { result = null; reason = "First-available refinement is not exposed for this nested item"; }
        }
        reason = reason || "Native taskStatus=" + status + "; effectiveDeferDate=" + OF.iso(task.effectiveDeferDate);
    }
    if (key === "actionIsLeaf") result = !task.hasChildren === v;
    if (key === "actionHasDeferDate") result = !!task.effectiveDeferDate === v;
    if (key === "actionHasDueDate") result = !!task.effectiveDueDate === v;
    if (key === "actionHasPlannedDate") result = !!task.effectivePlannedDate === v;
    if (key === "actionHasDuration") result = (typeof task.estimatedMinutes === "number" && isFinite(task.estimatedMinutes)) === v;
    if (key === "actionHasNoProject") result = !task.containingProject === v;
    if (key === "actionIsFlagged") result = task.effectiveFlagged === v;
    if (key === "actionHasAnyOfTags" || key === "actionHasAllOfTags") {
        var hits = v.map(function (id) { return assigned.indexOf(id) >= 0; });
        result = key === "actionHasAnyOfTags" ? hits.some(Boolean) : hits.every(Boolean);
        reason = "Assigned tags and their ancestors are compared by ID";
    }
    return {result: result, key: key, value: v, reason: reason};
};
OF.aggregate = function (kind, rows) {
    var values = rows.filter(function (x) { return !x.disabled; }).map(function (x) { return x.result; });
    if (kind === "all") return values.indexOf(false) >= 0 ? false : values.indexOf(null) >= 0 ? null : true;
    if (kind === "any") return values.indexOf(true) >= 0 ? true : values.indexOf(null) >= 0 ? null : false;
    if (kind === "none") return values.indexOf(true) >= 0 ? false : values.indexOf(null) >= 0 ? null : true;
    return null;
};
OF.protectedRules = function (rules) {
    var found = [];
    rules.forEach(function walk(r) {
        if (OF.has(r, "disabledRule") || (!r.aggregateRules && OF.rule(r, null).reason)) found.push(JSON.stringify(r));
        if (r.aggregateRules) r.aggregateRules.forEach(walk);
    });
    return found;
};
OF.validatePerspectivePatch = function (p, patch, allowRemoval) {
    if (patch.name && Perspective.Custom.all.some(function (x) { return OF.id(x) !== OF.id(p) && x.name === patch.name; }))
        OF.error("AMBIGUOUS_MATCH", "Another custom perspective already has that name");
    if (patch.rules) {
        var visit = function (r, depth) {
            if (depth > 32) OF.error("INVALID_INPUT", "Rule nesting exceeds 32");
            if (!r || typeof r !== "object" || Array.isArray(r)) OF.error("INVALID_INPUT", "Rule must be an object");
            if (r.aggregateRules) {
                if (!Array.isArray(r.aggregateRules) || ["all", "any", "none"].indexOf(r.aggregateType) < 0)
                    OF.error("INVALID_INPUT", "Invalid aggregate rule");
                r.aggregateRules.forEach(function (child) { visit(child, depth + 1); });
            }
            if (r.disabledRule) visit(r.disabledRule, depth + 1);
            Object.keys(r).forEach(function (key) {
                if (key === "actionIsInInbox") OF.error("INVALID_INPUT", "Unknown native archive predicate actionIsInInbox; use the native editor's actionHasNoProject predicate");
                if (key === "actionAvailability" &&
                    ["firstAvailable", "available", "remaining", "completed", "dropped"].indexOf(r[key]) < 0)
                    OF.error("INVALID_INPUT", "Unknown availability value");
                if (["actionIsLeaf", "actionHasDeferDate", "actionHasDueDate", "actionHasPlannedDate",
                    "actionHasDuration", "actionHasNoProject", "actionIsFlagged"].indexOf(key) >= 0 && typeof r[key] !== "boolean")
                    OF.error("INVALID_INPUT", "Boolean rule requires a boolean value");
                if (["actionHasAnyOfTags", "actionHasAllOfTags"].indexOf(key) >= 0) {
                    if (!Array.isArray(r[key])) OF.error("INVALID_INPUT", "Tag rule must contain an ID array");
                    r[key].forEach(function (id) { OF.get("tags", id); });
                }
            });
        };
        patch.rules.forEach(function (r) { visit(r, 0); });
        var before = OF.protectedRules(p.archivedFilterRules || []), after = OF.protectedRules(patch.rules).slice();
        var missing = before.filter(function (raw) {
            var index = after.indexOf(raw); if (index < 0) return true; after.splice(index, 1); return false;
        });
        if (missing.length && !allowRemoval)
            OF.error("RULE_LOSS", "Unknown/disabled rules would be removed; preserve them or explicitly authorize removal",
                {rules: missing.map(JSON.parse)});
    }
};
OF.perspectives = function (op, a) {
    if (op === "perspectives.list") {
        var built = Perspective.BuiltIn.all || [];
        return {items: built.map(function (p) { return {id: OF.id(p), name: p.name, custom: false}; })
            .concat(Perspective.Custom.all.map(function (p) { return {id: OF.id(p), name: p.name, custom: true}; }))};
    }
    var p = OF.perspective(a.id, op === "perspectives.items" || op === "perspectives.get");
    if (op === "perspectives.get") return a.id.startsWith("builtin:") ?
        {id: a.id, name: p.name, custom: false, editable: false, rules: null, aggregation: null} : OF.perspectiveData(p);
    if (op === "perspectives.update") {
        if (a.ifSnapshot && JSON.stringify(OF.perspectiveData(p)) !== JSON.stringify(a.ifSnapshot))
            OF.error("CONFLICT", "Perspective changed after preview; no rules were overwritten");
        OF.validatePerspectivePatch(p, a.patch, a.allowRuleRemoval);
        var previous = OF.perspectiveData(p), patch = a.patch;
        if (OF.has(patch, "rules")) p.archivedFilterRules = OF.clone(patch.rules);
        if (OF.has(patch, "aggregation")) p.archivedTopLevelFilterAggregation = patch.aggregation;
        if (OF.has(patch, "name")) p.name = patch.name;
        var now = OF.perspectiveData(p);
        if ((OF.has(patch, "rules") && JSON.stringify(now.rules) !== JSON.stringify(patch.rules)) ||
            (patch.aggregation && now.aggregation !== patch.aggregation) || (patch.name && now.name !== patch.name))
            OF.error("VERIFICATION_FAILED", "Perspective read-back differs", {actual: now, previous: previous});
        return {perspective: now, previous: previous, displayMayNeedRefresh: true};
    }
    if (op === "perspectives.diagnose") {
        var task = OF.task(a.taskId), rules = p.archivedFilterRules || [];
        var rows = rules.map(function (r) { return OF.rule(r, task); });
        var blockers = [], now = new Date();
        if (task.effectiveDeferDate && task.effectiveDeferDate > now)
            blockers.push({code: "DEFERRED", until: OF.iso(task.effectiveDeferDate)});
        if (!task.effectiveActive) blockers.push({code: "INACTIVE_CONTAINER_OR_TASK"});
        var tags = task.tags.filter(function (g) { return !g.effectiveActive || !g.allowsNextAction; }).map(OF.tag);
        if (tags.length) blockers.push({code: "TAG_STATE", tags: tags});
        if (!OF.available(task) && !blockers.length && !task.completed && !task.effectiveDropDate)
            blockers.push({code: "SEQUENCE_OR_CONTAINER", parentId: OF.id(task.parent)});
        return {perspective: OF.perspectiveData(p), task: OF.taskData(task),
            duration: {value: String(task.estimatedMinutes), valueType: typeof task.estimatedMinutes,
                finite: typeof task.estimatedMinutes === "number" && isFinite(task.estimatedMinutes)},
            matchesRules: OF.aggregate(p.archivedTopLevelFilterAggregation || "all", rows),
            rules: rows, blockers: blockers, scope: "rules-and-native-properties",
            limitations: ["Saved focus, sidebar selection and window search can also filter visible results.",
                "Unknown rules produce null rather than a guessed match."]};
    }
    if (op === "perspectives.items") {
        var win = document.windows[0];
        if (!win) OF.error("NO_WINDOW", "Native perspective evaluation requires an open OmniFocus window");
        var previous = win.perspective, focus = win.focus.slice();
        var selection = win.selection;
        var selected = [];
        [selection.tasks, selection.projects, selection.folders, selection.tags].forEach(function (items) {
            if (items) items.forEach(function (item) { selected.push(item); });
        });
        var rows = [], seen = {}, warnings = [];
        try {
            win.perspective = p;
            var walk = function (node) {
                if (!node) return;
                var o = node.object;
                if (o instanceof Task && !seen[OF.id(o)]) { seen[OF.id(o)] = true; rows.push(o); }
                (node.children || []).forEach(walk);
            };
            walk(win.content.rootNode);
        } finally {
            // Restore only the window still controlled by this call.
            if (win.perspective === p) {
                try { win.perspective = previous; win.focus = focus; if (selected.length) win.selectObjects(selected); }
                catch (e) { warnings.push({code: "UI_RESTORE_FAILED", message: String(e)}); }
            }
        }
        return Object.assign(OF.page("tasks", rows, a), {perspectiveId: a.id, native: true, warnings: warnings});
    }
    OF.error("UNSUPPORTED_CAPABILITY", op);
};
