{# Existing .tpl filenames work with project files.associations. #}
#pragma once
#define BOARD_NAME "{{ name }}"
#define BOARD_WIDTH {{ width+1 }}
{% if (enabled) { %}
{% for (const port of params) { %}
#define PORT_{{ port.name.toUpperCase() }} {{ port.value }}
{% } %}
{% } %}
