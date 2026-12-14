/** @odoo-module **/
import { Component, onWillStart, useState } from "@odoo/owl";
import { _t } from "../compat/compat";
import { useBus, useService } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { FormController } from "@web/views/form/form_controller";

const MODEL = "om.workflow.approval";
// the models a workflow asks approvals about, read once per page
let approvalModels = null;

/**
 * At the top of the form of a record that waits for an approval: who it
 * waits for, what it blocks, and for the approver the buttons to answer.
 */
export class WorkflowApprovalBanner extends Component {
    static template = "om_automation_studio.ApprovalBanner";
    static props = { record: Object };

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.notification = useService("notification");
        this.state = useState({ approvals: [], busy: false });
        // Odoo 16: the form model tells each change. Load again when another
        // record shows, and after each save: the save may ask the approval.
        let shown = null;
        let wasDirty = false;
        const observe = () => {
            const { resModel, resId, isDirty } = this.props.record;
            const key = `${resModel},${resId}`;
            if (!isDirty && (key !== shown || wasDirty)) {
                shown = key;
                this.load(resModel, resId);
            }
            wasDirty = isDirty;
        };
        onWillStart(() => {
            const { resModel, resId } = this.props.record;
            shown = `${resModel},${resId}`;
            return this.load(resModel, resId);
        });
        useBus(this.props.record.model, "update", observe);
    }

    async load(resModel, resId) {
        if (!resId) {
            this.state.approvals = [];
            return;
        }
        approvalModels ||= this.orm.call(MODEL, "get_approval_models", []);
        const models = await approvalModels;
        this.state.approvals = models.includes(resModel)
            ? await this.orm.call(MODEL, "get_pending", [resModel, resId])
            : [];
    }

    async decide(approval, method) {
        if (this.state.busy) {
            return;
        }
        this.state.busy = true;
        const record = this.props.record;
        try {
            if (!(await record.save())) {
                return;
            }
            await this.orm.call(MODEL, method, [[approval.id]]);
            this.notification.add(method === "action_approve" ? _t("Approved.") : _t("Rejected."), {
                type: method === "action_approve" ? "success" : "warning",
            });
            await record.load();
            this.env.bus.trigger("MAIL:RELOAD-THREAD", { model: record.resModel, id: record.resId });
            await this.load(record.resModel, record.resId);
        } finally {
            this.state.busy = false;
        }
    }

    open(approval) {
        this.action.doAction({
            type: "ir.actions.act_window",
            res_model: MODEL,
            res_id: approval.id,
            views: [[false, "form"]],
        });
    }
}

patch(FormController, "om_automation_studio.ApprovalBanner", {
    components: { ...FormController.components, WorkflowApprovalBanner },
});
