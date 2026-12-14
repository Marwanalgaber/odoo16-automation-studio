""" What Odoo 16 lacks of the APIs the module was written with (Odoo 19). """
import copy
import json
import sys

from odoo import api, fields
from odoo.osv import expression
from odoo.tools.translate import code_translations

MODULE = 'om_automation_studio'


# ----------------------------------------------------------------------
# env._(): translate a term of the code with the language of the environment
# ----------------------------------------------------------------------

def _env_translate(self, source, *args, **kwargs):
    module = MODULE
    frame = sys._getframe(1)
    name = frame.f_globals.get('__name__', '')
    if name.startswith('odoo.addons.'):
        module = name.split('.')[2]
    lang = self.lang or 'en_US'
    translation = source
    if lang != 'en_US':
        translation = code_translations.get_python_translations(module, lang).get(source, source)
    if args or kwargs:
        try:
            return translation % (args or kwargs)
        except (TypeError, ValueError, KeyError):
            return source % (args or kwargs)
    return translation


if not hasattr(api.Environment, '_'):
    api.Environment._ = _env_translate


# ----------------------------------------------------------------------
# a field holding JSON (lists and dicts), kept in a text column
# ----------------------------------------------------------------------

class Json(fields.Text):
    """ JSON kept as text. Reads give the Python value (a dict, a list),
    a copy each time so that changing it does not change the cache. """

    def convert_to_column(self, value, record, values=None, validate=True):
        if value is None or value is False:
            return None
        if isinstance(value, str):
            value = json.loads(value)
        return json.dumps(value)

    def convert_to_cache(self, value, record, validate=True):
        if value is None or value is False:
            return None
        if isinstance(value, str):
            try:
                return json.loads(value)
            except ValueError:
                return None
        return copy.deepcopy(value)

    @staticmethod
    def _value(value):
        # Odoo 16 may put the text of the column in the cache as it is
        if isinstance(value, str):
            try:
                return json.loads(value)
            except ValueError:
                return None
        return copy.deepcopy(value)

    def convert_to_record(self, value, record):
        return self._value(value) if value is not None else None

    def convert_to_read(self, value, record, use_name_get=True):
        return self._value(value) if value is not None else False

    def convert_to_write(self, value, record):
        return value

    def convert_to_export(self, value, record):
        return json.dumps(value) if value is not None else ''


# ----------------------------------------------------------------------
# helpers for the ORM calls that changed
# ----------------------------------------------------------------------

def check_access(records, operation):
    """ Odoo 17+ ``records.check_access(operation)``. """
    records.check_access_rights(operation)
    records.check_access_rule(operation)


def has_groups(env, groups):
    """ Odoo 17+ ``user.has_groups(groups)``: a comma-separated list of xml ids, ``!`` negates. """
    return env['res.users'].user_has_groups(groups)


def read_group(Model, domain, groupby, count_only=True):
    """ Odoo 17+ ``Model._read_group(domain, groupby, ['__count'])``: tuples
    of the groups (records for many2one) and their count. """
    result = []
    for group in Model.read_group(domain, groupby, groupby, lazy=False):
        key = []
        for name in groupby:
            value = group[name]
            field = Model._fields[name]
            if field.type == 'many2one':
                value = Model.env[field.comodel_name].browse(value[0] if value else ())
            key.append(value)
        result.append((*key, group['__count']) if count_only else tuple(key))
    return result


def domain_not(domain):
    """ Odoo 18+ ``list(~Domain(domain))``. """
    return expression.distribute_not(['!'] + expression.normalize_domain(domain))


def clear_caches(env):
    """ Odoo 17+ ``env.registry.clear_cache()``. """
    env.registry.clear_caches()


def has_access(records, operation):
    """ Odoo 18+ ``records.has_access(operation)``. """
    from odoo.exceptions import AccessError  # noqa: PLC0415
    try:
        check_access(records, operation)
    except AccessError:
        return False
    return True
