/* Fixed Omni Automation business adapter. No caller-supplied script is evaluated. */
var OF = {};
OF.error = function (code, message, details) {
    var e = new Error(message); e.code = code; e.details = details; throw e;
};
OF.id = function (o) {
    if (!o) return null;
    var id = o.identifier || (o.id && o.id.primaryKey);
    if (id) return id;
    var builtIn = String(o).match(/^\[object Perspective\.BuiltIn:\s*([^\]]+)\]$/);
    return builtIn ? "builtin:" + builtIn[1] : null;
};
OF.enum = function (v) {
    if (v === null || v === undefined) return null;
    var s = String(v), m = s.match(/:\s*([^\]]+)\]$/); return m ? m[1] : s;
};
OF.iso = function (v) { return v ? v.toISOString() : null; };
OF.has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
OF.clone = function (v) { return JSON.parse(JSON.stringify(v)); };
OF.date = function (v) {
    if (v === null) return null;
    var d = new Date(v);
    if (!Number.isFinite(d.getTime())) OF.error("INVALID_INPUT", "Invalid date");
    return d;
};
OF.array = function (domain) {
    if (domain === "tasks") return flattenedTasks.filter(function (x) { return !x.project; });
    if (domain === "projects") return flattenedProjects.slice();
    if (domain === "folders") return flattenedFolders.slice();
    if (domain === "tags") return flattenedTags.slice();
    OF.error("UNSUPPORTED_CAPABILITY", "Unknown object domain");
};
OF.get = function (domain, id) {
    var classes = {tasks: Task, projects: Project, folders: Folder, tags: Tag};
    var value = classes[domain].byIdentifier(id);
    if (!value) OF.error("NOT_FOUND", domain + " ID not found", {id: id});
    return value;
};
OF.task = function (id) { return OF.get("tasks", id); };
OF.path = function (o) {
    var chain = [], seen = {};
    for (var x = o; x; x = x.parent || x.parentFolder) {
        var id = OF.id(x); if (seen[id]) break; seen[id] = true; chain.unshift(x.name);
    }
    return chain.join(" / ");
};
OF.sectionOrder = function (domain, o) {
    var parent = domain === "projects" ? o.parentFolder : o.parent;
    var key = (domain === "tags" ? "tag:" : "section:") + (OF.id(parent) || "root");
    OF.orderCache = OF.orderCache || {};
    if (!OF.orderCache[key]) {
        var siblings = parent ? parent.children : domain === "tags" ? (typeof tags === "undefined" ? [] : tags) : (typeof library === "undefined" ? [] : library);
        OF.orderCache[key] = siblings.map(OF.id);
    }
    var index = OF.orderCache[key].indexOf(OF.id(o));
    return index < 0 ? null : index;
};
OF.tag = function (o) {
    return {id: OF.id(o), name: o.name, path: OF.path(o), parentId: OF.id(o.parent),
        libraryOrder: OF.sectionOrder("tags", o), status: OF.enum(o.status), active: o.active, effectiveActive: o.effectiveActive,
        allowsNextAction: o.allowsNextAction, childrenAreMutuallyExclusive: o.childrenAreMutuallyExclusive,
        childIds: o.children.map(OF.id)};
};
OF.repetition = function (o) {
    var r = o.repetitionRule; if (!r) return null;
    return {ruleString: r.ruleString, method: OF.enum(r.method), scheduleType: OF.enum(r.scheduleType),
        anchorDateKey: OF.enum(r.anchorDateKey), catchUpAutomatically: r.catchUpAutomatically};
};
OF.available = function (t) {
    return ["Available", "Next", "DueSoon", "Overdue"].indexOf(OF.enum(t.taskStatus)) >= 0;
};
OF.firstAvailable = function (t) {
    if (!OF.available(t)) return false;
    if (t.tags.some(function (g) { return !g.allowsNextAction; })) return false;
    var parent = t.parent;
    if (!parent || (parent.project && parent.project.containsSingletonActions)) return true;
    var first = parent.tasks.find(OF.available);
    return !!first && OF.id(first) === OF.id(t);
};
OF.taskData = function (t, kind) {
    return {id: OF.id(t), kind: kind || (t.project ? "project" : "task"), name: t.name,
        note: t.note, parentId: OF.id(t.parent), projectId: OF.id(t.containingProject),
        inInbox: t.inInbox, taskStatus: OF.enum(t.taskStatus), available: OF.available(t),
        active: t.active, effectiveActive: t.effectiveActive, completed: t.completed,
        completionDate: OF.iso(t.completionDate), dropDate: OF.iso(t.dropDate),
        effectiveCompletionDate: OF.iso(t.effectiveCompletionDate || t.effectiveCompletedDate),
        effectiveDropDate: OF.iso(t.effectiveDropDate),
        deferDate: OF.iso(t.deferDate), effectiveDeferDate: OF.iso(t.effectiveDeferDate),
        plannedDate: OF.iso(t.plannedDate), effectivePlannedDate: OF.iso(t.effectivePlannedDate),
        dueDate: OF.iso(t.dueDate), effectiveDueDate: OF.iso(t.effectiveDueDate),
        shouldUseFloatingTimeZone: t.shouldUseFloatingTimeZone,
        flagged: t.flagged, effectiveFlagged: t.effectiveFlagged,
        estimatedMinutes: t.estimatedMinutes, sequential: t.sequential,
        completedByChildren: t.completedByChildren, childIds: t.tasks.map(OF.id),
        tagIds: t.tags.map(OF.id), tags: t.tags.map(OF.tag), repetitionRule: OF.repetition(t),
        added: OF.iso(t.added), modified: OF.iso(t.modified)};
};
OF.data = function (domain, o) {
    if (domain === "tasks") return OF.taskData(o);
    if (domain === "tags") return OF.tag(o);
    if (domain === "folders") return {id: OF.id(o), kind: "folder", name: o.name,
        parentId: OF.id(o.parent), path: OF.path(o), libraryOrder: OF.sectionOrder("folders", o), status: OF.enum(o.status),
        active: o.active, effectiveActive: o.effectiveActive, childIds: o.children.map(OF.id)};
    var d = OF.taskData(o.task, "project");
    d.folderId = OF.id(o.parentFolder); d.libraryOrder = OF.sectionOrder("projects", o); d.status = OF.enum(o.status);
    d.containsSingletonActions = o.containsSingletonActions;
    d.nextTaskId = OF.id(o.nextTask); d.lastReviewDate = OF.iso(o.lastReviewDate);
    d.nextReviewDate = OF.iso(o.nextReviewDate);
    d.reviewInterval = o.reviewInterval ? {steps: o.reviewInterval.steps, unit: o.reviewInterval.unit} : null;
    return d;
};
OF.select = function (d, fields) {
    if (!fields) return d;
    var out = {};
    ["id"].concat(fields).forEach(function (k) {
        if (!OF.has(d, k)) OF.error("INVALID_INPUT", "Unknown output field: " + k);
        out[k] = d[k];
    });
    return out;
};
OF.ancestorIds = function (o) {
    var ids = [], seen = {};
    for (var x = o; x; x = x.parent || x.parentFolder) {
        var id = OF.id(x); if (seen[id]) break; seen[id] = true; ids.push(id);
    }
    return ids;
};
OF.matches = function (domain, o, f) {
    f = f || {}; var t = domain === "projects" ? o.task : domain === "tasks" ? o : null;
    var contains = function (hay, needle) { return String(hay || "").toLowerCase().indexOf(needle.toLowerCase()) >= 0; };
    if (OF.has(f, "name") && !(f.exactName ? o.name === f.name : contains(o.name, f.name))) return false;
    if (OF.has(f, "text") && !contains(o.name, f.text) && !(t && contains(t.note, f.text))) return false;
    if (f.status && f.status.indexOf(OF.enum(domain === "tasks" ? t.taskStatus : o.status)) < 0) return false;
    if (OF.has(f, "parentId") && OF.id(domain === "projects" ? o.parentFolder : o.parent) !== f.parentId) return false;
    if (f.folderId) {
        var p = domain === "tasks" ? t.containingProject : domain === "projects" ? o : null;
        var folder = p ? p.parentFolder : domain === "folders" ? o : null;
        if (OF.ancestorIds(folder).indexOf(f.folderId) < 0) return false;
    }
    var taskKeys = ["projectId", "tagIds", "available", "completed", "dropped", "inInbox", "flagged",
        "hasChildren", "hasEstimate", "estimateMax", "dueBefore", "dueAfter", "deferBefore", "deferAfter",
        "plannedBefore", "plannedAfter", "completedBefore", "completedAfter", "modifiedBefore", "modifiedAfter"];
    if (!t && taskKeys.some(function (k) { return OF.has(f, k); }))
        OF.error("INVALID_INPUT", "Task-specific filter used for " + domain);
    if (!t) return true;
    if (OF.has(f, "projectId") && OF.id(t.containingProject) !== f.projectId) return false;
    var bools = {available: OF.available(t), completed: !!(t.completed || t.effectiveCompletionDate || t.effectiveCompletedDate),
        dropped: !!t.effectiveDropDate, inInbox: !!t.inInbox, flagged: !!t.effectiveFlagged,
        hasChildren: !!t.hasChildren, hasEstimate: t.estimatedMinutes !== null};
    if (Object.keys(bools).some(function (k) { return OF.has(f, k) && f[k] !== bools[k]; })) return false;
    if (OF.has(f, "estimateMax") && (t.estimatedMinutes === null || t.estimatedMinutes > f.estimateMax)) return false;
    if (f.tagIds) {
        var assigned = [];
        t.tags.forEach(function (g) { assigned = assigned.concat(OF.ancestorIds(g)); });
        var hits = f.tagIds.map(function (id) { return assigned.indexOf(id) >= 0; });
        if (f.tagsMatch === "any" ? !hits.some(Boolean) : !hits.every(Boolean)) return false;
    }
    var dates = {due: t.effectiveDueDate, defer: t.effectiveDeferDate, planned: t.effectivePlannedDate,
        completed: t.effectiveCompletionDate || t.effectiveCompletedDate, modified: t.modified};
    for (var key of Object.keys(dates)) {
        for (var side of ["Before", "After"]) {
            var name = key + side;
            if (!OF.has(f, name)) continue;
            if (f[name] === null) OF.error("INVALID_INPUT", name + " cannot be null in a filter");
            if (!dates[key] || (side === "Before" ? dates[key] >= OF.date(f[name]) : dates[key] < OF.date(f[name]))) return false;
        }
    }
    return true;
};
OF.page = function (domain, objects, a) {
    var sort = a.sortBy || "id";
    // Resolve native keys once; comparator callbacks must not repeatedly cross the bridge.
    var rows = objects.map(function (o) {
        var id = OF.id(o), v = sort === "id" ? id : (domain === "projects" ? o.task : o)[sort];
        return {object: o, id: id, key: v && typeof v.getTime === "function" ? v.getTime() : v};
    });
    rows.sort(function (x, y) {
        var left = x.key, right = y.key, n = left === right ? 0 : left === null || left === undefined ? 1
            : right === null || right === undefined ? -1 : left < right ? -1 : 1;
        return (a.descending ? -n : n) || x.id.localeCompare(y.id);
    });
    var offset = a.offset || 0, limit = a.limit || 50;
    return {items: rows.slice(offset, offset + limit).map(function (row) { return OF.select(OF.data(domain, row.object), a.fields); }),
        total: rows.length, offset: offset, limit: limit,
        nextOffset: offset + limit < rows.length ? offset + limit : null, live: true};
};
OF.checkModified = function (o, a) {
    var t = o.task || o;
    if (OF.has(a, "ifModified") && OF.iso(t.modified) !== a.ifModified)
        OF.error("CONFLICT", "Object changed since the supplied modified date", {id: OF.id(o), modified: OF.iso(t.modified)});
};
OF.taskLocation = function (a, source) {
    if (OF.has(a, "parentId") && OF.has(a, "projectId"))
        OF.error("INVALID_INPUT", "Use parentId or projectId, not both");
    var parent = a.parentId ? OF.task(a.parentId) : a.projectId ? OF.get("projects", a.projectId).task : null;
    if (source && parent && OF.ancestorIds(parent).indexOf(OF.id(source)) >= 0)
        OF.error("CYCLE", "Cannot move a task into itself or its descendant");
    var position = a.position || "ending";
    if (position === "before" || position === "after") {
        if (!a.relativeId) OF.error("INVALID_INPUT", "relativeId required");
        var relative = OF.task(a.relativeId);
        if (source && OF.id(relative) === OF.id(source)) OF.error("CYCLE", "Cannot position relative to itself");
        if (parent && OF.id(relative.parent) !== OF.id(parent))
            OF.error("INVALID_INPUT", "Relative task is outside the destination");
        if (source && OF.ancestorIds(relative).indexOf(OF.id(source)) >= 0)
            OF.error("CYCLE", "Relative destination is inside the source");
        return relative[position];
    }
    if (!parent && !OF.has(a, "parentId") && !OF.has(a, "projectId") && source)
        parent = source.parent;
    return (parent || inbox)[position];
};
OF.makeRule = function (r) {
    if (!r) return null;
    return new Task.RepetitionRule(r.ruleString,
        r.scheduleType || r.anchorDateKey ? null : r.method ? Task.RepetitionMethod[r.method] : null,
        r.scheduleType ? Task.RepetitionScheduleType[r.scheduleType] : null,
        r.anchorDateKey ? Task.AnchorDateKey[r.anchorDateKey] : null,
        !!r.catchUpAutomatically);
};
OF.applyTags = function (t, ids, mode, preflight) {
    var targets = ids.map(function (id) { return OF.get("tags", id); });
    var groups = {};
    targets.forEach(function (g) {
        if (g.parent && g.parent.childrenAreMutuallyExclusive) {
            var parentId = OF.id(g.parent);
            if (groups[parentId] && groups[parentId] !== OF.id(g))
                OF.error("INVALID_INPUT", "Two requested tags belong to one exclusive group");
            groups[parentId] = OF.id(g);
        }
    });
    var result = mode === "replace" ? [] : t.tags.slice();
    if (mode === "remove") {
        result = result.filter(function (g) { return ids.indexOf(OF.id(g)) < 0; });
    } else {
        targets.forEach(function (g) {
            if (g.parent && g.parent.childrenAreMutuallyExclusive)
                result = result.filter(function (old) { return OF.id(old.parent) !== OF.id(g.parent); });
            if (!result.some(function (old) { return OF.id(old) === OF.id(g); })) result.push(g);
        });
    }
    if (!preflight) { t.clearTags(); t.addTags(result); }
    return result.map(OF.id);
};
OF.validatePatch = function (domain, patch) {
    Object.keys(patch).forEach(function (key) {
        if (key === "repetitionRule") OF.makeRule(patch[key]);
        if (key.endsWith("Date")) OF.date(patch[key]);
    });
    if (patch.tagIds) patch.tagIds.forEach(function (id) { OF.get("tags", id); });
    if (domain === "projects" && patch.containsSingletonActions === true && patch.sequential === true)
        OF.error("INVALID_INPUT", "A single-action list cannot be sequential");
};
OF.applyPatch = function (domain, o, patch) {
    var t = domain === "projects" ? o.task : o;
    // OF refuses timezone edits before an own due/defer date exists.
    var keys = Object.keys(patch).sort(function (x, y) {
        var rank = function (k) { return k === "shouldUseFloatingTimeZone" ? 1 : k === "status" ? 2 : 0; };
        return rank(x) - rank(y);
    });
    keys.forEach(function (key) {
        var v = patch[key], target = (domain === "projects" &&
            ["status", "containsSingletonActions", "reviewInterval", "nextReviewDate", "lastReviewDate"].indexOf(key) >= 0) ? o : t;
        if (key === "tagIds") { OF.applyTags(t, v, "replace", false); return; }
        if (key === "repetitionRule") { t.repetitionRule = OF.makeRule(v); return; }
        if (key.endsWith("Date")) v = OF.date(v);
        if (key === "note" && v === null) v = "";
        if (key === "status") v = ({projects: Project.Status, folders: Folder.Status, tags: Tag.Status})[domain][v];
        if (key === "reviewInterval") { var interval = o.reviewInterval; interval.steps = v.steps; interval.unit = v.unit; v = interval; }
        target[key] = v;
    });
};
OF.verifyPatch = function (domain, o, patch) {
    var actual = OF.data(domain, o), mismatches = [];
    Object.keys(patch).forEach(function (key) {
        var expected = patch[key], current = actual[key];
        if (key === "note" && expected === null) expected = "";
        if (key.endsWith("Date")) expected = expected === null ? null : OF.iso(OF.date(expected));
        if (key === "repetitionRule") {
            if (expected === null ? current !== null : !current ||
                expected.ruleString.replace(/^RRULE:/i, "").split(";").sort().join(";") !==
                current.ruleString.replace(/^RRULE:/i, "").split(";").sort().join(";")) mismatches.push(key);
            ["method", "scheduleType", "anchorDateKey", "catchUpAutomatically"].forEach(function (k) {
                if (expected && OF.has(expected, k) && current && current[k] !== expected[k]) mismatches.push(key + "." + k);
            });
            return;
        }
        if (JSON.stringify(expected) !== JSON.stringify(current)) mismatches.push(key);
    });
    if (mismatches.length) OF.error("VERIFICATION_FAILED", "Write read-back differs", {id: OF.id(o), fields: mismatches, actual: actual});
    return actual;
};
