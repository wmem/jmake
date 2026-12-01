/**
 * \file cm_list.c
 *
 * \brief List implement.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_list.h"
#include "cm_def.h"

void cm_list_min_insert(cm_list_t*        p_head,
                        cm_list_t*        p_node,
                        cm_list_comp_cb_t pfn_com)
{
    cm_list_t* p_each = CM_NULL;

    //No other node
    if (cm_list_isempty(p_head)) {
        cm_list_insert_first(p_head, p_node);
        return;
    }

    for (p_each = p_head->next; p_each != p_head; p_each = p_each->next) {
        if (pfn_com(p_node, p_each) < 0) {
            cm_list_insert_before(p_each, p_node);
            return;
        }
    }

    cm_list_insert_tail(p_head, p_node);
}

void cm_list_max_insert(cm_list_t*        p_head,
                        cm_list_t*        p_node,
                        cm_list_comp_cb_t pfn_com)
{
    cm_list_t* p_each = CM_NULL;

    //No other node
    if (cm_list_isempty(p_head)) {
        cm_list_insert_first(p_head, p_node);
        return;
    }

    for (p_each = p_head->next; p_each != p_head; p_each = p_each->next) {
        if (pfn_com(p_node, p_each) > 0) {
            cm_list_insert_tail(p_each, p_node);
            return;
        }
    }

    cm_list_insert_tail(p_head, p_node);
}

cm_list_t*
cm_list_find(cm_list_t* p_head, cm_list_find_cb_t pfn_find, void* p_arg)
{
    cm_list_t* p_each = CM_NULL;
    for (p_each = p_head->next; p_each != p_head; p_each = p_each->next) {
        if (pfn_find(p_each, p_arg)) {
            return p_each;
        }
    }
    return CM_NULL;
}

//end file
