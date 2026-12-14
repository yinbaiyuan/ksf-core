OF.operation = function (op, a) {
    if (op.startsWith("organization.")) return OF.organization(op, a);
    if (op.startsWith("perspectives.")) return OF.perspectives(op, a);
    return OF.objects(op, a);
};
OF.handle = function (request) {
    var op = request.op, a = request.args || {}, catalog = request._catalog;
    var write = catalog[op] && catalog[op].mutates, started = false;
    var envelope = {ok: true, op: op, data: null, errors: [], meta: {
        dryRun: !!request.dryRun, mutates: !!write, nativeBuild: String(app.version)}};
    try {
        if (!catalog[op] || !catalog[op].supported) OF.error("UNSUPPORTED_CAPABILITY", op);
        if (op === "doctor") {
            envelope.data = {running: true, windows: document.windows.length,
                nativeFeatures: {plannedDates: typeof Task.AnchorDateKey !== "undefined",
                    perspectiveRules: !!(Perspective.Custom && Perspective.Custom.all),
                    duplicateTasks: typeof duplicateTasks === "function",
                    convertTasksToProjects: typeof convertTasksToProjects === "function"},
                readOnlyProbe: true};
            return envelope;
        }
        if (op === "batch") {
            var previews = a.items.map(function (item) { return OF.preflight(item.op, item.args); });
            var targetIds = a.items.map(function (item) { return item.args.id; }).filter(Boolean);
            a.items.forEach(function (item) {
                ["parentId", "projectId", "folderId", "relativeId"].forEach(function (key) {
                    if (item.args[key] && targetIds.indexOf(item.args[key]) >= 0)
                        OF.error("INVALID_INPUT", "Batch operations must not depend on another target in the batch");
                });
                var id = item.args.id;
                if (id) {
                    var found = Task.byIdentifier(id) || Folder.byIdentifier(id) || Tag.byIdentifier(id);
                    var ancestors = OF.ancestorIds(found).filter(function (x) { return x !== id; });
                    if (found && found.containingProject)
                        ancestors = ancestors.concat(OF.ancestorIds(found.containingProject.parentFolder));
                    if (ancestors.some(function (x) { return targetIds.indexOf(x) >= 0; }))
                        OF.error("INVALID_INPUT", "Ancestor and descendant writes cannot share one independent batch");
                }
            });
            if (request.dryRun) { envelope.data = {preflight: previews, applied: false}; return envelope; }
            var outcomes = [];
            for (var i = 0; i < a.items.length; i++) {
                var item = a.items[i];
                try {
                    // Preflight again in case an earlier independent operation or the UI changed data.
                    OF.preflight(item.op, item.args); started = true;
                    outcomes.push({index: i, op: item.op, state: "applied", data: OF.operation(item.op, item.args)});
                } catch (e) {
                    outcomes.push({index: i, op: item.op, state: started ? "failed-may-have-applied" : "failed",
                        error: {code: e.code || "WRITE_FAILED", message: e.message, details: e.details || null}});
                    for (var j = i + 1; j < a.items.length; j++)
                        outcomes.push({index: j, op: a.items[j].op, state: "not-executed"});
                    envelope.ok = false; envelope.errors = [{code: "BATCH_STOPPED", message: "Stopped at first failure; inspect per-item outcomes"}];
                    break;
                }
                started = false;
            }
            envelope.data = {items: outcomes, atomic: false}; return envelope;
        }
        if (write) {
            var preview = OF.preflight(op, a);
            if (request.dryRun) { envelope.data = {preflight: preview, applied: false}; return envelope; }
        }
        started = !!write;
        envelope.data = OF.operation(op, a);
        return envelope;
    } catch (e) {
        envelope.ok = false;
        envelope.errors = [{code: e.code || (write ? "WRITE_FAILED" : "NATIVE_ERROR"),
            message: e.message || String(e), details: Object.assign({}, e.details || {}, {mayHaveApplied: started})}];
        return envelope;
    }
};
