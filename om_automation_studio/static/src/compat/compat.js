/** @odoo-module **/
/**
 * Odoo 16 stand-ins for the web components the module was written with
 * (Odoo 17+): the record selectors and the domain selector, with the same
 * props, so that the templates of the designer stay as they are.
 */
import { Component, onWillStart, onWillUpdateProps, useState } from "@odoo/owl";
import { AutoComplete } from "@web/core/autocomplete/autocomplete";
import { DomainSelector } from "@web/core/domain_selector/domain_selector";
import { _t as translate } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";
import { sprintf } from "@web/core/utils/strings";

const SEARCH_LIMIT = 8;

/** ``_t(term, ...values)`` of Odoo 17+: translated, then formatted. */
export function _t(term, ...values) {
    const translated = translate(term);
    return values.length ? sprintf(translated, ...values) : translated;
}

/** The names of ``ids`` of ``resModel``, by id. */
async function nameGet(orm, resModel, ids) {
    if (!resModel || !ids.length) {
        return {};
    }
    const pairs = await orm.call(resModel, "name_get", [ids]);
    return Object.fromEntries(pairs);
}

function searchSource(component, exclude = () => []) {
    return {
        placeholder: _t("Loading..."),
        options: async (request) => {
            const { resModel, domain } = component.props;
            const excluded = exclude();
            const pairs = await component.orm.call(resModel, "name_search", [], {
                name: request,
                args: [...(domain || []), ...(excluded.length ? [["id", "not in", excluded]] : [])],
                limit: SEARCH_LIMIT,
            });
            if (!pairs.length) {
                return [{ label: _t("No records"), classList: "o_m2o_no_result", unselectable: true }];
            }
            return pairs.map(([id, name]) => ({ value: id, label: name }));
        },
    };
}

export class RecordSelector extends Component {
    static template = "om_automation_studio.RecordSelector";
    static components = { AutoComplete };
    static props = {
        resModel: String,
        resId: [Number, { value: false }],
        update: Function,
        domain: { type: Array, optional: true },
        placeholder: { type: String, optional: true },
        context: { type: Object, optional: true },
        fieldString: { type: String, optional: true },
    };

    setup() {
        this.orm = useService("orm");
        this.state = useState({ name: "" });
        this.sources = [searchSource(this)];
        onWillStart(() => this.loadName(this.props));
        onWillUpdateProps((next) => {
            if (next.resId !== this.props.resId || next.resModel !== this.props.resModel) {
                return this.loadName(next);
            }
        });
    }

    async loadName({ resModel, resId }) {
        const names = resId ? await nameGet(this.orm, resModel, [resId]) : {};
        this.state.name = names[resId] || "";
    }

    onSelect(option) {
        if (option.unselectable) {
            return;
        }
        this.state.name = option.label;
        this.props.update(option.value);
    }

    onChange({ inputValue }) {
        if (!inputValue && this.props.resId) {
            this.state.name = "";
            this.props.update(false);
        }
    }
}

export class MultiRecordSelector extends Component {
    static template = "om_automation_studio.MultiRecordSelector";
    static components = { AutoComplete };
    static props = {
        resModel: String,
        resIds: Array,
        update: Function,
        domain: { type: Array, optional: true },
        placeholder: { type: String, optional: true },
        context: { type: Object, optional: true },
        fieldString: { type: String, optional: true },
    };

    setup() {
        this.orm = useService("orm");
        this.state = useState({ names: {} });
        this.sources = [searchSource(this, () => this.props.resIds)];
        onWillStart(() => this.loadNames(this.props));
        onWillUpdateProps((next) => this.loadNames(next));
    }

    async loadNames({ resModel, resIds }) {
        const missing = resIds.filter((id) => !(id in this.state.names));
        if (missing.length) {
            Object.assign(this.state.names, await nameGet(this.orm, resModel, missing));
        }
    }

    get tags() {
        return this.props.resIds.map((id) => ({ id, name: this.state.names[id] || `#${id}` }));
    }

    onSelect(option) {
        if (option.unselectable) {
            return;
        }
        this.state.names[option.value] = option.label;
        this.props.update([...this.props.resIds, option.value]);
    }

    remove(id) {
        this.props.update(this.props.resIds.filter((resId) => resId !== id));
    }
}

/** The Odoo 17+ props (``domain``) on the Odoo 16 domain selector (``value``). */
export class CompatDomainSelector extends Component {
    static template = "om_automation_studio.DomainSelector";
    static components = { DomainSelector };
    static props = {
        resModel: String,
        domain: String,
        update: { type: Function, optional: true },
        readonly: { type: Boolean, optional: true },
        isDebugMode: { type: Boolean, optional: true },
        className: { type: String, optional: true },
    };
    static defaultProps = { readonly: true, update: () => {}, isDebugMode: false };
}
