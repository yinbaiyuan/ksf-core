OF.fingerprint = function (text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(16) + "-" + text.length;
};
OF.attachments = function (t) {
    return t.attachments.map(function (f, index) {
        var name = f.preferredFilename || f.filename || "attachment";
        var length = f.contents ? f.contents.length : 0;
        var content = f.contents && length <= 10 * 1024 * 1024 ? f.contents.toBase64() : "";
        return {index: index, name: name, type: OF.enum(f.type),
            byteLength: length, readable: !!f.contents && length <= 10 * 1024 * 1024,
            fingerprint: OF.fingerprint(name + "\n" + OF.enum(f.type) + "\n" + length + "\n" + content)};
    });
};
OF.notifications = function (t) {
    return t.notifications.map(function (n, index) {
        var d = {index: index, kind: OF.enum(n.kind), initialFireDate: OF.iso(n.initialFireDate),
            nextFireDate: OF.iso(n.nextFireDate), repeatIntervalSeconds: n.repeatInterval,
            isSnoozed: n.isSnoozed};
        if (n.kind === Task.Notification.Kind.Absolute) d.absoluteFireDate = OF.iso(n.absoluteFireDate);
        else {
            d.nativeRelativeFireOffset = n.relativeFireOffset;
            d.offsetSeconds = t.effectiveDueDate && n.initialFireDate ?
                (n.initialFireDate.getTime() - t.effectiveDueDate.getTime()) / 1000 : null;
        }
        d.fingerprint = OF.fingerprint(JSON.stringify(d));
        return d;
    });
};
OF.indexed = function (items, a) {
    var item = items[a.index];
    if (!item) OF.error("NOT_FOUND", "Indexed item not found", {id: a.id, index: a.index});
    if (item.fingerprint !== a.fingerprint) OF.error("CONFLICT", "List changed; read fresh metadata first");
    return item;
};
OF.sectionLocation = function (domain, a, source) {
    var position = a.position || "ending", parent = null;
    if (a.parentId) parent = OF.get(domain === "tags" ? "tags" : "folders", a.parentId);
    if (source && parent && OF.ancestorIds(parent).indexOf(OF.id(source)) >= 0)
        OF.error("CYCLE", "Cannot move into itself or its descendant");
    if (["before", "after"].indexOf(position) >= 0) {
        if (!a.relativeId) OF.error("INVALID_INPUT", "relativeId required");
        var relative = OF.get(domain, a.relativeId);
        if (source && OF.id(relative) === OF.id(source)) OF.error("CYCLE", "Cannot position relative to itself");
        var rp = domain === "projects" ? relative.parentFolder : relative.parent;
        if (OF.has(a, "parentId") && OF.id(rp) !== a.parentId)
            OF.error("INVALID_INPUT", "Relative item outside destination");
        if (source && OF.ancestorIds(rp).indexOf(OF.id(source)) >= 0)
            OF.error("CYCLE", "Relative destination inside source");
        return relative[position];
    }
    return parent ? parent[position] : (domain === "tags" ? tags : library)[position];
};
OF.preflight = function (op, a) {
    if (op === "organization.apply") return OF.organizationPreflight(a);
    var parts = op.split("."), domain = parts[0], action = parts[1], o = null;
    if (["tasks", "projects", "folders", "tags"].indexOf(domain) >= 0) {
        if (a.id) { o = OF.get(domain, a.id); OF.checkModified(o, a); }
        if (a.patch) {
            OF.validatePatch(domain, a.patch);
            if (a.patch.tagIds) OF.applyTags((o && (o.task || o)) || {tags: []}, a.patch.tagIds, "replace", true);
        }
        var candidate = action === "create" ? a : a.patch;
        if (candidate && OF.has(candidate, "shouldUseFloatingTimeZone")) {
            var task = o && (o.task || o);
            var due = OF.has(candidate, "dueDate") ? candidate.dueDate : task && task.dueDate;
            var defer = OF.has(candidate, "deferDate") ? candidate.deferDate : task && task.deferDate;
            var planned = OF.has(candidate, "plannedDate") ? candidate.plannedDate : task && task.plannedDate;
            if (!due && !defer && !planned) OF.error("INVALID_INPUT", "Floating timezone requires an own business date");
        }
        if (action === "create") {
            OF.validatePatch(domain, a);
            if (a.tagIds) OF.applyTags({tags: []}, a.tagIds, "replace", true);
        }
        if (domain === "tasks" && ["create", "move", "reorder", "duplicate"].indexOf(action) >= 0) OF.taskLocation(a, o);
        if (["projects", "folders", "tags"].indexOf(domain) >= 0 && action === "move") OF.sectionLocation(domain, a, o);
        if (action === "create") {
            if (domain === "projects" && a.folderId) OF.get("folders", a.folderId);
            if (["folders", "tags"].indexOf(domain) >= 0 && a.parentId) OF.get(domain, a.parentId);
        }
        if (action === "delete") {
            var children = domain === "projects" ? o.task.tasks : o.children || o.tasks || [];
            if (children.length && !a.allowChildren)
                OF.error("HAS_CHILDREN", "Read descendants and set allowChildren explicitly", {id: a.id, childIds: children.map(OF.id)});
        }
        if (parts[1] === "tags") OF.applyTags(o, a.tagIds, parts[2], true);
        if (action === "toProject" && a.folderId) OF.get("folders", a.folderId);
        if (action === "toProject" && o.project) OF.error("INVALID_STATE", "Task is already a project root");
        if (action === "reopen" && !(o.task || o).completed && !(o.task || o).effectiveDropDate &&
            !(domain === "projects" && OF.enum(o.status) === "OnHold"))
            OF.error("INVALID_STATE", "Item is neither completed, dropped, nor on hold");
        if (action === "complete" && ((o.task || o).completed || (o.task || o).effectiveDropDate))
            OF.error("INVALID_STATE", "Item is already completed or dropped");
        if (action === "drop" && ((o.task || o).completed || (o.task || o).effectiveDropDate))
            OF.error("INVALID_STATE", "Item is already completed or dropped");
    } else if (domain === "perspectives") {
        OF.perspective(a.id);
        if (action === "update") OF.validatePerspectivePatch(OF.perspective(a.id), a.patch, a.allowRuleRemoval);
    } else if (a.id) {
        var t = OF.task(a.id); OF.checkModified(t, a);
        if (domain === "repetition" && op === "repetition.set") OF.makeRule(a.rule);
        if (op === "notifications.add") {
            if ((OF.has(a, "at") && a.at !== null) === OF.has(a, "offsetSeconds"))
                OF.error("INVALID_INPUT", "Supply exactly one of at or offsetSeconds");
            if (OF.has(a, "offsetSeconds") && !t.effectiveDueDate)
                OF.error("INVALID_STATE", "Due-relative reminder requires an effective due date");
        }
        if (op === "notifications.remove") OF.indexed(OF.notifications(t), a);
        if (op === "attachments.remove") OF.indexed(OF.attachments(t), a);
        if (op === "attachments.add" && (!OF.has(a, "_base64") || !a.name))
            OF.error("INVALID_INPUT", "Attachment bytes/name missing");
        if (domain === "links" && (op === "links.add" || op === "links.remove")) {
            if (!a.url.startsWith("file://") || !URL.fromString(a.url))
                OF.error("INVALID_INPUT", "Linked files require an explicit file:// URL");
        }
        if (domain === "reviews") OF.get("projects", a.id);
    }
    return {id: a.id || null, operation: op, patch: a.patch || null};
};
OF.objects = function (op, a) {
    var parts = op.split("."), domain = parts[0], action = parts[1], o, t, result;
    if (["tasks", "projects", "folders", "tags"].indexOf(domain) >= 0) {
        if (["list", "search", "count"].indexOf(action) >= 0) {
            var filter = OF.clone(a.filter || {});
            if (action === "search") filter.text = a.query;
            var objects = OF.array(domain).filter(function (x) { return OF.matches(domain, x, filter); });
            if (action === "count") {
                var statuses = {};
                objects.forEach(function (x) {
                    var status = OF.enum(domain === "tasks" ? x.taskStatus : x.status);
                    statuses[status] = (statuses[status] || 0) + 1;
                });
                return {total: objects.length, statuses: statuses};
            }
            return OF.page(domain, objects, a);
        }
        if (action === "get") return OF.select(OF.data(domain, OF.get(domain, a.id)), a.fields);
        if (action === "create") {
            if (domain === "tasks") o = new Task(a.name, OF.taskLocation(a, null));
            if (domain === "projects") o = new Project(a.name, a.folderId ? OF.get("folders", a.folderId).ending : null);
            if (domain === "folders") o = new Folder(a.name, a.parentId ? OF.get("folders", a.parentId).ending : null);
            if (domain === "tags") o = new Tag(a.name, a.parentId ? OF.get("tags", a.parentId).ending : null);
            var patch = OF.clone(a);
            ["parentId", "projectId", "folderId", "position", "relativeId"].forEach(function (k) { delete patch[k]; });
            try { OF.applyPatch(domain, o, patch); result = OF.verifyPatch(domain, o, patch); }
            catch (e) { e.details = Object.assign({}, e.details, {createdId: OF.id(o), mayHaveApplied: true}); throw e; }
            if (!OF.id(o)) OF.error("OUTCOME_UNKNOWN", "Creation returned no stable ID");
            return result;
        }
        o = OF.get(domain, a.id); t = o.task || o;
        if (action === "update") { OF.applyPatch(domain, o, a.patch); return OF.verifyPatch(domain, o, a.patch); }
        if (action === "delete") {
            var before = OF.data(domain, o); deleteObject(o);
            // byIdentifier can throw "scheduled for deletion" until this script commits.
            // The Python boundary verifies absence with a separate, fresh native read.
            return {deletedId: a.id, previous: before, verification: "pending-commit"};
        }
        if (action === "move" || action === "reorder") {
            var location = domain === "tasks" ? OF.taskLocation(a, o) : OF.sectionLocation(domain, a, o);
            if (domain === "tasks") moveTasks([o], location);
            else if (domain === "tags") moveTags([o], location);
            else moveSections([o], location);
            var moved = OF.data(domain, o);
            var expectedParent = OF.has(a, "parentId") ? a.parentId : a.projectId || undefined;
            if (expectedParent !== undefined && moved[domain === "projects" ? "folderId" : "parentId"] !== expectedParent)
                OF.error("VERIFICATION_FAILED", "Destination parent differs", {actual: moved});
            var siblings = domain === "tasks" ? (o.parent ? o.parent.tasks : inbox)
                : domain === "projects" ? (o.parentFolder ? o.parentFolder.children : library)
                : (o.parent ? o.parent.children : domain === "tags" ? tags : library);
            var ids = siblings.map(OF.id), index = ids.indexOf(a.id), pos = a.position || "ending";
            if ((pos === "before" && ids[index + 1] !== a.relativeId) ||
                (pos === "after" && ids[index - 1] !== a.relativeId) ||
                (pos === "beginning" && index !== 0) || (pos === "ending" && index !== ids.length - 1))
                OF.error("VERIFICATION_FAILED", "Sibling position differs", {id: a.id, siblingIds: ids});
            return moved;
        }
        if (action === "duplicate") {
            var copies = duplicateTasks([o], OF.taskLocation(a, o));
            var copy = copies && copies[0];
            if (!copy || OF.id(copy) === a.id) OF.error("OUTCOME_UNKNOWN", "Duplicate returned no new ID");
            if (a.name) copy.name = a.name;
            return OF.taskData(copy);
        }
        if (action === "complete") {
            var previous = OF.taskData(t), repeatRule = a.suppressRepeat ? t.repetitionRule : null, done;
            try {
                if (a.suppressRepeat) t.repetitionRule = null;
                done = o.markComplete(a.date ? OF.date(a.date) : null);
            } finally {
                if (a.suppressRepeat) {
                    var original = Task.byIdentifier(a.id);
                    if (original) original.repetitionRule = repeatRule;
                }
            }
            if (a.suppressRepeat && (!done || OF.id(done) !== a.id))
                OF.error("OUTCOME_UNKNOWN", "Restored repeating instance identity differs", {id: a.id});
            if (!done || !done.completed) OF.error("VERIFICATION_FAILED", "No completed instance returned", {id: a.id});
            var source = Task.byIdentifier(a.id);
            return {sourceId: a.id, completedInstance: OF.taskData(done),
                nextInstance: source && !source.completed && !source.effectiveDropDate ? OF.taskData(source) : null,
                previous: previous};
        }
        if (action === "reopen") {
            o.markIncomplete(); t.active = true;
            if (domain === "projects") o.status = Project.Status.Active;
            if (t.completed || t.effectiveDropDate) OF.error("VERIFICATION_FAILED", "Item still completed/dropped");
            return OF.data(domain, o);
        }
        if (action === "drop") {
            var projectRoot = !!t.project, parent = t.parent;
            var beforeItems = projectRoot ? flattenedProjects.map(function (p) { return p.task; }) : parent ? parent.tasks : inbox;
            var beforeIds = beforeItems.map(OF.id);
            t.drop(a.allOccurrences === true);
            var now = Task.byIdentifier(a.id);
            var siblings = projectRoot ? flattenedProjects.map(function (p) { return p.task; }) : parent ? parent.tasks : inbox;
            var newItems = siblings.filter(function (x) { return beforeIds.indexOf(OF.id(x)) < 0; });
            if (!(now && now.effectiveDropDate) && !newItems.some(function (x) { return !!x.effectiveDropDate; }))
                OF.error("VERIFICATION_FAILED", "No dropped instance was found", {sourceId: a.id});
            return {sourceId: a.id, source: now ? OF.taskData(now) : null,
                newInstances: newItems.map(function (x) { return OF.taskData(x); })};
        }
        if (action === "toProject") {
            var converted = convertTasksToProjects([o], a.folderId ? OF.get("folders", a.folderId).ending : library.ending);
            var project = converted && converted[0] || Project.byIdentifier(a.id);
            if (!project) OF.error("VERIFICATION_FAILED", "Task was not promoted", {id: a.id});
            return OF.data("projects", project);
        }
        if (action === "tags") {
            var expected = OF.applyTags(t, a.tagIds, parts[2], false);
            if (JSON.stringify(t.tags.map(OF.id)) !== JSON.stringify(expected))
                OF.error("VERIFICATION_FAILED", "Tag assignment differs", {id: a.id});
            return OF.taskData(t);
        }
    }
    if (a.id) t = OF.task(a.id);
    if (op === "notes.append") {
        var note = t.note; t.appendStringToNote(a.text);
        if (t.note !== note + a.text) OF.error("VERIFICATION_FAILED", "Note append differs", {id: a.id});
        return {id: a.id, note: t.note};
    }
    if (op === "repetition.get") return {id: a.id, repetitionRule: OF.repetition(t)};
    if (op === "repetition.set") {
        t.repetitionRule = OF.makeRule(a.rule);
        return OF.verifyPatch("tasks", t, {repetitionRule: a.rule});
    }
    if (op === "notifications.list") return {id: a.id, items: OF.notifications(t)};
    if (op === "notifications.add") {
        var count = t.notifications.length;
        var n = t.addNotification(OF.has(a, "offsetSeconds") ? a.offsetSeconds : OF.date(a.at));
        if (t.notifications.length !== count + 1 || !n) OF.error("VERIFICATION_FAILED", "Reminder not added");
        var list = OF.notifications(t);
        var desired = OF.has(a, "offsetSeconds") ? t.effectiveDueDate.getTime() + a.offsetSeconds * 1000 : OF.date(a.at).getTime();
        if (!list.some(function (x) { return x.initialFireDate && Math.abs(new Date(x.initialFireDate).getTime() - desired) < 1000; }))
            OF.error("VERIFICATION_FAILED", "Reminder fire time differs", {items: list});
        return {id: a.id, items: list};
    }
    if (op === "notifications.remove") {
        OF.indexed(OF.notifications(t), a); var count = t.notifications.length;
        t.removeNotification(t.notifications[a.index]);
        if (t.notifications.length !== count - 1) OF.error("VERIFICATION_FAILED", "Reminder not removed");
        return {id: a.id, items: OF.notifications(t)};
    }
    if (op === "attachments.list") return {id: a.id, items: OF.attachments(t)};
    if (op === "attachments.read") {
        var item = OF.indexed(OF.attachments(t), a), wrapper = t.attachments[a.index];
        if (!wrapper.contents) OF.error("UNSUPPORTED_CAPABILITY", "Directory/symlink attachment has no regular file bytes");
        if (item.byteLength > 10 * 1024 * 1024) OF.error("LIMIT_EXCEEDED", "Attachment exceeds 10 MiB");
        return {id: a.id, attachment: item, base64: wrapper.contents.toBase64()};
    }
    if (op === "attachments.add") {
        var count = t.attachments.length;
        t.addAttachment(FileWrapper.withContents(a.name, Data.fromBase64(a._base64)));
        if (t.attachments.length !== count + 1 ||
            t.attachments[count].contents.toBase64() !== a._base64) OF.error("VERIFICATION_FAILED", "Attachment bytes differ");
        return {id: a.id, items: OF.attachments(t)};
    }
    if (op === "attachments.remove") {
        OF.indexed(OF.attachments(t), a); var count = t.attachments.length;
        t.removeAttachmentAtIndex(a.index);
        if (t.attachments.length !== count - 1) OF.error("VERIFICATION_FAILED", "Attachment not removed");
        return {id: a.id, items: OF.attachments(t)};
    }
    if (op.startsWith("links.")) {
        var u = a.url ? URL.fromString(a.url) : null;
        if (op === "links.add") t.addLinkedFileURL(u);
        if (op === "links.remove") t.removeLinkedFileWithURL(u);
        var urls = t.linkedFileURLs.map(function (x) { return x.string; });
        if ((op === "links.add" && urls.indexOf(a.url) < 0) || (op === "links.remove" && urls.indexOf(a.url) >= 0))
            OF.error("VERIFICATION_FAILED", "Linked URL write differs", {items: urls});
        return {id: a.id, items: urls};
    }
    if (op === "reviews.list") {
        return OF.page("projects", flattenedProjects.filter(function (p) {
            return (p.status === Project.Status.Active || p.status === Project.Status.OnHold) &&
                p.nextReviewDate && p.nextReviewDate <= new Date() && OF.matches("projects", p, a.filter);
        }), a);
    }
    if (op === "reviews.mark" || op === "reviews.set") {
        o = OF.get("projects", a.id);
        var patch = op === "reviews.mark" ? {lastReviewDate: a.date || new Date().toISOString()} : OF.clone(a);
        delete patch.id; OF.applyPatch("projects", o, patch);
        return OF.verifyPatch("projects", o, patch);
    }
    if (op === "views.get") {
        if (a.source === "review") return OF.objects("reviews.list", a);
        var filter = OF.clone(a.filter || {});
        if (a.source === "inbox") filter.inInbox = true;
        if (a.source === "flagged") { filter.flagged = true; filter.completed = false; filter.dropped = false; }
        if (a.source === "available") filter.available = true;
        if (a.source === "completed") filter.completed = true;
        var rows = OF.array("tasks").filter(function (x) {
            if (!OF.matches("tasks", x, filter)) return false;
            if (a.source !== "forecast") return true;
            if (x.completed || x.effectiveDropDate) return false;
            var start = a.from ? OF.date(a.from) : new Date(new Date().setHours(0, 0, 0, 0));
            var end = a.to ? OF.date(a.to) : new Date(start.getTime() + 7 * 86400000);
            return [x.effectiveDueDate, x.effectivePlannedDate, x.effectiveDeferDate].some(function (date) { return date && date >= start && date < end; });
        });
        return OF.page("tasks", rows, a);
    }
    OF.error("UNSUPPORTED_CAPABILITY", "Operation not implemented: " + op);
};
